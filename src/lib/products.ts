import type { Filter, ObjectId } from "mongodb";
import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import type { ContractStatus } from "./contracts";
import { bangkokISO } from "./format";

export const PRODUCT_PAGE_SIZE = 20;
export type ProductStatus = "active" | "inactive";
export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = { active: "เปิดขาย", inactive: "ปิดขาย" };
export type ProductFilter = "all" | "available" | "sold";

export type ProductDoc = {
  _id: ObjectId; legacyId: number; name: string; nameKey: string; description: string | null; price: number | null;
  category: string | null; status: ProductStatus; createdAt: Date; updatedAt: Date; deletedAt?: Date | null;
  // สมุดสต็อก
  productCode?: string | null; shopName?: string | null; costPrice?: number | null; receivedDate?: Date | null; remarks?: string | null;
};

export type ProductRow = {
  id: number; name: string; category: string | null; price: number; status: ProductStatus; description: string | null; contractCount: number;
  // สมุดสต็อก: รับ 1 ทุกชิ้น / ขาย 1 เมื่อมีสัญญาผูกอยู่ (sold = contractCount > 0)
  code: string | null; shop: string | null; costPrice: number | null; receivedDate: string | null; remarks: string | null;
  contractNumber: string | null; soldDate: string | null;
};

/** ยอดรวมของสมุดสต็อก (ตามเงื่อนไขค้นหา/แท็บ ทั้งหมด ไม่ใช่แค่หน้าปัจจุบัน) */
export type StockTotals = { received: number; sold: number; remaining: number; costTotal: number; costSold: number; costRemaining: number };

export const normName = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** ค้นหาแบบ "มีคำนี้อยู่ในชื่อ" (ชื่อสินค้ามักมีรุ่น/S/N ต่อท้าย) — สินค้าเพียงไม่กี่พันรายการ สแกนได้เร็ว */
function base(q: string): Filter<ProductDoc> {
  const f: Filter<ProductDoc> = { deletedAt: null };
  if (q) f.nameKey = new RegExp(escapeRe(normName(q)));
  return f;
}

export async function listProducts(opts: { q: string; filter: ProductFilter; page: number }) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const products = db.collection<ProductDoc>("products");
  const contracts = db.collection("contracts");

  // สินค้าที่มีสัญญาผูกอยู่ (ไม่นับสัญญาที่ถูกลบ)
  const soldIds = (await contracts.distinct("productId", { productId: { $ne: null }, deletedAt: null })) as ObjectId[];
  const b = base(opts.q);
  const filter: Filter<ProductDoc> =
    opts.filter === "sold" ? { ...b, _id: { $in: soldIds } } : opts.filter === "available" ? { ...b, _id: { $nin: soldIds } } : b;

  const sumCost = async (f: Filter<ProductDoc>) =>
    (await products.aggregate<{ s: number }>([{ $match: f }, { $group: { _id: null, s: { $sum: { $ifNull: ["$costPrice", 0] } } } }]).toArray())[0]?.s ?? 0;

  const [docs, total, nSold, nAll, nSoldInFilter, costTotal, costSold] = await Promise.all([
    products.find(filter).sort({ legacyId: -1 }).skip((opts.page - 1) * PRODUCT_PAGE_SIZE).limit(PRODUCT_PAGE_SIZE).toArray(),
    products.countDocuments(filter),
    products.countDocuments({ ...b, _id: { $in: soldIds } }),
    products.countDocuments(b),
    products.countDocuments({ $and: [filter, { _id: { $in: soldIds } }] }),
    sumCost(filter),
    sumCost({ $and: [filter, { _id: { $in: soldIds } }] }),
  ]);

  // สัญญาที่ผูกกับสินค้า: นับจำนวน + เอาสัญญาล่าสุดมาแสดง (เลขที่สัญญา / วันที่ขาย)
  const counts = new Map<string, { n: number; no: string | null; date: Date | null }>();
  if (docs.length) {
    const agg = await contracts
      .aggregate<{ _id: ObjectId; n: number; no: string | null; date: Date | null }>([
        { $match: { productId: { $in: docs.map((d) => d._id) }, deletedAt: null } },
        { $sort: { contractDate: -1 } },
        { $group: { _id: "$productId", n: { $sum: 1 }, no: { $first: "$contractNumber" }, date: { $first: "$contractDate" } } },
      ])
      .toArray();
    for (const a of agg) counts.set(String(a._id), a);
  }

  const rows: ProductRow[] = docs.map((d) => ({
    id: d.legacyId, name: d.name, category: d.category, price: d.price ?? 0, status: d.status ?? "active", description: d.description,
    contractCount: counts.get(String(d._id))?.n ?? 0,
    code: d.productCode ?? null, shop: d.shopName ?? null, costPrice: d.costPrice ?? null, receivedDate: bangkokISO(d.receivedDate), remarks: d.remarks ?? null,
    contractNumber: counts.get(String(d._id))?.no ?? null, soldDate: bangkokISO(counts.get(String(d._id))?.date),
  }));
  const stock: StockTotals = {
    received: total, sold: nSoldInFilter, remaining: total - nSoldInFilter,
    costTotal, costSold, costRemaining: costTotal - costSold,
  };
  return { rows, stock, total, pages: Math.max(1, Math.ceil(total / PRODUCT_PAGE_SIZE)), tabs: { all: nAll, sold: nSold, available: nAll - nSold } };
}

export async function getProduct(legacyId: number) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const p = await db.collection<ProductDoc>("products").findOne({ legacyId, deletedAt: null });
  if (!p) return null;
  const contracts = await db
    .collection<{ legacyId: number; contractNumber: string; status: ContractStatus; contractDate: Date | null; customer: { fullName: string | null }; plan: { total: number | null; remaining: number | null } }>("contracts")
    .find({ productId: p._id, deletedAt: null }, { projection: { legacyId: 1, contractNumber: 1, status: 1, contractDate: 1, "customer.fullName": 1, "plan.total": 1, "plan.remaining": 1 } })
    .sort({ contractDate: -1 })
    .limit(50)
    .toArray();
  const contractCount = await db.collection("contracts").countDocuments({ productId: p._id, deletedAt: null });
  return { product: p, contracts, contractCount };
}

/** สินค้าที่สัญญาผูกอยู่ (ใช้เป็นค่าเริ่มต้นของตัวเลือกสินค้าในหน้าแก้ไขสัญญา) */
export async function getLinkedProduct(productId: ObjectId | null | undefined) {
  if (!productId) return null;
  const p = await (await getDb()).collection<ProductDoc>("products").findOne({ _id: productId }, { projection: { legacyId: 1, name: 1, price: 1 } });
  return p ? { id: p.legacyId, name: p.name, price: p.price ?? 0 } : null;
}
