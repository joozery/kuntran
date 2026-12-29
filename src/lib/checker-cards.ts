// กติการายงานรายเดือนของเช็คเกอร์ (แบบเดียวกับแท็บรายชื่อพนักงานใน Excel ของออฟฟิศ) — ฟังก์ชันล้วนๆ ไม่แตะฐานข้อมูล
//  · 1 สัญญา = 1 การ์ด (1 แถว) ไม่ว่าเดือนนั้นจะจ่ายกี่ครั้ง
//  · แสดงตั้งแต่เดือนที่ทำสัญญา ไปทุกเดือนจนถึงเดือนที่ปิด (ผ่อนครบ/รับคืน) แม้เลยงวดสุดท้ายแล้วแต่ยังค้างอยู่
//  · เงินต้องเก็บ = ค่างวด 1 งวด เมื่อถึงวันนัดเก็บครั้งแรกแล้ว · เงินเก็บได้ = เงินที่รับจริงในเดือนนั้น
export type ReportStatus = "paid" | "pending" | "overdue" | "upcoming";

export type CardContract = {
  id: string; legacyId: number; contractNumber: string; customer: string; active: boolean;
  contractDate: Date | null; collectDate: Date | null; installment: number; hasDown: boolean; balance: number; lastPaidAt: Date | null;
};
export type CardPayment = { contractId: string; seq: number; amount: number; paid: boolean; dueDate: Date | null; paidAt: Date | null; notes: string | null };
export type MonthRange = { y: number; mo: number; from: Date; to: Date };

export type ReportRow = {
  contractId: number; contractNumber: string; customer: string;
  /** วันนัดเก็บที่บันทึกในสัญญา (คงที่ ไม่เปลี่ยนตามเดือนของรายงาน) */ collectDate: Date | null;
  /** ถึงวันนัดเก็บครั้งแรกแล้ว = เป็นการ์ดที่ต้องเก็บ (P) */ isDue: boolean;
  /** เก็บได้ในเดือนนี้ (นับเพียว) รวมการ์ดที่รับคืนสินค้า เหมือน Excel */ counted: boolean;
  amount: number; collected: number; status: ReportStatus; note: string | null; balance: number;
};

const bkk = (d: Date) => new Date(d.getTime() + 7 * 3600_000);
const isDownRow = (p: CardPayment, c: CardContract) => p.seq === 1 && c.hasDown && /เงินดาวน์|งวดแรก/.test(p.notes ?? "");

/** การ์ดของเดือนหนึ่ง เรียงตามลำดับของ contracts; payments ต้องมีรายการที่รับในเดือนนั้น (และงวดค้างที่ครบกำหนด ถ้าเป็นเดือนในอนาคต) */
export function monthCards(contracts: CardContract[], payments: CardPayment[], r: MonthRange, today: Date): ReportRow[] {
  const future = r.from > today;
  const inMonth = (d: Date | null) => !!d && d >= r.from && d < r.to;
  const received = new Map<string, CardPayment[]>(), scheduled = new Set<string>();
  for (const p of payments) {
    if (p.paid && inMonth(p.paidAt)) { const l = received.get(p.contractId); if (l) l.push(p); else received.set(p.contractId, [p]); }
    if (!p.paid && inMonth(p.dueDate)) scheduled.add(p.contractId);
  }
  const lastDay = new Date(Date.UTC(r.y, r.mo + 1, 0)).getUTCDate();
  const rows: ReportRow[] = [];
  for (const c of contracts) {
    if (c.contractDate && c.contractDate >= r.to) continue;
    if (!c.active && !(c.lastPaidAt && c.lastPaidAt >= r.from)) continue; // ปิดไปก่อนเดือนนี้แล้ว
    if (future && !scheduled.has(c.id)) continue;
    const got = (received.get(c.id) ?? []).filter((p) => !isDownRow(p, c));
    const returned = got.some((p) => /รับคืนสินค้า/.test(p.notes ?? ""));
    const collected = got.reduce((t, p) => t + p.amount, 0);
    const discount = got.map((p) => /ส่วนลด:\s*([\d,]+(?:\.\d+)?)/.exec(p.notes ?? "")?.[1]).find((x) => x && Number(x.replace(/,/g, "")) > 0);
    const finished = !c.active && inMonth(c.lastPaidAt);
    const isDue = !c.collectDate || c.collectDate < r.to, counted = collected > 0 || returned;
    const day = c.collectDate ? Math.min(bkk(c.collectDate).getUTCDate(), lastDay) : lastDay;
    const appointment = new Date(Date.UTC(r.y, r.mo, day, -7));
    rows.push({
      contractId: c.legacyId, contractNumber: c.contractNumber, customer: c.customer, collectDate: c.collectDate,
      isDue: isDue && !future, counted, amount: isDue ? c.installment : 0, collected,
      status: counted ? "paid" : !isDue ? "upcoming" : appointment < today ? "overdue" : "pending",
      note: [returned ? "รับคืน" : finished ? "ครบ" : null, discount ? `ลด ${discount}` : null].filter(Boolean).join(" · ") || null,
      balance: c.active ? c.balance : 0,
    });
  }
  return rows;
}

export function summarize(rows: ReportRow[]) {
  const n = (f: (x: ReportRow) => boolean) => rows.filter(f).length, sum = (f: (x: ReportRow) => number) => rows.reduce((t, x) => t + f(x), 0);
  return {
    cards: rows.length, due: n((x) => x.isDue), counted: n((x) => x.counted), pending: n((x) => x.status === "pending"), overdue: n((x) => x.status === "overdue"), upcoming: n((x) => x.status === "upcoming"),
    finished: n((x) => !!x.note?.includes("ครบ")), returned: n((x) => !!x.note?.includes("รับคืน")),
    amount: sum((x) => x.amount), collected: sum((x) => x.collected), remaining: sum((x) => x.balance),
  };
}
export type ReportSummary = ReturnType<typeof summarize>;
