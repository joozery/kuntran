import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { FilterForm } from "@/components/ui/filter-form";
import { cn } from "@/lib/utils";
import { baht } from "@/lib/format";
import { getCheckerReport, type ReportStatus } from "@/lib/checker-report";

export const metadata = { title: "รายงานค่างวด | Kuntran Admin" };

const dmy = (d: Date | null) => (d ? d.toLocaleDateString("th-TH", { day: "2-digit", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }) : "-");
const LABEL: Record<ReportStatus, string> = { paid: "ชำระแล้ว", pending: "รอชำระ", overdue: "เกินกำหนด" };
const TONE: Record<ReportStatus, string> = { paid: "bg-brand-soft text-emerald-800", pending: "bg-canvas text-muted", overdue: "bg-red-100 text-red-700" };
const cell = "border border-ink/25 px-3 py-2";

async function Content({ params, searchParams }: { params: PageProps<"/checkers/[id]/report">["params"]; searchParams: PageProps<"/checkers/[id]/report">["searchParams"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const status = (["paid", "pending", "overdue"] as const).find((s) => s === one(sp.status)) ?? "all";
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  const d = await getCheckerReport(id, one(sp.month), status, page);
  if (!d) notFound();

  const href = (over: Record<string, string | number | null>) => {
    const q = new URLSearchParams();
    const cur: Record<string, string | number | null> = { month: d.month, status: status === "all" ? null : status, page: d.page, ...over };
    for (const [k, v] of Object.entries(cur)) if (v !== null && v !== "" && !(k === "page" && v === 1)) q.set(k, String(v));
    return `/checkers/${id}/report?${q}`;
  };
  const cards = [
    { label: "งวดที่ครบกำหนด", n: d.totals.all.n, v: d.totals.all.sum },
    { label: "ชำระแล้ว", n: d.totals.paid.n, v: d.totals.paid.sum, tone: "text-emerald-700" },
    { label: "รอชำระ", n: d.totals.pending.n, v: d.totals.pending.sum },
    { label: "เกินกำหนด", n: d.totals.overdue.n, v: d.totals.overdue.sum, tone: d.totals.overdue.n ? "text-red-600" : "" },
  ];
  const pager = (
    <div className="flex items-center gap-2">
      {d.page > 1 && <Link href={href({ page: d.page - 1 })} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink"><ChevronLeft className="size-4" />ก่อนหน้า</Link>}
      {d.page < d.pages && <Link href={href({ page: d.page + 1 })} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink">ถัดไป<ChevronRight className="size-4" /></Link>}
    </div>
  );

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm"><Link href="/checkers"><ArrowLeft className="size-4" />กลับ</Link></Button>
          <div>
            <h2 className="text-xl font-bold">รายงานค่างวด · {d.person.name}</h2>
            <p className="text-sm text-muted">งวดที่ครบกำหนดในเดือนที่เลือก จาก {d.contractCount.toLocaleString("en-US")} สัญญาที่เป็นผู้ตรวจสอบ (ไม่รวมเงินดาวน์)</p>
          </div>
        </div>
        <Button asChild variant="outline"><Link href={`/checker-customers?checker=${id}`}>ดูลูกค้า</Link></Button>
      </Card>

      <FilterForm action={`/checkers/${id}/report`} className="flex flex-wrap items-center gap-2">
        <Input name="month" type="month" defaultValue={d.month} aria-label="เดือน" className="h-10 w-44 rounded-full" />
        <Select name="status" aria-label="สถานะ" variant="pill" className="w-40" defaultValue={status === "all" ? undefined : status} emptyLabel="ทุกสถานะ"
          options={[{ value: "paid", label: "ชำระแล้ว" }, { value: "pending", label: "รอชำระ" }, { value: "overdue", label: "เกินกำหนด" }]} />
        <Button type="submit" size="sm"><Search className="size-4" />ดูรายงาน</Button>
      </FilterForm>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label} className="p-4"><p className="text-xs text-muted">{c.label} ({c.n.toLocaleString("en-US")} งวด)</p><p className={cn("mt-1 text-lg font-bold", c.tone)}>{baht(c.v)}</p></Card>
        ))}
      </div>

      <Card>
        <p className="mb-3 text-sm text-muted">{d.total.toLocaleString("en-US")} รายการ · หน้า {d.page}/{d.pages}</p>
        {d.rows.length === 0 ? <p className="py-10 text-center text-sm text-muted">ไม่มีงวดที่ครบกำหนดในเดือนนี้</p> : (
          <>
            <ul className="space-y-2 md:hidden">
              {d.rows.map((r) => (
                <li key={r.key} className="rounded-2xl border border-line p-3">
                  <div className="flex items-center justify-between gap-2"><Link href={`/contracts/${r.contractId}/schedule`} className="font-semibold hover:underline">{r.contractNumber}</Link><span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", TONE[r.status])}>{LABEL[r.status]}</span></div>
                  <p className="truncate text-sm">{r.customer}</p>
                  <p className="mt-1 flex justify-between text-xs text-muted"><span>งวด {r.seq} · ครบ {dmy(r.dueDate)}</span><span className="font-medium text-ink">{baht(r.amount)}</span></p>
                  {r.status === "paid" && <p className="text-xs text-muted">จ่ายเมื่อ {dmy(r.paidAt)}{r.receipt ? ` · ใบเสร็จ ${r.receipt}` : ""}</p>}
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto rounded-xl border border-ink/25 md:block">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead className="bg-canvas text-xs text-ink/70"><tr>{["ครบกำหนด", "สัญญา", "ลูกค้า", "งวดที่", "ยอด", "สถานะ", "วันที่ชำระ", "ใบเสร็จ"].map((h) => <th key={h} className={cn(cell, "font-medium")}>{h}</th>)}</tr></thead>
                <tbody>
                  {d.rows.map((r) => (
                    <tr key={r.key} className={cn("odd:bg-white even:bg-canvas/40", r.status === "overdue" && "!bg-red-50")}>
                      <td className={cell}>{dmy(r.dueDate)}</td>
                      <td className={cell}><Link href={`/contracts/${r.contractId}/schedule`} className="font-medium hover:underline">{r.contractNumber}</Link></td>
                      <td className={cell}>{r.customer}</td>
                      <td className={cn(cell, "text-center")}>{r.seq}</td>
                      <td className={cn(cell, "text-right tabular-nums")}>{baht(r.amount)}</td>
                      <td className={cn(cell, "text-center")}><span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", TONE[r.status])}>{LABEL[r.status]}</span></td>
                      <td className={cn(cell, "text-muted")}>{dmy(r.paidAt)}</td>
                      <td className={cn(cell, "text-muted")}>{r.receipt ?? "-"}{r.slipId && <> · <a href={`/api/slips/${r.slipId}`} target="_blank" rel="noreferrer" className="font-medium text-sky-700 underline">สลีป</a></>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex justify-end text-sm text-muted">{pager}</div>
          </>
        )}
      </Card>
    </div>
  );
}

export default function Page({ params, searchParams }: PageProps<"/checkers/[id]/report">) {
  return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><Content params={params} searchParams={searchParams} /></Suspense>;
}
