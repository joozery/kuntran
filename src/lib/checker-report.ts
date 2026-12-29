import { connection } from "next/server";
import type { ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { bangkokDate } from "./ledger";
import { flexRe, stripTitle } from "./search";

export const REPORT_PAGE_SIZE = 50;
export const TH_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
export type ReportStatus = "paid" | "pending" | "overdue";

export type ReportRow = {
  key: string; dueDate: Date | null;
  /** วันนัดเก็บตามสัญญา ("เก็บทุกวันที่") ในเดือนของรายงาน — ใช้แสดงผลเท่านั้น สถานะเกินกำหนดยังคิดจาก dueDate */ collectDate: Date | null;
  paidAt: Date | null; seq: number; amount: number; collected: number; receipt: string | null; status: ReportStatus;
  contractId: number; contractNumber: string; customer: string; balance: number; slipId: string | null;
  /** นับเพียว น้ำเงิน: 1 เมื่อเก็บเงินได้แล้ว */ countBlue: number;
  /** P ดำ: ขึ้นทุกแถวเมื่อถึงเดือนนั้นแล้ว (พร้อมกับ P น้ำเงิน) */ pBlack: boolean;
  /** P น้ำเงิน: 1 เมื่อถึงเดือนนั้นแล้ว (เดือนปัจจุบันหรือที่ผ่านมา) */ pBlue: number;
};

const bkkNow = () => new Date(Date.now() + 7 * 3600_000);
const todayBkk = () => { const d = bkkNow(); return bangkokDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };

/** "YYYY-MM" (ค.ศ.) → ช่วงวันที่เวลาไทย [from, to) ; ผิดรูปแบบ → null */
export function parseMonth(raw: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(raw);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]) - 1;
  if (y < 2000 || y > 2100 || mo < 0 || mo > 11) return null;
  return { y, mo, from: bangkokDate(y, mo, 1), to: bangkokDate(y, mo + 1, 1), value: `${y}-${String(mo + 1).padStart(2, "0")}` };
}

/** ปีที่ควรให้เลือก (ค.ศ.): จากวันทำสัญญาแรกถึงวันครบสัญญาสุดท้ายของสัญญาที่เช็คเกอร์ดูแล — คำนวณจากสัญญาที่โหลดอยู่แล้ว ไม่ต้องสแกนงวดทั้งหมด */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function yearsOf(contracts: Record<string, any>[]) {
  const yr = (d: Date) => new Date(d.getTime() + 7 * 3600_000).getUTCFullYear();
  const nowY = new Date(Date.now() + 7 * 3600_000).getUTCFullYear();
  let lo = nowY, hi = nowY;
  for (const c of contracts) {
    if (c.contractDate) lo = Math.min(lo, yr(c.contractDate));
    const e = c.plan?.endDate ?? c.contractDate;
    if (e) hi = Math.max(hi, yr(e));
  }
  return Array.from({ length: hi - lo + 1 }, (_, i) => hi - i);
}

async function loadChecker(checkerId: number) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  // ชื่อเช็คเกอร์กับสัญญาของเขาไม่ขึ้นต่อกัน → ยิงพร้อมกัน
  const [person, contracts] = await Promise.all([
    db.collection("staff").findOne({ source: "checker", legacyId: checkerId, deletedAt: null }, { projection: { fullName: 1 } }),
    db.collection("contracts").find({ deletedAt: null, "staff.inspector.legacyId": checkerId }, { projection: { legacyId: 1, contractNumber: 1, "customer.fullName": 1, "ledger.balanceCalc": 1, contractDate: 1, "plan.endDate": 1, "plan.collectDay": 1, "plan.collectionDate": 1 } }).toArray(),
  ]);
  if (!person) return null;
  return { db, name: person.fullName as string, contracts, ids: contracts.map((c) => c._id as ObjectId) };
}

/** วันนัดเก็บตามสัญญาในเดือนที่กำหนด: collectDay (ฟอร์มใหม่) หรือวันที่ของ collectionDate (ระบบเดิม); เดือนที่สั้นกว่าใช้วันสุดท้ายของเดือน */
function collectDateIn(plan: { collectDay?: number | null; collectionDate?: Date | null } | undefined, y: number, mo: number) {
  const day = plan?.collectDay ?? (plan?.collectionDate ? new Date(plan.collectionDate.getTime() + 7 * 3600_000).getUTCDate() : null);
  if (!day) return null;
  return bangkokDate(y, mo, Math.min(day, new Date(Date.UTC(y, mo + 1, 0)).getUTCDate()));
}

const byContractNumber = new Intl.Collator("en", { numeric: true });

