import { ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { money, text } from "./form";
import { bangkokDate, daysInMonth, recomputeLedger } from "./ledger";
import { resolveStaff } from "./staff-resolve";

/** บันทึกรับชำระ 1 งวด: ตัดงวดที่ค้างเก่าสุดก่อน (เดือนที่ไม่จ่ายจะไม่ถูกข้ามหรือเลื่อนวัน) — ผู้เรียกต้องตรวจสิทธิ์ก่อน */
export async function payNextInstallment(contractLegacyId: number, formData?: FormData): Promise<{ remaining: number }> {
  const db = await getDb();
  const c = await db.collection("contracts").findOne({ legacyId: contractLegacyId, deletedAt: null }, { projection: { _id: 1 } });
  if (!c) throw new Error("ไม่พบสัญญา");
  const receipt = formData ? text(formData.get("receiptNumber"), 50) : null;
  // วันที่ชำระจริง (เวลาไทย) — ใช้นับเงินเก็บได้ตามเดือนในรายงาน; ว่าง = วันนี้
  let paidAt = new Date();
  const ds = formData ? text(formData.get("paidDate"), 10) : null;
  if (ds) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ds);
    const [y, mo, d] = m ? [Number(m[1]), Number(m[2]) - 1, Number(m[3])] : [0, 0, 0];
    if (!m || y < 2020 || y > 2100 || mo > 11 || d < 1 || d > daysInMonth(y, mo)) throw new Error("วันที่ชำระไม่ถูกต้อง");
    paidAt = bangkokDate(y, mo, d);
    if (paidAt.getTime() > Date.now()) throw new Error("วันที่ชำระเป็นวันในอนาคตไม่ได้");
  }
  const amount = formData && text(formData.get("amount")) !== null ? money(formData.get("amount")) : undefined;
  if (amount !== undefined && (amount === null || amount <= 0)) throw new Error("จำนวนเงินไม่ถูกต้อง");
  const collector = formData ? await resolveStaff(db, "collector", formData.get("collector")) : null;
  const slipRaw = formData ? text(formData.get("slipId"), 40) : null;
  if (slipRaw && (!ObjectId.isValid(slipRaw) || !(await db.collection("slips").findOne({ _id: new ObjectId(slipRaw) }, { projection: { _id: 1 } })))) throw new Error("ไม่พบไฟล์สลีปที่แนบ");
  // recordedAt = รับชำระในระบบนี้ (scripts/sync-legacy.mjs จะไม่ทับ)
  const next = await db.collection("payments").findOneAndUpdate(
    { contractId: c._id, status: "pending" },
    { $set: { status: "paid", paidAt, recordedAt: new Date(), ...(receipt ? { receiptNumber: receipt } : {}), ...(amount !== undefined ? { amount } : {}), ...(collector ? { collector } : {}), ...(slipRaw ? { slipId: slipRaw } : {}) } },
    { sort: { seq: 1 }, returnDocument: "after" },
  );
  if (!next) throw new Error("ไม่มีงวดที่ค้างชำระแล้ว");
  const { remaining } = await recomputeLedger(db, contractLegacyId);
  return { remaining };
}
