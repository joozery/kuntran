import type { Db } from "mongodb";

/** วันที่ (เวลาไทย 00:00) ของ ปี/เดือน/วัน — เก็บแบบเดียวกับข้อมูลที่ย้ายมา (17:00Z ของวันก่อนหน้า) */
export function bangkokDate(y: number, m0: number, d: number) {
  return new Date(Date.UTC(y, m0, d, -7));
}
export const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

/** ขอเลขลำดับถัดไปแบบ atomic (เริ่มนับต่อจากเลขสูงสุดที่มีอยู่ใน collection) */
export async function nextIds(db: Db, name: "contracts" | "customers" | "payments" | "products" | "branches", count = 1) {
  const counters = db.collection<{ _id: string; seq: number }>("counters");
  const top = await db.collection(name).find({}, { projection: { legacyId: 1 } }).sort({ legacyId: -1 }).limit(1).toArray();
  await counters.updateOne({ _id: name }, { $max: { seq: (top[0]?.legacyId as number | undefined) ?? 0 } }, { upsert: true });
  const r = await counters.findOneAndUpdate({ _id: name }, { $inc: { seq: count } }, { returnDocument: "after" });
  const last = r!.seq;
  return Array.from({ length: count }, (_, i) => last - count + 1 + i);
}

/** วันที่ปิดสัญญาเมื่อสถานะเปลี่ยน — รายงานเช็คเกอร์แสดงสัญญาถึงเดือนที่ปิด */
export function closedAtChange(from: string, to: string, at: Date) {
  if ((from === "active") === (to === "active")) return {};
  return { closedAt: to === "active" ? null : at };
}

/**
 * คำนวณยอดของสัญญาใหม่จาก "เงินที่ชำระจริง" เท่านั้น
 * - เดือนที่ไม่จ่าย = งวดนั้นยังไม่ชำระ ไม่นับเป็นจ่าย และไม่เลื่อนวันครบกำหนดของงวดใดๆ
 * - ยอดคงเหลือ = ยอดรวม − ดาวน์ − ส่วนลด − ยอดที่ชำระแล้ว (ไม่ผูกกับจำนวนเดือนที่ผ่านไป)
 * - ปิดเป็น "เสร็จสิ้นครบ" (closed) เมื่อยอดคงเหลือเป็น 0 เท่านั้น
 *   สัญญาเก่าที่ยังไม่แยกเงินดาวน์เป็นงวด 0 แถวแรกคือเงินดาวน์ ยอดจึงดูน้อยกว่าจริง 1 งวด → ไม่นับแถวนั้นก่อนตัดสินว่าครบ
 */
export async function recomputeLedger(db: Db, contractLegacyId: number) {
  const contracts = db.collection("contracts");
  const c = await contracts.findOne({ legacyId: contractLegacyId }, { projection: { _id: 1, status: 1, plan: 1, discount: 1 } });
  if (!c) throw new Error("ไม่พบสัญญา");

  const pays = await db.collection("payments")
    .find({ contractId: c._id }, { projection: { amount: 1, status: 1, dueDate: 1, paidAt: 1, seq: 1 } }).toArray();
  let paidTotal = 0, paidCount = 0, pendingCount = 0, scheduledTotal = 0;
  let lastPaidAt: Date | null = null, nextDueAt: Date | null = null;
  for (const p of pays) {
    if (p.seq === 0) continue; // งวด 0 = เงินดาวน์: ไม่นับเป็นงวดผ่อน (ยอดคงเหลือหักดาวน์จาก plan.downPayment อยู่แล้ว)
    scheduledTotal += p.amount;
    if (p.status === "paid") {
      paidTotal += p.amount; paidCount++;
      if (p.paidAt && (!lastPaidAt || p.paidAt > lastPaidAt)) lastPaidAt = p.paidAt;
    } else {
      pendingCount++;
      if (p.dueDate && (!nextDueAt || p.dueDate < nextDueAt)) nextDueAt = p.dueDate;
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const down = c.plan?.downPayment ?? 0, discount = c.discount?.enabled ? (c.discount.amount ?? 0) : 0;
  const owed = r2((c.plan?.total ?? 0) - down - discount - paidTotal), remaining = Math.max(0, owed);
  const first = down > 0 && !pays.some((p) => p.seq === 0) ? pays.find((p) => p.seq === 1 && p.status === "paid") : null;
  const settled = c.status === "active" && r2(owed + (first?.amount ?? 0)) <= 0;
  const set: Record<string, unknown> = {
    ledger: { paidTotal: r2(paidTotal), paidCount, pendingCount, installmentCount: pays.filter((p) => p.seq !== 0).length, scheduledTotal: r2(scheduledTotal), lastPaidAt, nextDueAt, balanceCalc: remaining },
    "plan.remaining": remaining,
    updatedAt: new Date(),
  };
  if (settled) { set.status = "closed"; set.closedAt = discount > 0 ? new Date() : (lastPaidAt ?? new Date()); }
  await contracts.updateOne({ _id: c._id }, { $set: set });
  return { remaining, paidTotal: r2(paidTotal), settled };
}
