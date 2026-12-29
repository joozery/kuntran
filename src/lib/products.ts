import type { Filter, ObjectId } from "mongodb";
import { connection } from "next/server";
import { getDb } from "./mongodb";
import { escapeRe } from "./search";
import { requirePageUser } from "./auth";
import type { CollectionStatus, ContractStatus } from "./contracts";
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

  // ดึงแค่ _id + ต้นทุน มานับแท็บ/รวมยอด/แบ่งหน้าในหน่วยความจำ (ลดรอบเดินทางไปฐานข้อมูล)
  const [soldIds, matched] = await Promise.all([
    contracts.distinct("productId", { productId: { $ne: null }, deletedAt: null }), // สินค้าที่มีสัญญาผูกอยู่ (ไม่นับสัญญาที่ถูกลบ)
    products.find(base(opts.q), { projection: { _id: 1, costPrice: 1 }, batchSize: 20_000 }).sort({ legacyId: -1 }).toArray(),
  ]);
  const soldSet = new Set(soldIds.map(String));
  const all = matched.map((p) => ({ _id: p._id, cost: p.costPrice ?? 0, sold: soldSet.has(String(p._id)) }));
  const sold = all.filter((p) => p.sold), available = all.filter((p) => !p.sold);
  const view = opts.filter === "sold" ? sold : opts.filter === "available" ? available : all;
  const soldInView = view.filter((p) => p.sold);
  const sumCost = (list: typeof all) => list.reduce((t, p) => t + p.cost, 0);
  const total = view.length, costTotal = sumCost(view), costSold = sumCost(soldInView);
  const ids = view.slice((opts.page - 1) * PRODUCT_PAGE_SIZE, opts.page * PRODUCT_PAGE_SIZE).map((p) => p._id);

  // สัญญาที่ผูกกับสินค้า: นับจำนวน + เอาสัญญาล่าสุดมาแสดง (เลขที่สัญญา / วันที่ขาย)
  const [docs, linked] = ids.length ? await Promise.all([
    products.find({ _id: { $in: ids } }).sort({ legacyId: -1 }).toArray(),
    contracts.aggregate<{ _id: ObjectId; n: number; no: string | null; date: Date | null }>([
      { $match: { productId: { $in: ids }, deletedAt: null } },
      { $sort: { contractDate: -1 } },
      { $group: { _id: "$productId", n: { $sum: 1 }, no: { $first: "$contractNumber" }, date: { $first: "$contractDate" } } },
    ]).toArray(),
  ]) : [[], []];
  const counts = new Map(linked.map((a) => [String(a._id), a]));

  const rows: ProductRow[] = docs.map((d) => ({
    id: d.legacyId, name: d.name, category: d.category, price: d.price ?? 0, status: d.status ?? "active", description: d.description,
    contractCount: counts.get(String(d._id))?.n ?? 0,
    code: d.productCode ?? null, shop: d.shopName ?? null, costPrice: d.costPrice ?? null, receivedDate: bangkokISO(d.receivedDate), remarks: d.remarks ?? null,
    contractNumber: counts.get(String(d._id))?.no ?? null, soldDate: bangkokISO(counts.get(String(d._id))?.date),
  }));
  const stock: StockTotals = {
    received: total, sold: soldInView.length, remaining: total - soldInView.length,
    costTotal, costSold, costRemaining: costTotal - costSold,
  };
  return { rows, stock, total, pages: Math.max(1, Math.ceil(total / PRODUCT_PAGE_SIZE)), tabs: { all: all.length, sold: sold.length, available: available.length } };
}

export async function getProduct(legacyId: number) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const p = await db.collection<ProductDoc>("products").findOne({ legacyId, deletedAt: null });
  if (!p) return null;
  const contracts = await db
    .collection<{ legacyId: number; contractNumber: string; status: ContractStatus; collectionStatus?: CollectionStatus; contractDate: Date | null; customer: { fullName: string | null }; plan: { total: number | null; remaining: number | null } }>("contracts")
    .find({ productId: p._id, deletedAt: null }, { projection: { legacyId: 1, contractNumber: 1, status: 1, collectionStatus: 1, contractDate: 1, "customer.fullName": 1, "plan.total": 1, "plan.remaining": 1 } })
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
