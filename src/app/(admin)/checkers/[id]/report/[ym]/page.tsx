import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ReportFilters } from "@/components/staff/report-filters";
import { MonthTable } from "@/components/staff/report/month-table";
import { MonthSummary } from "@/components/staff/report/month-summary";
import { num } from "@/components/staff/report/format";
import { baht } from "@/lib/format";
import { getCheckerMonth, TH_MONTHS } from "@/lib/checker-report";

export const metadata = { title: "รายงานค่างวดรายเดือน | Kuntran Admin" };

async function Content({ params, searchParams }: { params: PageProps<"/checkers/[id]/report/[ym]">["params"]; searchParams: PageProps<"/checkers/[id]/report/[ym]">["searchParams"] }) {
  const { id: rawId, ym } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id)) notFound();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = one(sp.q).trim().slice(0, 80);
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  const d = await getCheckerMonth(id, ym, q, page);
  if (!d) notFound();

  const base = `/checkers/${id}/report`;
  const s = d.summary;
  const hrefOf = (p: number) => `${base}/${d.value}?${new URLSearchParams({ ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="sm"><Link href={base}><ArrowLeft className="size-4" />ทุกเดือน</Link></Button>
        <p className="text-sm text-muted">รายงานค่างวด · {d.name}</p>
      </div>

      <ReportFilters base={base} y={d.y} mo={d.mo} q={q} years={d.years} />

      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50 px-5 py-4">
          <div>
            <h3 className="text-lg font-bold">{TH_MONTHS[d.mo]} {d.y + 543}</h3>
            <p className="text-sm text-ink/80">{num(s.contracts)} สัญญา | เงินต้องเก็บ: {baht(s.due)} | เงินเก็บได้: {baht(s.collected)} | ยอดเหลือผ่อน: {baht(s.remaining)}</p>
          </div>
          <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-800">{num(d.total)} รายการ</span>
        </div>
        <MonthTable rows={d.rows} offset={d.offset} page={d.page} pages={d.pages} hrefOf={hrefOf} empty={q ? "ไม่พบรายการที่ค้นหา" : "ไม่มีงวดที่ครบกำหนดในเดือนนี้"} />
      </Card>

      <Card className="p-0">
        <h3 className="border-b border-line px-5 py-4 text-lg font-bold">สรุปข้อมูล</h3>
        <MonthSummary s={s} />
      </Card>
      <p className="text-xs text-muted">คอลัมน์ นับเพียว แดง และ P แดง ยังไม่มีเงื่อนไข จึงแสดง “-” ไว้ก่อน</p>
    </div>
  );
}

export default function Page({ params, searchParams }: PageProps<"/checkers/[id]/report/[ym]">) {
  return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><Content params={params} searchParams={searchParams} /></Suspense>;
}
