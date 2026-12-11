import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { bangkokDate } from "./ledger";

export type StaffKind = "sales" | "collector" | "checker";

export type StaffRow = {
  id: number;
  name: string;
  phone: string;
  active: boolean;
  contracts: number;
  active_contracts: number;
  overdue: number;
  salesTotal: number;
  outstanding: number;
};

/** ฟิลด์ในสัญญาที่ชี้มายังพนักงานแต่ละประเภท (ตาม legacyId ของระบบเดิม) */
const FIELD: Record<StaffKind, string> = { sales: "staff.salesperson.legacyId", collector: "staff.collector.legacyId", checker: "staff.inspector.legacyId" };
const SOURCE: Record<StaffKind, "employee" | "checker"> = { sales: "employee", collector: "employee", checker: "checker" };

export async function listStaff(kind: StaffKind): Promise<StaffRow[]> {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const now = new Date(Date.now() + 7 * 3600_000);
  const today = bangkokDate(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  const stats = await db.collection("contracts").aggregate<{ _id: number; n: number; act: number; od: number; total: number; out: number }>([
    { $match: { deletedAt: null, [FIELD[kind]]: { $ne: null } } },
    { $group: {
      _id: `$${FIELD[kind]}`,
      n: { $sum: 1 },
      act: { $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] } },
      od: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "active"] }, { $lt: ["$ledger.nextDueAt", today] }] }, 1, 0] } },
      total: { $sum: { $ifNull: ["$plan.total", 0] } },
      out: { $sum: { $cond: [{ $eq: ["$status", "active"] }, { $ifNull: ["$ledger.balanceCalc", 0] }, 0] } },
    } },
  ]).toArray();
  const byId = new Map(stats.map((s) => [s._id, s]));

  // พนักงานขายบางคนในระบบเดิมถูกบันทึกเป็นตำแหน่ง collector แต่มีสัญญาอ้างถึงในฐานะพนักงานขาย → แสดงในหน้านี้ด้วย
  const filter = kind === "sales"
    ? { source: "employee", deletedAt: null, $or: [{ kind: "sales" }, { legacyId: { $in: [...byId.keys()] } }] }
    : { source: SOURCE[kind], kind, deletedAt: null };
  const people = await db.collection("staff").find(filter).sort({ active: -1, fullName: 1 }).toArray();

  const rows = people.map((p) => {
    const s = byId.get(p.legacyId);
    return {
      id: p.legacyId, name: p.fullName, phone: p.phone ?? "", active: !!p.active,
      contracts: s?.n ?? 0, active_contracts: s?.act ?? 0, overdue: s?.od ?? 0, salesTotal: s?.total ?? 0, outstanding: s?.out ?? 0,
    };
  });
  // คนที่มีงานจริงขึ้นก่อน (กำลังผ่อนมาก→น้อย แล้วสัญญาทั้งหมด) ที่เหลือเรียงตามชื่อ
  return rows.sort((a, b) => Number(b.active) - Number(a.active) || b.active_contracts - a.active_contracts || b.contracts - a.contracts || a.name.localeCompare(b.name, "th"));
}

export type StaffOption = { value: string; label: string };
export type StaffOptions = { sales: StaffOption[]; collectors: StaffOption[]; checkers: StaffOption[] };

/** ตัวเลือกพนักงานสำหรับฟอร์มสัญญา (เฉพาะที่ยังใช้งาน) — value = legacyId */
export async function getStaffOptions(): Promise<StaffOptions> {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const rows = await db.collection("staff").find({ active: true, deletedAt: null }, { projection: { source: 1, kind: 1, legacyId: 1, fullName: 1 } }).sort({ fullName: 1 }).toArray();
  const pick = (source: string, kind: string): StaffOption[] =>
    rows.filter((r) => r.source === source && r.kind === kind).map((r) => ({ value: String(r.legacyId), label: r.fullName }));
  return { sales: pick("employee", "sales"), collectors: pick("employee", "collector"), checkers: pick("checker", "checker") };
}
