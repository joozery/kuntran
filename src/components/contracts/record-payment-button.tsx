"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Banknote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { useModal } from "@/components/providers/modal-provider";
import { recordPayment } from "@/app/(admin)/contracts/actions";

type Collector = { value: string; label: string };

/** วันนี้ตามเวลาไทย รูปแบบ YYYY-MM-DD (ใช้เป็นค่าเริ่มต้นของช่องวันที่) */
const todayBangkok = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(new Date());

export function RecordPaymentButton({ id, contractNumber, amount, collectors = [], defaultCollector }: {
  id: number; contractNumber: string; amount: number; collectors?: Collector[]; defaultCollector?: string;
}) {
  const modal = useModal();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    const res = await recordPayment(id, fd);
    setBusy(false);
    if (!res.ok) return void (await modal.error({ title: "บันทึกไม่สำเร็จ", description: res.error }));
    setOpen(false);
    await modal.success({ title: "บันทึกการชำระแล้ว", description: `ยอดคงเหลือ ฿${new Intl.NumberFormat("th-TH").format(res.remaining)}` });
    router.refresh();
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}><Banknote className="size-4" />บันทึกการชำระ</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>บันทึกการชำระเงิน</DialogTitle>
          <DialogDescription>สัญญา {contractNumber} · ตัดงวดที่ค้างเก่าสุด 1 งวด (เดือนที่ไม่ได้จ่ายจะไม่ถูกข้ามหรือเลื่อนวันครบกำหนด)</DialogDescription>
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <Field label="วันที่ชำระ" required>
              <Input name="paidDate" type="date" required defaultValue={todayBangkok()} max={todayBangkok()} />
              <span className="text-xs text-muted">กรอกวันที่ที่ลูกค้าชำระจริง — ใช้รวมในรายงานรายเดือน (เงินเก็บได้นับตามเดือนนี้)</span>
            </Field>
            <Field label="เลขที่ใบเสร็จ"><Input name="receiptNumber" maxLength={50} placeholder="เลขที่ใบเสร็จ" /></Field>
            <Field label="จำนวนเงิน" required><Input name="amount" type="number" min={0} step="0.01" inputMode="decimal" required defaultValue={amount} placeholder="จำนวนเงิน" /></Field>
            <Field label="พนักงานเก็บเงิน">
              <Select name="collector" options={collectors} defaultValue={defaultCollector} placeholder="เลือกพนักงานเก็บเงิน" />
            </Field>
            <div className="flex justify-end gap-3 pt-1">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>ยกเลิก</Button>
              <Button type="submit" disabled={busy}>{busy ? "กำลังบันทึก..." : "บันทึกการชำระ"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
