import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { FilterForm } from "@/components/ui/filter-form";
import { MonthCards } from "@/components/staff/report/month-cards";
import { num } from "@/components/staff/report/format";
import { getCheckerMonths } from "@/lib/checker-report";

export const metadata = { title: "รายงานค่างวด | Kuntran Admin" };

async function Content({ params, searchParams }: { params: PageProps<"/checkers/[id]/report">["params"]; searchParams: PageProps<"/checkers/[id]/report">["searchParams"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const sp = await searchParams;
  const y = Number(Array.isArray(sp.year) ? sp.year[0] : sp.year);
  const d = await getCheckerMonths(id, Number.isInteger(y) ? y - 543 : null);
  if (!d) notFound();

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm"><Link href="/checkers"><ArrowLeft className="size-4" />กลับ</Link></Button>
          <div>
            <h2 className="text-xl font-bold">รายงานค่างวด · {d.name}</h2>
            <p className="text-sm text-muted">เลือกเดือนเพื่อดูการ์ดที่ต้องเก็บ จาก {num(d.contractCount)} สัญญาที่เป็นผู้ตรวจสอบ</p>
          </div>
        </div>
        <FilterForm action={`/checkers/${id}/report`} className="flex items-center gap-2">
          <span className="text-sm text-muted">ปี (พ.ศ.)</span>
          <Select name="year" aria-label="ปี" variant="pill" className="w-28" autoSubmit defaultValue={String(d.year + 543)} options={d.years.map((yy) => ({ value: String(yy + 543), label: String(yy + 543) }))} />
        </FilterForm>
      </Card>
      <MonthCards checkerId={id} year={d.year} months={d.months} />
    </div>
  );
}

export default function Page({ params, searchParams }: PageProps<"/checkers/[id]/report">) {
  return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><Content params={params} searchParams={searchParams} /></Suspense>;
}
