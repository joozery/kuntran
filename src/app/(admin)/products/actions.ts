"use server";

import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { MANAGERS, requireUser } from "@/lib/auth";
import { nextIds } from "@/lib/ledger";
import { normName, type ProductDoc, type ProductStatus } from "@/lib/products";

export type ProductInput = { name: string; category: string; price: string; description: string; status: string };
type Result = { ok: true } | { ok: false; error: string };
const fail = (e: unknown): Result => ({ ok: false, error: e instanceof Error ? e.message : "เกิดข้อผิดพลาด" });

function validate(d: ProductInput) {
  const name = d.name.replace(/\s+/g, " ").trim().slice(0, 300);
  if (!name) throw new Error("กรุณากรอกชื่อสินค้า");
  const price = Number(String(d.price).replace(/,/g, ""));
  if (!Number.isFinite(price) || price < 0 || price >= 1e9) throw new Error("ราคาไม่ถูกต้อง");
  if (d.status !== "active" && d.status !== "inactive") throw new Error("สถานะไม่ถูกต้อง");
  return {
    name, nameKey: normName(name), price: Math.round(price * 100) / 100, category: d.category.trim().slice(0, 100) || null,
    description: d.description.trim().slice(0, 1000) || null, status: d.status as ProductStatus,
  };
}

export async function createProduct(input: ProductInput): Promise<Result> {
  try {
    await requireUser();
    const v = validate(input);
    const db = await getDb();
    const [legacyId] = await nextIds(db, "products");
    const branch = await db.collection("branches").findOne({}, { projection: { _id: 1 } });
    const now = new Date();
    await db.collection("products").insertOne({ _id: new ObjectId(), legacyId, ...v, branchId: branch?._id ?? null, createdAt: now, updatedAt: now, deletedAt: null });
    revalidatePath("/products");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function updateProduct(legacyId: number, input: ProductInput): Promise<Result> {
  try {
    await requireUser();
    const v = validate(input);
    const r = await (await getDb()).collection<ProductDoc>("products").updateOne({ legacyId, deletedAt: null }, { $set: { ...v, updatedAt: new Date() } });
    if (!r.matchedCount) throw new Error("ไม่พบสินค้า");
    revalidatePath("/products");
    revalidatePath(`/products/${legacyId}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ลบแบบ soft delete — ห้ามลบสินค้าที่ยังมีสัญญาผูกอยู่ (กันสัญญาชี้ไปสินค้าที่หายไป) */
export async function deleteProduct(legacyId: number): Promise<Result> {
  try {
    await requireUser(MANAGERS);
    const db = await getDb();
    const p = await db.collection<ProductDoc>("products").findOne({ legacyId, deletedAt: null }, { projection: { _id: 1 } });
    if (!p) throw new Error("ไม่พบสินค้า");
    const n = await db.collection("contracts").countDocuments({ productId: p._id, deletedAt: null });
    if (n > 0) throw new Error(`ลบไม่ได้: มี ${n} สัญญาผูกกับสินค้านี้อยู่ (เปลี่ยนสถานะเป็น "ปิดขาย" แทนได้)`);
    await db.collection<ProductDoc>("products").updateOne({ _id: p._id }, { $set: { deletedAt: new Date() } });
    revalidatePath("/products");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export type ProductOption = { id: number; name: string; price: number; category: string | null; busy: boolean };

/** ค้นหาสินค้าสำหรับตัวเลือกในฟอร์มสัญญา — busy = มีสัญญา "กำลังผ่อน" ผูกอยู่แล้ว (1 สินค้า = 1 ชิ้น ขายซ้ำไม่ได้) */
export async function searchProducts(q: string, exceptContract?: number): Promise<ProductOption[]> {
  await requireUser();
  const db = await getDb();
  const term = normName(String(q).slice(0, 80));
  const filter: Record<string, unknown> = { deletedAt: null, status: { $ne: "inactive" } };
  if (term) filter.nameKey = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const docs = await db.collection<ProductDoc>("products").find(filter).sort({ legacyId: -1 }).limit(60).toArray();
  if (!docs.length) return [];
  const match: Record<string, unknown> = { productId: { $in: docs.map((d) => d._id) }, status: "active", deletedAt: null };
  if (exceptContract) match.legacyId = { $ne: exceptContract };
  const busy = new Set((await db.collection("contracts").distinct("productId", match)).map(String));
  return docs
    .map((d) => ({ id: d.legacyId, name: d.name, price: d.price ?? 0, category: d.category, busy: busy.has(String(d._id)) }))
    .sort((a, b) => Number(a.busy) - Number(b.busy)) // ที่พร้อมขายขึ้นก่อน
    .slice(0, 15);
}
