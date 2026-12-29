import { getDb } from "./mongodb";
import { money, text } from "./form";
import { closedAtChange, recomputeLedger } from "./ledger";
import { STATUSES, type CollectionStatus, type ContractStatus } from "./contracts";

const COLLECTION: CollectionStatus[] = ["normal", "urgent", "returned"];

/** บันทึกสถานะสัญญา / สถานะติดตาม / ส่วนลด — ส่วนลดหักจากยอดคงเหลือ ถ้าหักแล้วยอดครบ สัญญาเป็น "เสร็จสิ้นครบ" เอง; รับคืนสินค้า = สัญญา "เสร็จสิ้น" เอง; ผู้เรียกต้องตรวจสิทธิ์ก่อน */
export async function saveContractStatus(legacyId: number, formData: FormData): Promise<{ settled: boolean }> {
  let status = text(formData.get("status")) as ContractStatus | null;
  const collection = text(formData.get("collectionStatus")) as CollectionStatus | null;
  const enabled = formData.get("discount") === "yes";
  if (!status || !STATUSES.includes(status)) throw new Error("สถานะสัญญาไม่ถูกต้อง");
  if (!collection || !COLLECTION.includes(collection)) throw new Error("สถานะการติดตามไม่ถูกต้อง");
  if (collection === "returned" && status === "active") status = "completed"; // รับของคืนแล้ว = จบสัญญาโดยผ่อนไม่ครบ
  const amount = enabled ? money(formData.get("discountAmount")) : null;
  if (enabled && (amount === null || amount <= 0)) throw new Error("กรอกจำนวนเงินส่วนลดให้ถูกต้อง");

  const db = await getDb(), contracts = db.collection("contracts");
  const cur = await contracts.findOne({ legacyId, deletedAt: null }, { projection: { status: 1, discount: 1, "plan.total": 1 } });
  if (!cur) throw new Error("ไม่พบสัญญา");
  if (amount !== null && amount > (cur.plan?.total ?? 0)) throw new Error("ส่วนลดมากกว่ายอดรวมของสัญญา");
  const was = cur.discount?.enabled ? (cur.discount.amount ?? 0) : 0, changed = was !== (amount ?? 0), now = new Date();
  await contracts.updateOne({ _id: cur._id }, { $set: {
    status, collectionStatus: collection, discount: { enabled, amount, at: enabled ? (changed ? now : cur.discount?.at ?? now) : null }, updatedAt: now, ...closedAtChange(cur.status, status, now),
  } });
  // คำนวณยอดใหม่เฉพาะเมื่อส่วนลดเปลี่ยน — แค่เปลี่ยนสถานะติดตามไม่ไปขยับยอดของสัญญาเก่า
  return { settled: changed ? (await recomputeLedger(db, legacyId)).settled : false };
}
