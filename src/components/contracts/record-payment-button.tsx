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
    const form = new FormData(e.currentTarget);
    const file = form.get("slip");
    form.delete("slip"); // ไฟล์ไม่ส่งผ่าน Server Action (จำกัดขนาดตัว body) — อัปโหลดแยกก่อนแล้วแนบเฉพาะ id
    setBusy(true);
    if (file instanceof File && file.size > 0) {
      const up = new FormData();
      up.set("file", file);
      const r = await fetch("/api/slips", { method: "POST", body: up }).catch(() => null);
      const j = r ? ((await r.json().catch(() => null)) as { id?: string; error?: string } | null) : null;
      if (!r?.ok || !j?.id) {
        setBusy(false);
        return void (await modal.error({ title: "อัปโหลดสลีปไม่สำเร็จ", description: j?.error ?? "เชื่อมต่อไม่ได้ ลองใหม่อีกครั้ง" }));
      }
      form.set("slipId", j.id);
    }
    const res = await recordPayment(id, form);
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
            <Field label="แนบสลีป (ถ้ามี)">
              <input name="slip" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="block w-full rounded-xl border border-line bg-white text-sm file:mr-3 file:h-11 file:cursor-pointer file:border-0 file:bg-canvas file:px-4 file:text-sm file:font-medium" />
              <span className="text-xs text-muted">รูปภาพ (JPG, PNG, WebP) หรือ PDF ไม่เกิน 5 MB</span>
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
