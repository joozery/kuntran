// กติการายงานรายเดือนของเช็คเกอร์ (แบบเดียวกับแท็บรายชื่อพนักงานใน Excel ของออฟฟิศ) — ฟังก์ชันล้วนๆ ไม่แตะฐานข้อมูล
//  · 1 สัญญา = 1 การ์ด (1 แถว) ไม่ว่าเดือนนั้นจะจ่ายกี่ครั้ง
//  · แสดงตั้งแต่เดือนที่ทำสัญญา ไปทุกเดือนจนถึงเดือนที่ปิด (ผ่อนครบ/รับคืน) แม้เลยงวดสุดท้ายแล้วแต่ยังค้างอยู่
//  · เงินต้องเก็บ = ค่างวด 1 งวด เมื่อถึงวันนัดเก็บครั้งแรกแล้ว · เงินเก็บได้ = เงินที่รับจริงในเดือนนั้น
import type { CollectionStatus } from "./contract-labels";
import type { ContractStatus } from "./contracts";

export type ReportStatus = "paid" | "pending" | "overdue" | "upcoming" | "returned";

export type CardContract = {
  id: string; legacyId: number; contractNumber: string; customer: string; status: ContractStatus; collectionStatus: CollectionStatus | null;
  contractDate: Date | null; collectDate: Date | null; installment: number; hasDown: boolean; balance: number; /** วันที่ปิด: วันที่ปิดในระบบนี้ หรือวันที่รับเงินล่าสุดของสัญญาจากระบบเดิม */ finishedAt: Date | null; /** วันที่รับคืนที่กรอกในระบบนี้ */ returnedAt: Date | null;
  discount: { amount: number; at: Date | null } | null;
};
export type CardPayment = { contractId: string; seq: number; amount: number; paid: boolean; dueDate: Date | null; paidAt: Date | null; notes: string | null };
export type MonthRange = { y: number; mo: number; from: Date; to: Date };

export type ReportRow = {
  contractId: number; contractNumber: string; customer: string;
  /** วันนัดเก็บที่บันทึกในสัญญา (คงที่ ไม่เปลี่ยนตามเดือนของรายงาน) */ collectDate: Date | null;
  /** ถึงวันนัดเก็บครั้งแรกแล้ว = เป็นการ์ดที่ต้องเก็บ (P) */ isDue: boolean;
  /** เก็บได้ในเดือนนี้ (นับเพียว) รวมการ์ดที่รับคืนสินค้า เหมือน Excel */ counted: boolean;
  amount: number; collected: number; status: ReportStatus; balance: number; /** ยอดค้างตอนรับคืนสินค้า */ returnedAmount: number;
  /** สถานะสัญญา ณ เดือนนั้น: ก่อนเดือนที่ปิดยังเป็นกำลังผ่อน */ contractStatus: ContractStatus; tracking: CollectionStatus;
  /** ส่วนลดที่ให้ในเดือนนี้; true = มีส่วนลดแต่ระบบเดิมไม่ได้บันทึกจำนวน */ discount: number | true | null;
};

const bkk = (d: Date) => new Date(d.getTime() + 7 * 3600_000);
const isDownRow = (p: CardPayment, c: CardContract) => p.seq === 1 && c.hasDown && /เงินดาวน์|งวดแรก/.test(p.notes ?? "");

