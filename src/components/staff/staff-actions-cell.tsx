"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileBarChart, Pencil, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { useModal } from "@/components/providers/modal-provider";
import { deleteStaff, updateStaff } from "@/app/(admin)/staff-actions";

type P = { id: number; name: string; phone: string; active: boolean; contracts: number };

const pill = "inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-medium text-white shadow-sm transition active:scale-95";
// แต่ละปุ่มมีสีของตัวเอง: รายงาน=น้ำเงิน, ลูกค้า=เขียว, แก้ไข=เหลืองส้ม, ลบ=แดง
const tone = { report: "bg-blue-600 hover:bg-blue-700", customers: "bg-emerald-600 hover:bg-emerald-700", edit: "bg-amber-500 hover:bg-amber-600", del: "bg-red-600 hover:bg-red-700" } as const;

/** ปุ่มจัดการของเช็คเกอร์แต่ละคน: รายงานค่างวด · ลูกค้า · แก้ไข · ลบ */
export function CheckerActions({ p }: { p: P }) {
  const modal = useModal();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const res = await updateStaff("checker", p.id, new FormData(e.currentTarget));
    setBusy(false);
    if (!res.ok) return void (await modal.error({ title: "บันทึกไม่สำเร็จ", description: res.error }));
    setOpen(false);
    await modal.success("บันทึกแล้ว");
    router.refresh();
  }

  async function remove() {
    const ok = await modal.confirm({ title: `ลบ ${p.name}?`, description: "ลบแล้วจะไม่แสดงในรายชื่อและตัวเลือกของฟอร์ม", confirmText: "ลบ", variant: "danger" });
    if (!ok) return;
    const res = await deleteStaff("checker", p.id);
    if (!res.ok) return void (await modal.error({ title: "ลบไม่ได้", description: res.error }));
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-wrap justify-end gap-1.5">
        <Link href={`/checkers/${p.id}/report`} className={`${pill} ${tone.report}`}><FileBarChart className="size-3.5" />รายงานค่างวด</Link>
        <Link href={`/checker-customers?checker=${p.id}`} className={`${pill} ${tone.customers}`}><Users className="size-3.5" />ลูกค้า</Link>
        <button type="button" onClick={() => setOpen(true)} className={`${pill} ${tone.edit}`}><Pencil className="size-3.5" />แก้ไข</button>
        <button type="button" onClick={remove} className={`${pill} ${tone.del}`}><Trash2 className="size-3.5" />ลบ</button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>แก้ไขเช็คเกอร์</DialogTitle>
          <DialogDescription>แก้ชื่อแล้ว ชื่อในสัญญาที่เขาเป็นผู้ตรวจสอบ ({p.contracts} สัญญา) จะเปลี่ยนตาม</DialogDescription>
          <form onSubmit={save} className="mt-5 space-y-4">
            <Field label="ชื่อ - นามสกุล" required><Input name="name" defaultValue={p.name} maxLength={100} required /></Field>
            <Field label="เบอร์โทร"><Input name="phone" defaultValue={p.phone} maxLength={30} inputMode="tel" /></Field>
            <Field label="สถานะ"><Select name="active" defaultValue={p.active ? "yes" : "no"} options={[{ value: "yes", label: "ใช้งาน" }, { value: "no", label: "ไม่ใช้งาน (ไม่ขึ้นในตัวเลือกฟอร์ม)" }]} /></Field>
            <div className="flex justify-end gap-3 pt-1">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>ยกเลิก</Button>
              <Button type="submit" disabled={busy}>{busy ? "กำลังบันทึก..." : "บันทึก"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
