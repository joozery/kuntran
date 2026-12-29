"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/mongodb";
import { MANAGERS, requireUser } from "@/lib/auth";
import { actionError, type ActionResult } from "@/lib/form";
import { saveContractStatus } from "@/lib/contract-status";
import { insertContract } from "@/lib/contract-create";
import { payNextInstallment } from "@/lib/contract-payment";
import { saveContractEdit } from "@/lib/contract-update";

// ไฟล์นี้มีแค่ "ตรวจสิทธิ์ → เรียกงานใน lib → รีเฟรชหน้า" ส่วนกติกาอยู่ใน lib/contract-*.ts
// Server Action ถูกเรียกผ่าน POST ตรงๆ ได้ ไม่ได้ผ่านแค่ปุ่มใน UI — จึงตรวจสิทธิ์ในทุก action
//   ทุกบทบาท: สร้าง/แก้ไข/บันทึกชำระ    ผู้ดูแลระบบ+ผู้จัดการสาขา: ลบสัญญา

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
export async function updateContractStatus(legacyId: number, formData: FormData): Promise<ActionResult<{ settled: boolean }>> {
  try {
    await requireUser();
    const r = await saveContractStatus(legacyId, formData);
    revalidateContract(legacyId);
    return { ok: true, ...r };
  } catch (e) { return actionError(e, "บันทึกสถานะไม่สำเร็จ"); }
}

/** ลบแบบ soft delete: ซ่อนจากระบบแต่ข้อมูล (และรายการชำระ) ยังอยู่ กู้คืนได้ */
export async function deleteContract(legacyId: number) {
  await requireUser(MANAGERS);
  const db = await getDb();
  const r = await db.collection("contracts").updateOne({ legacyId, deletedAt: null }, { $set: { deletedAt: new Date() } });
  if (!r.matchedCount) throw new Error("ไม่พบสัญญา");
  revalidatePath("/contracts");
}
