import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { bangkokDate } from "./ledger";

export const REPORT_PAGE_SIZE = 50;
export type ReportStatus = "paid" | "pending" | "overdue";
export type ReportRow = {
  key: string; dueDate: Date | null; paidAt: Date | null; seq: number; amount: number; receipt: string | null; status: ReportStatus;
  contractId: number; contractNumber: string; customer: string; slipId: string | null;
};

/** เดือนรูปแบบ YYYY-MM (เวลาไทย) → ช่วงวันที่ [from, to) ; ค่าที่ผิดรูปแบบ = เดือนปัจจุบัน */
export function monthRange(raw: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(raw);
  const now = new Date(Date.now() + 7 * 3600_000);
  let y = now.getUTCFullYear(), mo = now.getUTCMonth();
  if (m && Number(m[1]) >= 2020 && Number(m[1]) <= 2100 && Number(m[2]) >= 1 && Number(m[2]) <= 12) { y = Number(m[1]); mo = Number(m[2]) - 1; }
  return { y, mo, from: bangkokDate(y, mo, 1), to: bangkokDate(y, mo + 1, 1), value: `${y}-${String(mo + 1).padStart(2, "0")}` };
}

/** รายงานค่างวดของเช็คเกอร์: งวดที่ "ครบกำหนดในเดือนที่เลือก" ของทุกสัญญาที่เขาเป็นผู้ตรวจสอบ (ไม่นับงวด 0 = เงินดาวน์) */
export async function getCheckerReport(checkerId: number, month: string, status: "all" | ReportStatus, page: number) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const person = await db.collection("staff").findOne({ source: "checker", legacyId: checkerId, deletedAt: null }, { projection: { fullName: 1, phone: 1 } });
  if (!person) return null;
  const r = monthRange(month);
  const today = bangkokDate(...((d) => [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()] as const)(new Date(Date.now() + 7 * 3600_000)));

  const contracts = await db.collection("contracts").find({ deletedAt: null, "staff.inspector.legacyId": checkerId }, { projection: { legacyId: 1, contractNumber: 1, "customer.fullName": 1 } }).toArray();
  const byId = new Map(contracts.map((c) => [String(c._id), c]));
  const all = await db.collection("payments").find(
    { contractId: { $in: contracts.map((c) => c._id) }, seq: { $gt: 0 }, dueDate: { $gte: r.from, $lt: r.to } },
    { projection: { contractId: 1, seq: 1, amount: 1, status: 1, dueDate: 1, paidAt: 1, receiptNumber: 1, slipId: 1, legacyId: 1 } },
  ).sort({ dueDate: 1, contractNumber: 1, seq: 1 }).toArray();

  const rows: ReportRow[] = all.map((p) => {
    const c = byId.get(String(p.contractId))!;
    const st: ReportStatus = p.status === "paid" ? "paid" : p.dueDate && p.dueDate < today ? "overdue" : "pending";
    return { key: String(p.legacyId), dueDate: p.dueDate, paidAt: p.paidAt ?? null, seq: p.seq, amount: p.amount ?? 0, receipt: p.receiptNumber ?? null, status: st, contractId: c.legacyId, contractNumber: c.contractNumber, customer: c.customer?.fullName ?? "-", slipId: p.slipId ?? null };
  });
  const sum = (s: ReportStatus | "all") => rows.filter((x) => s === "all" || x.status === s).reduce((a, x) => a + x.amount, 0);
  const cnt = (s: ReportStatus | "all") => rows.filter((x) => s === "all" || x.status === s).length;
  const totals = { all: { n: cnt("all"), sum: sum("all") }, paid: { n: cnt("paid"), sum: sum("paid") }, pending: { n: cnt("pending"), sum: sum("pending") }, overdue: { n: cnt("overdue"), sum: sum("overdue") } };
  const shown = status === "all" ? rows : rows.filter((x) => x.status === status);
  const pages = Math.max(1, Math.ceil(shown.length / REPORT_PAGE_SIZE));
  const pg = Math.min(page, pages);
  return { person: { id: checkerId, name: person.fullName as string, phone: (person.phone as string | null) ?? "" }, month: r.value, totals, total: shown.length, pages, page: pg, rows: shown.slice((pg - 1) * REPORT_PAGE_SIZE, pg * REPORT_PAGE_SIZE), contractCount: contracts.length };
}
