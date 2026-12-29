import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Pencil, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { contractStatusText, getContract } from "@/lib/contracts";
import { getStaffOptions } from "@/lib/staff";
import { RecordPaymentButton } from "@/components/contracts/record-payment-button";

const baht = (n: number | null | undefined) => `฿${new Intl.NumberFormat("th-TH").format(n ?? 0)}`;
const fmt = (d: Date | null | undefined) =>
  d ? d.toLocaleDateString("th-TH", { day: "2-digit", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }) : "-";

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium">{children ?? "-"}</dd>
    </div>
  );
}

async function Detail({ params }: { params: PageProps<"/contracts/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [data, staff] = await Promise.all([getContract(id), getStaffOptions()]);
  if (!data) notFound();
  const { doc: c, payments } = data;
  const l = c.ledger;

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm"><Link href="/contracts"><ArrowLeft className="size-4" />กลับ</Link></Button>
          <div>
            <h2 className="text-xl font-bold">สัญญา {c.contractNumber}</h2>
            <p className="text-sm text-muted">{contractStatusText(c.status, c.collectionStatus)} · ทำสัญญา {fmt(c.contractDate)}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {l && l.pendingCount > 0 && <RecordPaymentButton id={id} contractNumber={c.contractNumber} amount={c.plan?.installmentAmount ?? 0} collectors={staff.collectors} defaultCollector={c.staff?.collector?.legacyId != null ? String(c.staff.collector.legacyId) : undefined} />}
          <Button asChild variant="outline"><a href={`/print/contracts/${id}`} target="_blank" rel="noreferrer"><Printer className="size-4" />พิมพ์</a></Button>
          <Button asChild variant="outline"><Link href={`/contracts/${id}/edit`}><Pencil className="size-4" />แก้ไข</Link></Button>
        </div>
      </Card>

      {c.dataIssues.length > 0 && (
        <Card className="flex items-start gap-3 bg-amber-50 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>ข้อมูลจากระบบเดิมที่ควรตรวจสอบ: {c.dataIssues.join(", ")}</div>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card><h3 className="mb-4 font-semibold">ลูกค้า / ผู้ค้ำ</h3>
          <dl className="grid grid-cols-2 gap-4">
            <Item label="ลูกค้า">{c.customer?.fullName}</Item>
            <Item label="เบอร์โทร">{c.customer?.phone}</Item>
            <Item label="ผู้ค้ำ">{c.guarantor?.fullName}</Item>
            <Item label="เบอร์ผู้ค้ำ">{c.guarantor?.phone}</Item>
          </dl>
        </Card>
        <Card><h3 className="mb-4 font-semibold">สินค้า</h3>
          <dl className="grid grid-cols-2 gap-4">
            <Item label="สินค้า">{c.product?.name}</Item>
            <Item label="หมวด / รุ่น">{[c.product?.category, c.product?.model].filter(Boolean).join(" / ") || "-"}</Item>
            <Item label="Serial">{c.product?.serialNumber}</Item>
          </dl>
        </Card>
        <Card><h3 className="mb-4 font-semibold">แผนผ่อนชำระ</h3>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Item label="ยอดรวม">{baht(c.plan?.total)}</Item>
            <Item label="เงินดาวน์">{baht(c.plan?.downPayment)}</Item>
            <Item label="ผ่อน/เดือน">{baht(c.plan?.installmentAmount)} × {c.plan?.periods} งวด</Item>
            <Item label="เริ่ม">{fmt(c.plan?.startDate)}</Item>
            <Item label="สิ้นสุด">{fmt(c.plan?.endDate)}</Item>
            <Item label="คงเหลือ (ระบบเดิม)">{baht(c.plan?.remaining)}</Item>
            {l && <Item label="ชำระแล้ว">{baht(l.paidTotal)} ({l.paidCount} งวด)</Item>}
            {l && <Item label="งวดถัดไป">{fmt(l.nextDueAt)}</Item>}
          </dl>
        </Card>
        <Card><h3 className="mb-4 font-semibold">ทีมงาน</h3>
          <dl className="grid grid-cols-2 gap-4">
            <Item label="พนักงานขาย">{c.staff?.salesperson?.name}</Item>
            <Item label="ผู้ตรวจสอบ">{c.staff?.inspector?.name}</Item>
            <Item label="สาย">{c.line}</Item>
            <Item label="ผู้เก็บเงิน">{c.staff?.collector?.name}</Item>
          </dl>
          {c.notes && <p className="mt-4 text-sm text-muted">หมายเหตุ: {c.notes}</p>}
        </Card>
      </div>

      <Card>
        <h3 className="mb-4 font-semibold">ตารางงวด ({payments.filter((p) => p.seq !== 0).length})</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">{["งวดที่", "ครบกำหนด", "จำนวน", "สถานะ", "วันที่ชำระ", "ใบเสร็จ"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.legacyId} className="border-b border-line/60 last:border-0">
                  <td className="px-3 py-2">{p.seq === 0 ? "0 (ดาวน์)" : p.seq}</td>
                  <td className="px-3 py-2 text-muted">{fmt(p.dueDate)}</td>
                  <td className="px-3 py-2">{baht(p.amount)}</td>
                  <td className="px-3 py-2">
                    <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", p.status === "paid" ? "bg-brand-soft text-emerald-800" : "bg-canvas text-muted")}>
                      {p.status === "paid" ? "ชำระแล้ว" : "รอชำระ"}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted">{fmt(p.paidAt)}</td>
                  <td className="px-3 py-2 text-muted">{p.receiptNumber ?? "-"}{p.slipId && <> · <a href={`/api/slips/${p.slipId}`} target="_blank" rel="noreferrer" className="font-medium text-sky-700 underline">สลีป</a></>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default function Page({ params }: PageProps<"/contracts/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
      <Detail params={params} />
    </Suspense>
  );
}