/** การ์ดของเดือนหนึ่ง เรียงตามลำดับของ contracts; payments ต้องมีรายการที่รับในเดือนนั้น (และงวดค้างที่ครบกำหนด ถ้าเป็นเดือนในอนาคต) */
export function monthCards(contracts: CardContract[], payments: CardPayment[], r: MonthRange, today: Date): ReportRow[] {
  const future = r.from > today;
  const inMonth = (d: Date | null) => !!d && d >= r.from && d < r.to;
  const received = new Map<string, CardPayment[]>(), scheduled = new Set<string>(), split = new Set<string>(), first = new Map<string, number>();
  for (const p of payments) {
    if (p.seq === 0) { split.add(p.contractId); continue; } // มีแถวเงินดาวน์แยกแล้ว = ยอดคงเหลือเชื่อถือได้
    if (p.seq === 1 && p.paid) first.set(p.contractId, p.amount);
    if (p.paid && inMonth(p.paidAt)) { const l = received.get(p.contractId); if (l) l.push(p); else received.set(p.contractId, [p]); }
    if (!p.paid && inMonth(p.dueDate)) scheduled.add(p.contractId);
  }
  const lastDay = new Date(Date.UTC(r.y, r.mo + 1, 0)).getUTCDate();
  const rows: ReportRow[] = [];
  for (const c of contracts) {
    if (c.contractDate && c.contractDate >= r.to) continue;
    const active = c.status === "active";
    if (!active && !(c.finishedAt && c.finishedAt >= r.from)) continue; // ปิดไปก่อนเดือนนี้แล้ว
    if (future && !scheduled.has(c.id)) continue;
    const got = (received.get(c.id) ?? []).filter((p) => !isDownRow(p, c));
    const collected = got.reduce((t, p) => t + p.amount, 0);
    // ระบบเดิมบอกแค่ว่ามีส่วนลด ไม่บอกจำนวน: สัญญาที่ปิดครบแล้วแต่ยังมียอดเหลือ ยอดนั้นคือส่วนลด (ไม่มีเครื่องหมายกำกับ นับเฉพาะยอดไม่เกิน 1 งวด)
    const flagged = got.some((p) => /ส่วนลด:\s*(?!ไม่มี)\S/.test(p.notes ?? ""));
    const leftover = c.status === "closed" && inMonth(c.finishedAt) && split.has(c.id) && c.balance > 0 && (flagged || c.balance <= c.installment) ? c.balance : null;
    const noted = leftover ?? (flagged ? true : null);
    const finished = !active && inMonth(c.finishedAt);
    const returned = (!c.returnedAt && got.some((p) => /รับคืนสินค้า/.test(p.notes ?? ""))) || (finished && c.collectionStatus === "returned");
    // ยอดรับคืน = ยอดที่ค้างตอนคืนของ; สัญญาที่ยังไม่แยกเงินดาวน์ แถวแรกคือดาวน์ ไม่ใช่ค่างวด จึงบวกกลับ (ตรงกับชีต "รับคืน")
    const returnedAmount = returned && !active ? c.balance + (c.hasDown && !split.has(c.id) ? (first.get(c.id) ?? 0) : 0) : 0;
    const isDue = !c.collectDate || c.collectDate < r.to, counted = collected > 0 || returned;
    const day = c.collectDate ? Math.min(bkk(c.collectDate).getUTCDate(), lastDay) : lastDay;
    const appointment = new Date(Date.UTC(r.y, r.mo, day, -7));
    rows.push({
      contractId: c.legacyId, contractNumber: c.contractNumber, customer: c.customer, collectDate: c.collectDate,
      isDue: isDue && !future, counted, amount: isDue ? c.installment : 0, collected,
      status: returned ? "returned" : counted || finished ? "paid" : !isDue ? "upcoming" : appointment < today ? "overdue" : "pending",
      balance: active ? c.balance : 0, returnedAmount,
      contractStatus: finished ? c.status : "active", tracking: returned || (c.collectionStatus === "returned" && active) ? "returned" : c.collectionStatus === "urgent" ? "urgent" : "normal",
      discount: c.discount && (c.discount.at ? inMonth(c.discount.at) : finished || active) ? c.discount.amount : noted,
    });
  }
  return rows;
}

export function summarize(rows: ReportRow[]) {
  const n = (f: (x: ReportRow) => boolean) => rows.filter(f).length, sum = (f: (x: ReportRow) => number) => rows.reduce((t, x) => t + f(x), 0);
  return {
    cards: rows.length, due: n((x) => x.isDue), counted: n((x) => x.counted), pending: n((x) => x.status === "pending"), overdue: n((x) => x.status === "overdue"), upcoming: n((x) => x.status === "upcoming"),
    finished: n((x) => x.contractStatus === "closed"), returned: n((x) => x.status === "returned"), returnedAmount: sum((x) => x.returnedAmount), discounts: n((x) => x.discount !== null), discount: sum((x) => (typeof x.discount === "number" ? x.discount : 0)),
    amount: sum((x) => x.amount), collected: sum((x) => x.collected), remaining: sum((x) => x.balance),
  };
}
export type ReportSummary = ReturnType<typeof summarize>;
