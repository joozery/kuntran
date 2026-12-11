"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Banknote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useModal } from "@/components/providers/modal-provider";
import { recordPayment } from "@/app/(admin)/contracts/actions";

export function RecordPaymentButton({ id, contractNumber, amount }: { id: number; contractNumber: string; amount: number }) {
  const modal = useModal();
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  async function onClick() {
    const ok = await modal.confirm({
      title: `บันทึกรับชำระ สัญญา ${contractNumber}?`,
      description: `ตัดงวดที่ค้างเก่าสุด 1 งวด จำนวน ฿${new Intl.NumberFormat("th-TH").format(amount)} (เดือนที่ไม่ได้จ่ายจะไม่ถูกข้ามหรือเลื่อนวันครบกำหนด)`,
      confirmText: "บันทึกการชำระ",
    });
    if (!ok) return;
    setBusy(true);
    const res = await recordPayment(id);
    setBusy(false);
    if (!res.ok) return void (await modal.error({ title: "บันทึกไม่สำเร็จ", description: res.error }));
    await modal.success({ title: "บันทึกการชำระแล้ว", description: `ยอดคงเหลือ ฿${new Intl.NumberFormat("th-TH").format(res.remaining)}` });
    router.refresh();
  }

  return <Button onClick={onClick} disabled={busy}><Banknote className="size-4" />{busy ? "กำลังบันทึก..." : "บันทึกการชำระ"}</Button>;
}
