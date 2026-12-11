import type { Filter, ObjectId } from "mongodb";
import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import type { ContractStatus } from "./contracts";

export const PRODUCT_PAGE_SIZE = 20;
export type ProductStatus = "active" | "inactive";
export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = { active: "เปิดขาย", inactive: "ปิดขาย" };
export type ProductFilter = "all" | "available" | "sold";

export type ProductDoc = {
  _id: ObjectId; legacyId: number; name: string; nameKey: string; description: string | null; price: number | null;
  category: string | null; status: ProductStatus; createdAt: Date; updatedAt: Date; deletedAt?: Date | null;
};

export type ProductRow = {
  id: number; name: string; category: string | null; price: number; status: ProductStatus; description: string | null; contractCount: number;
};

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

  const [docs, total, nSold, nAll] = await Promise.all([
    products.find(filter).sort({ legacyId: -1 }).skip((opts.page - 1) * PRODUCT_PAGE_SIZE).limit(PRODUCT_PAGE_SIZE).toArray(),
    products.countDocuments(filter),
    products.countDocuments({ ...b, _id: { $in: soldIds } }),
    products.countDocuments(b),
  ]);

  const counts = new Map<string, number>();
  if (docs.length) {
    const agg = await contracts
      .aggregate<{ _id: ObjectId; n: number }>([{ $match: { productId: { $in: docs.map((d) => d._id) }, deletedAt: null } }, { $group: { _id: "$productId", n: { $sum: 1 } } }])
      .toArray();
    for (const a of agg) counts.set(String(a._id), a.n);
  }

  const rows: ProductRow[] = docs.map((d) => ({
    id: d.legacyId, name: d.name, category: d.category, price: d.price ?? 0, status: d.status ?? "active", description: d.description,
    contractCount: counts.get(String(d._id)) ?? 0,
  }));
  return { rows, total, pages: Math.max(1, Math.ceil(total / PRODUCT_PAGE_SIZE)), tabs: { all: nAll, sold: nSold, available: nAll - nSold } };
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
