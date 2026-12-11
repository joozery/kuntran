import type { Db } from "mongodb";

export type StaffRef = { legacyId: number; name: string };
type Role = "sales" | "collector" | "checker";

/**
 * แปลง id พนักงานที่ส่งมาจากฟอร์มเป็น {legacyId, name} โดยตรวจกับคอลเลกชัน staff
 * (ไม่เชื่อชื่อที่ client ส่งมา) — ค่าว่าง = null, ค่าที่ไม่พบ/ไม่ตรงประเภท = throw
 */
export async function resolveStaff(db: Db, role: Role, raw: FormDataEntryValue | null): Promise<StaffRef | null> {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return null;
  const id = Number(s);
  if (!Number.isInteger(id)) throw new Error("พนักงานที่เลือกไม่ถูกต้อง");
  const filter =
    role === "checker" ? { source: "checker" } :
    role === "collector" ? { source: "employee", kind: "collector" } :
    { source: "employee" }; // พนักงานขาย: ยอมรับทุกคนจากตาราง employees (สัญญาเดิมบางส่วนอ้างคนที่ตำแหน่ง collector)
  const p = await db.collection("staff").findOne({ ...filter, legacyId: id, active: true, deletedAt: null }, { projection: { fullName: 1 } });
  if (!p) throw new Error("ไม่พบพนักงานที่เลือก หรือถูกปิดการใช้งานแล้ว");
  return { legacyId: id, name: p.fullName as string };
}
