"use server";

import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { ADMIN_ONLY, requireUser } from "@/lib/auth";
import { nextIds } from "@/lib/ledger";
import type { BranchDoc } from "@/lib/branches";

export type BranchInput = { code: string; name: string; manager: string; phone: string; address: string; active: boolean };
type Result = { ok: true } | { ok: false; error: string };
const fail = (e: unknown): Result =>
  (e as { code?: number })?.code === 11000 ? { ok: false, error: "รหัสสาขานี้ถูกใช้แล้ว" } : { ok: false, error: e instanceof Error ? e.message : "เกิดข้อผิดพลาด" };

function validate(d: BranchInput) {
  const name = d.name.replace(/\s+/g, " ").trim().slice(0, 100);
  if (!name) throw new Error("กรุณากรอกชื่อสาขา");
  const code = d.code.trim().toUpperCase();
  if (code && !/^[A-Z0-9]{2,5}$/.test(code)) throw new Error("รหัสสาขาต้องเป็นตัวอักษรอังกฤษ/ตัวเลข 2–5 ตัว");
  return {
    name, code: code || null, manager: d.manager.trim().slice(0, 100) || null,
    phone: d.phone.trim().slice(0, 30) || null, address: d.address.trim().slice(0, 300) || null, isActive: !!d.active,
  };
}

export async function createBranch(input: BranchInput): Promise<Result> {
  try {
    await requireUser(ADMIN_ONLY);
    const v = validate(input);
    const db = await getDb();
    await db.collection("branches").createIndex({ code: 1 }, { unique: true, partialFilterExpression: { code: { $type: "string" } } });
    const [legacyId] = await nextIds(db, "branches");
    const now = new Date();
    await db.collection("branches").insertOne({ _id: new ObjectId(), legacyId, ...v, createdAt: now, updatedAt: now, deletedAt: null });
    revalidatePath("/branches");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function updateBranch(legacyId: number, input: BranchInput): Promise<Result> {
  try {
    await requireUser(ADMIN_ONLY);
    const v = validate(input);
    const db = await getDb();
    const r = await db.collection<BranchDoc>("branches").updateOne({ legacyId, deletedAt: null }, { $set: { ...v, updatedAt: new Date() } });
    if (!r.matchedCount) throw new Error("ไม่พบสาขา");
    revalidatePath("/branches");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** ลบแบบ soft delete — ห้ามลบสาขาที่ยังมีสัญญา/ลูกค้า/สินค้าอยู่ (เปลี่ยนเป็น "ปิดทำการ" แทน) */
export async function deleteBranch(legacyId: number): Promise<Result> {
  try {
    await requireUser(ADMIN_ONLY);
    const db = await getDb();
    const b = await db.collection<BranchDoc>("branches").findOne({ legacyId, deletedAt: null }, { projection: { _id: 1 } });
    if (!b) throw new Error("ไม่พบสาขา");
    const [c, u, p] = await Promise.all([
      db.collection("contracts").countDocuments({ branchId: b._id, deletedAt: null }),
      db.collection("customers").countDocuments({ branchId: b._id }),
      db.collection("products").countDocuments({ branchId: b._id, deletedAt: null }),
    ]);
    if (c + u + p > 0) throw new Error(`ลบไม่ได้: สาขานี้ยังมี ${c.toLocaleString("en-US")} สัญญา ${u.toLocaleString("en-US")} ลูกค้า ${p.toLocaleString("en-US")} สินค้า (ตั้งเป็น "ปิดทำการ" แทนได้)`);
    await db.collection<BranchDoc>("branches").updateOne({ _id: b._id }, { $set: { deletedAt: new Date() } });
    revalidatePath("/branches");
    return { ok: true };
  } catch (e) { return fail(e); }
}
