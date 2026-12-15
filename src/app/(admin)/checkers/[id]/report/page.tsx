import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { FilterForm } from "@/components/ui/filter-form";
import { cn } from "@/lib/utils";
import { baht } from "@/lib/format";
import { getCheckerMonths, TH_MONTHS } from "@/lib/checker-report";

export const metadata = { title: "รายงานค่างวด | Kuntran Admin" };
const num = (n: number) => n.toLocaleString("en-US");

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
            <p className="text-sm text-muted">เลือกเดือนเพื่อดูงวดที่ครบกำหนด จาก {num(d.contractCount)} สัญญาที่เป็นผู้ตรวจสอบ</p>
          </div>
        </div>
        <FilterForm action={`/checkers/${id}/report`} className="flex items-center gap-2">
          <span className="text-sm text-muted">ปี (พ.ศ.)</span>
          <Select name="year" aria-label="ปี" variant="pill" className="w-28" autoSubmit defaultValue={String(d.year + 543)} options={d.years.map((yy) => ({ value: String(yy + 543), label: String(yy + 543) }))} />
        </FilterForm>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {d.months.map((m) => {
          const empty = m.installments === 0;
          return (
            <Link key={m.value} href={`/checkers/${id}/report/${m.value}`} className={cn("rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md", empty && "opacity-60")}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold"><CalendarDays className="size-4 text-muted" />{TH_MONTHS[m.mo - 1]} {d.year + 543}</h3>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">{num(m.contracts)} สัญญา</span>
              </div>
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-muted">เงินต้องเก็บ</dt><dd className="font-medium text-orange-600">{baht(m.due)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">เงินเก็บได้</dt><dd className="font-medium text-emerald-600">{baht(m.paid)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">ยอดเหลือผ่อน</dt><dd className="font-medium text-red-600">{baht(m.remaining)}</dd></div>
              </dl>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default function Page({ params, searchParams }: PageProps<"/checkers/[id]/report">) {
  return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><Content params={params} searchParams={searchParams} /></Suspense>;
}
