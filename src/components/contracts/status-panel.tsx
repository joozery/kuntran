"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/field";
import { useModal } from "@/components/providers/modal-provider";
import { updateContractStatus } from "@/app/(admin)/contracts/actions";
import { COLLECTION_LABEL, STATUS_PANEL_LABEL, type CollectionStatus } from "@/lib/contract-labels";
import type { ContractStatus } from "@/lib/contracts";

const opts = <T extends string>(m: Record<T, string>) => (Object.keys(m) as T[]).map((v) => ({ value: v, label: m[v] }));
const row = "flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3";
const lab = "text-sm font-medium sm:w-28 sm:shrink-0";

const todayBangkok = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(new Date());
const thaiDate = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${d}/${m}/${y + 543}`; };

export function StatusPanel({ id, status, collectionStatus, discount, returnedDate }: {
  id: number; status: ContractStatus; collectionStatus: CollectionStatus; discount: { enabled: boolean; amount: number | null } | null; returnedDate: string | null;
}) {
  const modal = useModal();
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [st, setSt] = React.useState<ContractStatus>(status);
  const [co, setCo] = React.useState<CollectionStatus>(collectionStatus);
  const [returned, setReturned] = React.useState(returnedDate ?? "");
  const unknownDate = collectionStatus === "returned" && !returnedDate; // สัญญาเก่าที่ไม่รู้วันรับคืน เว้นว่างได้
  const [hasDiscount, setHasDiscount] = React.useState(discount?.enabled ? "yes" : "no");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const disc = fd.get("discount") === "yes" ? `ส่วนลด ฿${new Intl.NumberFormat("th-TH").format(Number(fd.get("discountAmount")) || 0)}` : "ไม่มีส่วนลด";
    const ok = await modal.confirm({ title: "ยืนยันการบันทึกสถานะ?", description: `${STATUS_PANEL_LABEL[st]} · ${COLLECTION_LABEL[co]}${co === "returned" && returned ? ` วันที่ ${thaiDate(returned)}` : ""} · ${disc}`, confirmText: "บันทึก" });
    if (!ok) return;
    setBusy(true);
    const res = await updateContractStatus(id, fd);
    setBusy(false);
    if (!res.ok) return void (await modal.error({ title: "บันทึกไม่สำเร็จ", description: res.error }));
    if (res.settled) setSt("closed");
    await modal.success(res.settled ? "หักส่วนลดแล้วยอดครบ — สัญญาเสร็จสิ้นครบ" : "บันทึกสถานะแล้ว");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className={row}><span className={lab}>สถานะสัญญา :</span>
        <div className="flex-1"><Select name="status" value={st} onValueChange={(v) => { setSt(v as ContractStatus); if (v === "active" && co === "returned") setCo("normal"); }} options={opts(STATUS_PANEL_LABEL)} /></div></div>
      <div className={row}><span className={lab}>สถานะติดตาม :</span>
        <div className="flex-1"><Select name="collectionStatus" value={co} onValueChange={(v) => { setCo(v as CollectionStatus); if (v === "returned") { if (st === "active") setSt("completed"); if (!returned && !unknownDate) setReturned(todayBangkok()); } }} options={opts(COLLECTION_LABEL)} /></div></div>
      {co === "returned" && (
        <div className={row}><label htmlFor="returnedDate" className={lab}>วันที่รับคืน :</label>
          <div className="flex-1">
            <Input id="returnedDate" name="returnedDate" type="date" required={!unknownDate} value={returned} max={todayBangkok()} onChange={(e) => setReturned(e.target.value)} />
            {unknownDate && !returned && <p className="mt-1 text-xs text-muted">ระบบเดิมไม่ได้บันทึกวันที่ไว้ รายงานจึงใช้เดือนที่จ่ายเงินครั้งสุดท้ายแทน</p>}
          </div></div>
      )}
      <div className={row}><span className={lab}>ส่วนลด :</span>
        <div className="flex-1"><Select name="discount" value={hasDiscount} onValueChange={setHasDiscount} options={[{ value: "no", label: "ไม่มีส่วนลด" }, { value: "yes", label: "ส่วนลด" }]} /></div></div>
      {hasDiscount === "yes" && (
        <div className={row}><span className={lab}>จำนวนส่วนลด :</span>
          <div className="flex-1"><Input name="discountAmount" type="number" min={0} step="0.01" required defaultValue={discount?.amount ?? ""} placeholder="บาท" /></div></div>
      )}
      <Button type="submit" className="w-full" disabled={busy}><Save className="size-4" />{busy ? "กำลังบันทึก..." : "บันทึกสถานะ"}</Button>
    </form>
  );
}
