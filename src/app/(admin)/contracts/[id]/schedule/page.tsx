import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { getContract, STATUS_LABEL } from "@/lib/contracts";
import { RecordPaymentButton } from "@/components/contracts/record-payment-button";

export const metadata = { title: "ตารางผ่อนชำระ | Kuntran Admin" };

const baht = (n: number | null | undefined) => `฿${new Intl.NumberFormat("th-TH").format(n ?? 0)}`;
const fmt = (d: Date | null | undefined) => (d ? d.toLocaleDateString("th-TH", { day: "2-digit", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }) : "-");
const cell = "border border-ink/25 px-3 py-2";

async function Schedule({ params }: { params: PageProps<"/contracts/[id]/schedule">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const data = await getContract(id);
  if (!data) notFound();
  await connection();
  const { doc: c, payments } = data;
  const l = c.ledger;
  const today = new Date();

  const paid = payments.filter((p) => p.status === "paid");
  const pending = payments.filter((p) => p.status !== "paid");
  const sum = (a: typeof payments) => a.reduce((s, p) => s + (p.amount ?? 0), 0);
  const overdue = (p: (typeof payments)[number]) => p.status !== "paid" && !!p.dueDate && p.dueDate < today;
  const nOverdue = payments.filter(overdue).length;

  const stats = [
    { label: "ยอดรวมสัญญา", value: baht(c.plan?.total) },
    { label: "เงินดาวน์", value: baht(c.plan?.downPayment) },
    { label: "ผ่อน/งวด", value: `${baht(c.plan?.installmentAmount)} × ${c.plan?.periods ?? 0}` },
    { label: "ชำระแล้ว", value: `${baht(sum(paid))} (${paid.length} งวด)` },
    { label: "คงเหลือ", value: `${baht(l?.balanceCalc ?? sum(pending))} (${pending.length} งวด)` },
    { label: "ค้างชำระ", value: nOverdue ? `${nOverdue} งวด` : "ไม่มี", warn: nOverdue > 0 },
  ];

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm"><Link href="/checker-customers"><ArrowLeft className="size-4" />กลับ</Link></Button>
          <div>
            <h2 className="text-xl font-bold">ตารางผ่อนชำระ · สัญญา {c.contractNumber}</h2>
            <p className="text-sm text-muted">{STATUS_LABEL[c.status]} · ทำสัญญา {fmt(c.contractDate)}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {l && l.pendingCount > 0 && <RecordPaymentButton id={id} contractNumber={c.contractNumber} amount={c.plan?.installmentAmount ?? 0} />}
          <Button asChild variant="outline"><Link href={`/contracts/${id}`}><FileText className="size-4" />รายละเอียดสัญญา</Link></Button>
        </div>
      </Card>

      <Card>
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-xs text-muted">ผู้ซื้อ</dt><dd className="font-medium">{c.customer?.fullName ?? "-"}</dd><dd className="text-muted">{c.customer?.phone ?? ""}</dd></div>
          <div><dt className="text-xs text-muted">ผู้ค้ำประกัน</dt><dd className="font-medium">{c.guarantor?.fullName ?? "ไม่มี"}</dd><dd className="text-muted">{c.guarantor?.phone ?? ""}</dd></div>
          <div className="sm:col-span-2"><dt className="text-xs text-muted">สินค้า</dt><dd className="font-medium">{c.product?.name ?? "-"}</dd></div>
        </dl>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-xs text-muted">{s.label}</p>
            <p className={cn("mt-1 text-base font-bold", s.warn && "text-red-600")}>{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <h3 className="mb-4 font-semibold">งวดทั้งหมด ({payments.length})</h3>
        {payments.length === 0 ? <p className="py-10 text-center text-sm text-muted">ไม่มีตารางงวดของสัญญานี้</p> : (
          <div className="overflow-x-auto rounded-xl border border-ink/25">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="bg-canvas text-xs text-ink/70">
                <tr>{["งวดที่", "ครบกำหนด", "จำนวนเงิน", "สถานะ", "วันที่ชำระ", "เลขที่ใบเสร็จ"].map((h) => <th key={h} className={cn(cell, "font-medium")}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {payments.map((p) => {
                  const late = overdue(p);
                  return (
                    <tr key={p.legacyId} className={cn("odd:bg-white even:bg-canvas/40", late && "!bg-red-50")}>
                      <td className={cn(cell, "text-center")}>{p.seq}</td>
                      <td className={cn(cell, late && "font-medium text-red-600")}>{fmt(p.dueDate)}</td>
                      <td className={cn(cell, "text-right tabular-nums")}>{baht(p.amount)}</td>
                      <td className={cn(cell, "text-center")}>
                        <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", p.status === "paid" ? "bg-brand-soft text-emerald-800" : late ? "bg-red-100 text-red-700" : "bg-canvas text-muted")}>
                          {p.status === "paid" ? "ชำระแล้ว" : late ? "เกินกำหนด" : "รอชำระ"}
                        </span>
                      </td>
                      <td className={cn(cell, "text-muted")}>{fmt(p.paidAt)}</td>
                      <td className={cn(cell, "text-muted")}>{p.receiptNumber ?? "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-canvas font-medium">
                <tr>
                  <td className={cn(cell, "text-center")} colSpan={2}>รวม</td>
                  <td className={cn(cell, "text-right tabular-nums")}>{baht(sum(payments))}</td>
                  <td className={cell} colSpan={3}>ชำระแล้ว {baht(sum(paid))} · คงเหลือ {baht(sum(pending))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function Page({ params }: PageProps<"/contracts/[id]/schedule">) {
  return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><Schedule params={params} /></Suspense>;
}
