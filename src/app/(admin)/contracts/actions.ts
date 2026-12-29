"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/mongodb";
import { MANAGERS, requireUser } from "@/lib/auth";
import { actionError, money, text, type ActionResult } from "@/lib/form";
import { STATUSES, type CollectionStatus, type ContractStatus } from "@/lib/contracts";
import { insertContract } from "@/lib/contract-create";
import { payNextInstallment } from "@/lib/contract-payment";
import { saveContractEdit } from "@/lib/contract-update";

// ไฟล์นี้มีแค่ "ตรวจสิทธิ์ → เรียกงานใน lib → รีเฟรชหน้า" ส่วนกติกาอยู่ใน lib/contract-*.ts
// Server Action ถูกเรียกผ่าน POST ตรงๆ ได้ ไม่ได้ผ่านแค่ปุ่มใน UI — จึงตรวจสิทธิ์ในทุก action
//   ทุกบทบาท: สร้าง/แก้ไข/บันทึกชำระ    ผู้ดูแลระบบ+ผู้จัดการสาขา: ลบสัญญา

const COLLECTION: CollectionStatus[] = ["normal", "urgent", "returned"];

function revalidateContract(legacyId: number) {
  revalidatePath("/contracts");
  revalidatePath(`/contracts/${legacyId}`);
  revalidatePath(`/contracts/${legacyId}/schedule`);
}

export async function createContract(formData: FormData): Promise<{ ok: true; id: number; contractNumber: string } | { ok: false; error: string }> {
  try {
    await requireUser();
    const r = await insertContract(formData);
    revalidatePath("/contracts");
    return { ok: true, ...r };
  } catch (e) { return actionError(e, "สร้างสัญญาไม่สำเร็จ"); }
}

export async function updateContract(legacyId: number, formData: FormData): Promise<ActionResult> {
  try {
    await requireUser();
    await saveContractEdit(legacyId, formData);
    revalidateContract(legacyId);
    revalidatePath("/customers");
    return { ok: true };
  } catch (e) { return actionError(e, "บันทึกการแก้ไขไม่สำเร็จ"); }
}

export async function recordPayment(contractLegacyId: number, formData?: FormData): Promise<{ ok: true; remaining: number } | { ok: false; error: string }> {
  try {
    await requireUser();
    const r = await payNextInstallment(contractLegacyId, formData);
    revalidateContract(contractLegacyId);
    return { ok: true, ...r };
  } catch (e) { return actionError(e, "บันทึกการชำระไม่สำเร็จ"); }
}

/** จัดการสถานะจากหน้าตารางผ่อนชำระ: สถานะสัญญา / สถานะติดตาม / ส่วนลด */
export async function updateContractStatus(legacyId: number, formData: FormData): Promise<ActionResult> {
  await requireUser();
  const status = text(formData.get("status")) as ContractStatus | null;
  const collection = text(formData.get("collectionStatus")) as CollectionStatus | null;
  const hasDiscount = formData.get("discount") === "yes";
  if (!status || !STATUSES.includes(status)) return { ok: false, error: "สถานะสัญญาไม่ถูกต้อง" };
  if (!collection || !COLLECTION.includes(collection)) return { ok: false, error: "สถานะการติดตามไม่ถูกต้อง" };
  const amount = hasDiscount ? money(formData.get("discountAmount")) : null;
  if (hasDiscount && (amount === null || amount <= 0)) return { ok: false, error: "กรอกจำนวนเงินส่วนลดให้ถูกต้อง" };

  const db = await getDb();
  const r = await db.collection("contracts").updateOne(
    { legacyId, deletedAt: null },
    { $set: { status, collectionStatus: collection, discount: { enabled: hasDiscount, amount }, updatedAt: new Date() } },
  );
  if (!r.matchedCount) return { ok: false, error: "ไม่พบสัญญา" };
  revalidateContract(legacyId);
  return { ok: true };
}

/** ลบแบบ soft delete: ซ่อนจากระบบแต่ข้อมูล (และรายการชำระ) ยังอยู่ กู้คืนได้ */
export async function deleteContract(legacyId: number) {
  await requireUser(MANAGERS);
  const db = await getDb();
  const r = await db.collection("contracts").updateOne({ legacyId, deletedAt: null }, { $set: { deletedAt: new Date() } });
  if (!r.matchedCount) throw new Error("ไม่พบสัญญา");
  revalidatePath("/contracts");
}
