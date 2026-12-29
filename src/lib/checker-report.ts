import { connection } from "next/server";
import type { Db, ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { bangkokDate } from "./ledger";
import { escapeRe, flexRe, stripTitle } from "./search";
import { monthCards, summarize, type CardContract, type CardPayment } from "./checker-cards";

export const REPORT_PAGE_SIZE = 100;
export const TH_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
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

const byContractNumber = new Intl.Collator("en", { numeric: true });

async function loadChecker(checkerId: number) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  // ชื่อเช็คเกอร์กับสัญญาของเขาไม่ขึ้นต่อกัน → ยิงพร้อมกัน
  const [person, contracts] = await Promise.all([
    db.collection("staff").findOne({ source: "checker", legacyId: checkerId, deletedAt: null }, { projection: { fullName: 1 } }),
    db.collection("contracts").find({ deletedAt: null, "staff.inspector.legacyId": checkerId }, { projection: { legacyId: 1, contractNumber: 1, "customer.fullName": 1, status: 1, collectionStatus: 1, discount: 1, closedAt: 1, returnedAt: 1, "ledger.balanceCalc": 1, "ledger.lastPaidAt": 1, "plan.installmentAmount": 1, "plan.downPayment": 1, contractDate: 1, "plan.endDate": 1, "plan.collectionDate": 1, "plan.dueDate": 1 }, batchSize: 5000 }).toArray(),
  ]);
  if (!person) return null;
  const cards: CardContract[] = contracts.map((c) => ({
    id: String(c._id), legacyId: c.legacyId, contractNumber: c.contractNumber ?? "", customer: c.customer?.fullName ?? "-", status: c.status, collectionStatus: c.collectionStatus ?? null,
    contractDate: c.contractDate ?? null, collectDate: c.plan?.collectionDate ?? c.plan?.dueDate ?? null, installment: c.plan?.installmentAmount ?? 0, hasDown: (c.plan?.downPayment ?? 0) > 0,
    balance: c.ledger?.balanceCalc ?? 0, finishedAt: c.returnedAt ?? c.closedAt ?? c.ledger?.lastPaidAt ?? null, returnedAt: c.returnedAt ?? null,
    discount: c.discount?.enabled && c.discount.amount ? { amount: c.discount.amount, at: c.discount.at ?? null } : null,
  })).sort((a, b) => byContractNumber.compare(a.contractNumber, b.contractNumber)); // เลขที่สัญญาน้อย → มาก แบบตัวเลข (F999 มาก่อน F1000)
  return { db, name: person.fullName as string, years: yearsOf(contracts), cards, ids: contracts.map((c) => c._id as ObjectId) };
}

/** เงินที่รับในช่วงวันที่ + งวดค้างที่ครบกำหนดหลังวันนี้ (ใช้กับเดือนในอนาคต) + แถวงวด 0 และแถวแรกที่จ่ายแล้ว (ใช้ดูว่าแยกเงินดาวน์แล้วหรือยัง ไม่นับเป็นเงินเก็บได้) */
async function loadPayments(db: Db, ids: ObjectId[], from: Date, to: Date, today: Date): Promise<CardPayment[]> {
  const rows = await db.collection("payments").find(
    { contractId: { $in: ids }, $or: [{ seq: 0 }, { seq: 1, status: "paid" }, { status: "paid", paidAt: { $gte: from, $lt: to } }, ...(to > today ? [{ status: "pending", dueDate: { $gte: from > today ? from : today, $lt: to } }] : [])] },
    { projection: { _id: 0, contractId: 1, seq: 1, amount: 1, status: 1, dueDate: 1, paidAt: 1, notes: 1 }, batchSize: 20_000 },
  ).toArray();
  return rows.map((p) => ({ contractId: String(p.contractId), seq: p.seq, amount: p.amount ?? 0, paid: p.status === "paid", dueDate: p.dueDate ?? null, paidAt: p.paidAt ?? null, notes: p.notes ?? null }));
}

/** ยอดรวมรายเดือนของปีที่เลือก (ค.ศ.) — ใช้กติกาเดียวกับตารางรายเดือน ตัวเลขจึงตรงกัน */
export async function getCheckerMonths(checkerId: number, year: number | null) {
  const ctx = await loadChecker(checkerId);
  if (!ctx) return null;
  const { years } = ctx, nowY = bkkNow().getUTCFullYear(), today = todayBkk();
  const y = year && years.includes(year) ? year : years.includes(nowY) ? nowY : (years[0] ?? nowY);
  const payments = await loadPayments(ctx.db, ctx.ids, bangkokDate(y, 0, 1), bangkokDate(y + 1, 0, 1), today);
  const months = Array.from({ length: 12 }, (_, mo) => ({
    mo: mo + 1, value: `${y}-${String(mo + 1).padStart(2, "0")}`,
    ...summarize(monthCards(ctx.cards, payments, { y, mo, from: bangkokDate(y, mo, 1), to: bangkokDate(y, mo + 1, 1) }, today)),
  }));
  return { name: ctx.name, year: y, years, months, contractCount: ctx.cards.length };
}

/** การ์ดของเดือนที่เลือก (กติกาอยู่ใน checker-cards.ts) */
export async function getCheckerMonth(checkerId: number, ym: string, q: string, page: number) {
  const r = parseMonth(ym);
  if (!r) return null;
  const ctx = await loadChecker(checkerId);
  if (!ctx) return null;
  const today = todayBkk();
  let rows = monthCards(ctx.cards, await loadPayments(ctx.db, ctx.ids, r.from, r.to, today), r, today);

  const term = q.trim();
  if (term) {
    const nameRe = flexRe(stripTitle(term)), numRe = new RegExp(escapeRe(term), "i");
    rows = rows.filter((x) => numRe.test(x.contractNumber) || nameRe.test(x.customer));
  }
  const pages = Math.max(1, Math.ceil(rows.length / REPORT_PAGE_SIZE)), pg = Math.min(Math.max(1, page), pages), offset = (pg - 1) * REPORT_PAGE_SIZE;
  return { name: ctx.name, y: r.y, mo: r.mo, value: r.value, years: [...new Set([...ctx.years, r.y])].sort((a, b) => b - a), summary: summarize(rows), total: rows.length, pages, page: pg, offset, rows: rows.slice(offset, offset + REPORT_PAGE_SIZE) };
}
