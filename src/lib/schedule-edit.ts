import { bangkokDate, daysInMonth } from "./ledger";

export type ScheduleRow<Id> = { _id: Id; seq: number; amount: number; status: string; dueDate: Date | null };
export type PlanTerms = { installmentAmount: number; periods: number; collectDay: number | null };
export type ScheduleChange<Id> = {
  update: { _id: Id; set: { amount?: number; dueDate?: Date } }[];
  remove: Id[];
  append: { seq: number; amount: number; dueDate: Date }[];
};

const bkk = (d: Date) => { const t = new Date(d.getTime() + 7 * 3600_000); return { y: t.getUTCFullYear(), mo: t.getUTCMonth(), day: t.getUTCDate() }; };
const onDay = (y: number, mo: number, day: number) => { const yy = y + Math.floor(mo / 12), m = ((mo % 12) + 12) % 12; return bangkokDate(yy, m, Math.min(day, daysInMonth(yy, m))); };
/** ย้ายวันที่ไปเป็นวันที่ day ของเดือนเดิม (เดือนที่สั้นกว่าใช้วันสุดท้ายของเดือน) */
export const moveToDay = (d: Date, day: number) => { const { y, mo } = bkk(d); return onDay(y, mo, day); };
export const bkkDay = (d: Date | null | undefined) => (d ? bkk(d).day : null);

/**
 * ตารางงวดที่ต้องเปลี่ยนเมื่อแก้แผนผ่อน — แตะเฉพาะงวดที่ยังไม่จ่าย และเฉพาะสิ่งที่ผู้ใช้แก้จริง
 * ตารางจากระบบเดิมมีจำนวนแถว/เลขงวดไม่ตรงกับแผนอยู่มาก จึงคิดจาก "ส่วนต่าง" ไม่สร้างตารางใหม่ทั้งชุด
 */
export function scheduleChanges<Id>(rows: ScheduleRow<Id>[], before: PlanTerms, after: PlanTerms, contractDate: Date | null): ScheduleChange<Id> {
  const inst = rows.filter((r) => r.seq !== 0);
  const at = (r: ScheduleRow<Id>) => r.dueDate?.getTime() ?? 0;
  const lastFirst = [...inst].sort((a, b) => at(b) - at(a) || b.seq - a.seq);
  const pending = lastFirst.filter((r) => r.status !== "paid");
  const delta = after.periods - before.periods;
  const newDay = after.collectDay !== null && after.collectDay !== before.collectDay ? after.collectDay : null;

  if (delta < 0 && pending.length < -delta) throw new Error(`ลดจำนวนงวดไม่ได้: เหลืองวดที่ยังไม่จ่ายแค่ ${pending.length} งวด`);
  const remove = delta < 0 ? pending.slice(0, -delta) : [];

  const update: ScheduleChange<Id>["update"] = [];
  for (const r of pending.slice(remove.length)) {
    const set: { amount?: number; dueDate?: Date } = {};
    // งวดที่เคยตั้งยอดไว้ต่างจากแผน (เช่น จ่ายบางส่วน) คงไว้ตามเดิม
    if (after.installmentAmount !== before.installmentAmount && r.amount === before.installmentAmount) set.amount = after.installmentAmount;
    if (newDay !== null && r.dueDate) { const d = moveToDay(r.dueDate, newDay); if (d.getTime() !== r.dueDate.getTime()) set.dueDate = d; }
    if (Object.keys(set).length) update.push({ _id: r._id, set });
  }

  const append: ScheduleChange<Id>["append"] = [];
  if (delta > 0) {
    const last = lastFirst[0]?.dueDate ?? contractDate;
    if (!last) throw new Error("เพิ่มงวดไม่ได้: สัญญานี้ไม่มีวันที่ทำสัญญา");
    // ไม่ได้แก้วันเก็บ → ใช้วันเดิมของตาราง (ดู 3 งวดท้าย กันเดือน ก.พ. ที่ถูกปัดเป็นวันที่ 28)
    const day = newDay ?? (Math.max(0, ...lastFirst.slice(0, 3).map((r) => bkkDay(r.dueDate) ?? 0)) || after.collectDay || bkk(last).day);
    const { y, mo } = bkk(last);
    const seq = Math.max(0, ...inst.map((r) => r.seq));
    for (let i = 1; i <= delta; i++) append.push({ seq: seq + i, amount: after.installmentAmount, dueDate: onDay(y, mo + i, day) });
  }
  return { update, remove: remove.map((r) => r._id), append };
}
