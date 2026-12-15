"use server";

import { revalidatePath } from "next/cache";
import { MANAGERS, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";

type Kind = "checker" | "collector" | "sales";
const KINDS: Kind[] = ["checker", "collector", "sales"];
const PATH: Record<Kind, string> = { checker: "/checkers", collector: "/collectors", sales: "/sales-staff" };
const FIELD: Record<Kind, string> = { checker: "staff.inspector", collector: "staff.collector", sales: "staff.salesperson" };
const filterOf = (kind: Kind, legacyId: number) =>
  kind === "checker" ? { source: "checker", legacyId, deletedAt: null } : { source: "employee", legacyId, deletedAt: null };

/** แก้ชื่อ / เบอร์ / สถานะใช้งาน ของพนักงาน — ชื่อที่ติดอยู่ในสัญญา (snapshot) ถูกอัปเดตตามด้วย */
export async function updateStaff(kind: Kind, legacyId: number, formData: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await requireUser(MANAGERS);
    if (!KINDS.includes(kind) || !Number.isInteger(legacyId)) throw new Error("ข้อมูลไม่ถูกต้อง");
    const full = String(formData.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
    if (!full) throw new Error("กรุณากรอกชื่อ");
    const phone = String(formData.get("phone") ?? "").trim().slice(0, 30) || null;
    if (phone && !/^[0-9+\-\s]{6,30}$/.test(phone)) throw new Error("เบอร์โทรไม่ถูกต้อง");
    const active = formData.get("active") === "yes";
    const [first, ...rest] = full.split(" ");
    const db = await getDb();
    const r = await db.collection("staff").updateOne(filterOf(kind, legacyId), { $set: { fullName: full, name: first, surname: rest.join(" ") || null, phone, active, updatedAt: new Date() } });
    if (!r.matchedCount) throw new Error("ไม่พบพนักงานนี้");
    await db.collection("contracts").updateMany({ [`${FIELD[kind]}.legacyId`]: legacyId }, { $set: { [`${FIELD[kind]}.name`]: full } });
    revalidatePath(PATH[kind]);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ" };
  }
}

/** ลบแบบ soft delete — ลบไม่ได้ถ้ายังมีสัญญาอ้างถึง (ให้ปิดการใช้งานแทน) */
export async function deleteStaff(kind: Kind, legacyId: number): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await requireUser(MANAGERS);
    if (!KINDS.includes(kind) || !Number.isInteger(legacyId)) throw new Error("ข้อมูลไม่ถูกต้อง");
    const db = await getDb();
    const used = await db.collection("contracts").countDocuments({ deletedAt: null, [`${FIELD[kind]}.legacyId`]: legacyId });
    if (used > 0) throw new Error(`ลบไม่ได้ เพราะยังมี ${used} สัญญาอ้างถึงคนนี้ — ใช้ "แก้ไข" แล้วปิดการใช้งานแทน`);
    const r = await db.collection("staff").updateOne(filterOf(kind, legacyId), { $set: { deletedAt: new Date(), active: false } });
    if (!r.matchedCount) throw new Error("ไม่พบพนักงานนี้");
    revalidatePath(PATH[kind]);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "ลบไม่สำเร็จ" };
  }
}
