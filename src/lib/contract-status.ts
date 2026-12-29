import { getDb } from "./mongodb";
import { formDate, money, text } from "./form";
import { bangkokISO } from "./format";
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

  const returnedIn = collection === "returned" ? formDate(formData.get("returnedDate"), "วันที่รับคืน") : null, now = new Date();
  if (returnedIn && returnedIn > now) throw new Error("วันที่รับคืนเป็นวันในอนาคตไม่ได้");

  const db = await getDb(), contracts = db.collection("contracts");
  const cur = await contracts.findOne({ legacyId, deletedAt: null }, { projection: { status: 1, collectionStatus: 1, returnedAt: 1, contractDate: 1, discount: 1, "plan.total": 1 } });
  if (!cur) throw new Error("ไม่พบสัญญา");
  if (amount !== null && amount > (cur.plan?.total ?? 0)) throw new Error("ส่วนลดมากกว่ายอดรวมของสัญญา");
  if (returnedIn) {
    if (cur.contractDate && returnedIn < cur.contractDate) throw new Error("วันที่รับคืนอยู่ก่อนวันทำสัญญา");
    // รายงานแสดงสัญญาถึงเดือนที่รับคืน ถ้ารับคืนก่อนเงินก้อนสุดท้าย เงินก้อนนั้นจะหายไปจากรายงาน
    const last = await db.collection("payments").findOne({ contractId: cur._id, status: "paid", seq: { $gt: 0 }, amount: { $gt: 0 }, paidAt: { $ne: null } }, { projection: { paidAt: 1 }, sort: { paidAt: -1 } });
    if (last && bangkokISO(returnedIn)! < bangkokISO(last.paidAt)!) throw new Error("วันที่รับคืนอยู่ก่อนวันที่รับเงินครั้งล่าสุด");
  }
  // ไม่กรอกวันที่: เพิ่งรับคืน = วันนี้, ติดป้ายไว้อยู่แล้ว = คงเดิม (สัญญาเก่าไม่รู้วันที่)
  const returnedAt = collection !== "returned" ? null : returnedIn ?? (cur.collectionStatus === "returned" ? cur.returnedAt ?? null : now);
  const was = cur.discount?.enabled ? (cur.discount.amount ?? 0) : 0, changed = was !== (amount ?? 0);
  await contracts.updateOne({ _id: cur._id }, { $set: {
    status, collectionStatus: collection, returnedAt, discount: { enabled, amount, at: enabled ? (changed ? now : cur.discount?.at ?? now) : null }, updatedAt: now, ...closedAtChange(cur.status, status, now),
  } });
  // คำนวณยอดใหม่เฉพาะเมื่อส่วนลดเปลี่ยน — แค่เปลี่ยนสถานะติดตามไม่ไปขยับยอดของสัญญาเก่า
  return { settled: changed ? (await recomputeLedger(db, legacyId)).settled : false };
}