/** รายการเดือนของปีที่เลือก (ค.ศ.) + ปีทั้งหมดที่มีงวดครบกำหนด */
export async function getCheckerMonths(checkerId: number, year: number | null) {
  const ctx = await loadChecker(checkerId);
  if (!ctx) return null;
  const { db, contracts, ids } = ctx;
  const pay = db.collection("payments");
  const base = { contractId: { $in: ids }, seq: { $gt: 0 }, dueDate: { $ne: null } };
  const years = yearsOf(contracts);
  const nowY = bkkNow().getUTCFullYear();
  const y = year && years.includes(year) ? year : years.includes(nowY) ? nowY : (years[0] ?? nowY);

  const balance = new Map(contracts.map((c) => [String(c._id), c.ledger?.balanceCalc ?? 0]));
  const groups = await pay.aggregate<{ _id: number; n: number; due: number; paid: number; paidN: number; cs: ObjectId[] }>([
    { $match: { ...base, dueDate: { $gte: bangkokDate(y, 0, 1), $lt: bangkokDate(y + 1, 0, 1) } } },
    { $group: { _id: { $month: { date: "$dueDate", timezone: "Asia/Bangkok" } }, n: { $sum: 1 }, due: { $sum: "$amount" },
      paid: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, "$amount", 0] } }, paidN: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] } }, cs: { $addToSet: "$contractId" } } },
  ]).toArray();
  const byMonth = new Map(groups.map((g) => [g._id, g]));
  const months = Array.from({ length: 12 }, (_, i) => {
    const g = byMonth.get(i + 1);
    return { mo: i + 1, value: `${y}-${String(i + 1).padStart(2, "0")}`, contracts: g?.cs.length ?? 0, installments: g?.n ?? 0, paidInstallments: g?.paidN ?? 0, due: g?.due ?? 0, paid: g?.paid ?? 0,
      remaining: (g?.cs ?? []).reduce((s, id) => s + (balance.get(String(id)) ?? 0), 0) };
  });
  return { name: ctx.name, year: y, years, months, contractCount: contracts.length };
}

/** งวดที่ครบกำหนดในเดือนที่เลือก (ไม่นับงวด 0 = เงินดาวน์) ของสัญญาที่เช็คเกอร์เป็นผู้ตรวจสอบ */
export async function getCheckerMonth(checkerId: number, ym: string, q: string, page: number) {
  const r = parseMonth(ym);
  if (!r) return null;
  const ctx = await loadChecker(checkerId);
  if (!ctx) return null;
  const { db, contracts, ids } = ctx;
  const byId = new Map(contracts.map((c) => [String(c._id), c]));
  const today = todayBkk();
  const all = await db.collection("payments").find(
    { contractId: { $in: ids }, seq: { $gt: 0 }, dueDate: { $gte: r.from, $lt: r.to } },
    { projection: { contractId: 1, contractNumber: 1, seq: 1, amount: 1, status: 1, dueDate: 1, paidAt: 1, receiptNumber: 1, slipId: 1, legacyId: 1 } },
  ).sort({ dueDate: 1, seq: 1 }).toArray();
  // เลขที่สัญญาน้อย → มาก แบบตัวเลข (F999 มาก่อน F1000); สัญญาเดียวกันคงลำดับตามวันครบกำหนด/งวด
  all.sort((a, b) => byContractNumber.compare(byId.get(String(a.contractId))?.contractNumber ?? "", byId.get(String(b.contractId))?.contractNumber ?? ""));

  const term = q.trim();
  const nameRe = term ? flexRe(stripTitle(term)) : null;
  const numRe = term ? new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
  const nowB = bkkNow();
  const reached = r.y * 12 + r.mo <= nowB.getUTCFullYear() * 12 + nowB.getUTCMonth();
  const rows: ReportRow[] = [];
  for (const p of all) {
    const c = byId.get(String(p.contractId))!;
    if (term && !(numRe!.test(c.contractNumber ?? "") || nameRe!.test(c.customer?.fullName ?? ""))) continue;
    const paid = p.status === "paid";
    rows.push({
      key: String(p.legacyId), dueDate: p.dueDate, collectDate: collectDateIn(c.plan, r.y, r.mo) ?? p.dueDate, paidAt: p.paidAt ?? null, seq: p.seq, amount: p.amount ?? 0, collected: paid ? (p.amount ?? 0) : 0, receipt: p.receiptNumber ?? null,
      status: paid ? "paid" : p.dueDate && p.dueDate < today ? "overdue" : "pending",
      contractId: c.legacyId, contractNumber: c.contractNumber, customer: c.customer?.fullName ?? "-", balance: c.ledger?.balanceCalc ?? 0, slipId: p.slipId ?? null,
      countBlue: paid ? 1 : 0, pBlack: reached, pBlue: reached ? 1 : 0,
    });
  }
  const cset = (f: (x: ReportRow) => boolean) => new Set(rows.filter(f).map((x) => x.contractId));
  const uniq = cset(() => true);
  const balances = new Map(rows.map((x) => [x.contractId, x.balance]));
  const sum = (f: (x: ReportRow) => number) => rows.reduce((t, x) => t + f(x), 0);
  const summary = {
    contracts: uniq.size, installments: rows.length, installmentsPaid: rows.filter((x) => x.status === "paid").length,
    contractsPaid: cset((x) => x.status === "paid").size, contractsPending: cset((x) => x.status === "pending").size, contractsOverdue: cset((x) => x.status === "overdue").size,
    countBlue: sum((x) => x.countBlue), pBlack: rows.filter((x) => x.pBlack).length, pBlue: sum((x) => x.pBlue), due: sum((x) => x.amount), collected: sum((x) => x.collected), remaining: [...balances.values()].reduce((t, v) => t + v, 0),
  };
  const pages = Math.max(1, Math.ceil(rows.length / REPORT_PAGE_SIZE));
  const pg = Math.min(Math.max(1, page), pages);
  return { name: ctx.name, y: r.y, mo: r.mo, value: r.value, years: [...new Set([...yearsOf(contracts), r.y])].sort((a, b) => b - a), summary, total: rows.length, pages, page: pg, offset: (pg - 1) * REPORT_PAGE_SIZE, rows: rows.slice((pg - 1) * REPORT_PAGE_SIZE, pg * REPORT_PAGE_SIZE) };
}
