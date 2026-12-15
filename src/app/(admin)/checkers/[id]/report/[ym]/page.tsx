import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ReportFilters } from "@/components/staff/report-filters";
import { cn } from "@/lib/utils";
import { baht } from "@/lib/format";
import { getCheckerMonth, getCheckerMonths, TH_MONTHS, type ReportStatus } from "@/lib/checker-report";

export const metadata = { title: "รายงานค่างวดรายเดือน | Kuntran Admin" };
const num = (n: number) => n.toLocaleString("en-US");
/** วว/ดด/ปปปป (พ.ศ.) ตามรูปแบบหน้าเดิม เช่น 3/12/2574 */
const dmy = (d: Date | null) => { if (!d) return "-"; const t = new Date(d.getTime() + 7 * 3600_000); return `${t.getUTCDate()}/${t.getUTCMonth() + 1}/${t.getUTCFullYear() + 543}`; };
const LABEL: Record<ReportStatus, string> = { paid: "ชำระแล้ว", pending: "รอชำระ", overdue: "เกินกำหนด" };
const TONE: Record<ReportStatus, string> = { paid: "bg-brand-soft text-emerald-800", pending: "bg-canvas text-muted", overdue: "bg-red-100 text-red-700" };
const th = "border-b border-line px-3 py-3 text-xs font-medium text-ink/70";
const TD = "px-3 py-3";

const Row = ({ k, v, tone }: { k: string; v: string; tone?: string }) => <div className="flex justify-between py-1"><span>{k}</span><span className={cn("font-semibold tabular-nums", tone)}>{v}</span></div>;

async function Content({ params, searchParams }: { params: PageProps<"/checkers/[id]/report/[ym]">["params"]; searchParams: PageProps<"/checkers/[id]/report/[ym]">["searchParams"] }) {
  const { id: rawId, ym } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id)) notFound();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = one(sp.q).trim().slice(0, 80);
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  const [d, yrs] = await Promise.all([getCheckerMonth(id, ym, q, page), getCheckerMonths(id, null)]);
  if (!d || !yrs) notFound();

  const base = `/checkers/${id}/report`;
  const title = `${TH_MONTHS[d.mo]} ${d.y + 543}`;
  const href = (p: number) => `${base}/${d.value}?${new URLSearchParams({ ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`;
  const s = d.summary;
  const years = [...new Set([...yrs.years, d.y])].sort((a, b) => b - a);
  const dash = <span className="text-muted">-</span>;
  const pager = (
    <div className="flex items-center gap-2 text-sm text-muted">
      {d.page > 1 && <Link href={href(d.page - 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink"><ChevronLeft className="size-4" />ก่อนหน้า</Link>}
      {d.page < d.pages && <Link href={href(d.page + 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink">ถัดไป<ChevronRight className="size-4" /></Link>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="sm"><Link href={base}><ArrowLeft className="size-4" />ทุกเดือน</Link></Button>
        <p className="text-sm text-muted">รายงานค่างวด · {d.name}</p>
      </div>

      <ReportFilters base={base} y={d.y} mo={d.mo} q={q} years={years} />

      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50 px-5 py-4">
          <div>
            <h3 className="text-lg font-bold">{title}</h3>
            <p className="text-sm text-ink/80">{num(s.contracts)} สัญญา | เงินต้องเก็บ: {baht(s.due)} | เงินเก็บได้: {baht(s.collected)} | ยอดเหลือผ่อน: {baht(s.remaining)}</p>
          </div>
          <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-800">{num(d.total)} รายการ</span>
        </div>

        {d.rows.length === 0 ? <p className="py-14 text-center text-sm text-muted">{q ? "ไม่พบรายการที่ค้นหา" : "ไม่มีงวดที่ครบกำหนดในเดือนนี้"}</p> : (
          <>
            <ul className="space-y-2 p-3 md:hidden">
              {d.rows.map((r) => (
                <li key={r.key} className="rounded-2xl border border-line p-3">
                  <div className="flex items-center justify-between gap-2"><Link href={`/contracts/${r.contractId}/schedule`} className="font-semibold text-blue-700 hover:underline">{r.contractNumber}</Link><span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", TONE[r.status])}>{LABEL[r.status]}</span></div>
                  <p className="truncate text-sm">{r.customer}</p>
                  <dl className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-canvas p-2"><dt className="text-muted">ต้องเก็บ</dt><dd className="font-semibold text-orange-600">{baht(r.amount)}</dd></div>
                    <div className="rounded-xl bg-canvas p-2"><dt className="text-muted">เก็บได้</dt><dd className="font-semibold text-emerald-600">{baht(r.collected)}</dd></div>
                    <div className="rounded-xl bg-canvas p-2"><dt className="text-muted">คงเหลือ</dt><dd className="font-semibold text-red-600">{baht(r.balance)}</dd></div>
                  </dl>
                  <p className="mt-1 text-xs text-muted">นัดเก็บ {dmy(r.dueDate)} · งวด {r.seq}{r.paidAt ? ` · เก็บจริง ${dmy(r.paidAt)}` : ""}</p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1100px] text-left text-sm">
                <thead>
                  <tr>
                    <th className={th}>ลำดับ</th><th className={th}>เลขที่<br />สัญญา</th><th className={th}>ชื่อ-สกุล</th><th className={th}>วันนัดเก็บ</th><th className={th}>วันนัดเก็บ<br />จริง</th>
                    <th className={cn(th, "text-center font-bold text-blue-700")}>นับเพียว<br /><span className="font-normal">น้ำเงิน</span></th>
                    <th className={cn(th, "text-center font-bold text-red-600")}>นับเพียว<br /><span className="font-normal">แดง</span></th>
                    <th className={cn(th, "text-center font-bold")}>P<br /><span className="font-normal">ดำ</span></th>
                    <th className={cn(th, "text-center font-bold text-red-600")}>P<br /><span className="font-normal">แดง</span></th>
                    <th className={cn(th, "text-center font-bold text-blue-700")}>P<br /><span className="font-normal">น้ำเงิน</span></th>
                    <th className={th}>เงินต้อง<br />เก็บ</th><th className={th}>เงินเก็บ<br />ได้</th><th className={th}>สถานะ</th><th className={th}>เงินคง<br />เหลือ</th>
                  </tr>
                </thead>
                <tbody>
                  {d.rows.map((r, i) => (
                    <tr key={r.key} className="border-b border-line last:border-0">
                      <td className={TD}>{d.offset + i + 1}</td>
                      <td className={TD}><Link href={`/contracts/${r.contractId}/schedule`} className="font-medium text-blue-700 hover:underline">{r.contractNumber}</Link></td>
                      <td className={TD}>{r.customer}</td>
                      <td className={TD}>{dmy(r.dueDate)}</td>
                      <td className={TD}>{dmy(r.paidAt)}</td>
                      <td className={cn(TD, "text-center font-bold text-blue-700")}>{r.countBlue ? r.countBlue : dash}</td>
                      <td className={cn(TD, "text-center")}>{dash}</td>
                      <td className={cn(TD, "text-center font-bold")}>{r.pBlack ? "P" : dash}</td>
                      <td className={cn(TD, "text-center")}>{dash}</td>
                      <td className={cn(TD, "text-center font-bold text-blue-700")}>{r.pBlue ? r.pBlue : dash}</td>
                      <td className={cn(TD, "font-medium text-orange-600")}>{baht(r.amount)}</td>
                      <td className={cn(TD, "font-medium text-emerald-600")}>{baht(r.collected)}</td>
                      <td className={TD}><span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", TONE[r.status])}>{LABEL[r.status]}</span></td>
                      <td className={cn(TD, "font-medium text-red-600")}>{baht(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {d.pages > 1 && <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-muted"><span>หน้า {d.page}/{d.pages}</span>{pager}</div>}
          </>
        )}
      </Card>

      <Card className="p-0">
        <h3 className="border-b border-line px-5 py-4 text-lg font-bold">สรุปข้อมูล</h3>
        <div className="grid gap-6 p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="mb-2 font-bold">จำนวนการ์ด</p>
            <Row k="จำนวนการ์ดทั้งหมด:" v={`${num(s.contracts)} ใบ`} /><Row k="เก็บได้แล้ว:" v={`${num(s.contractsPaid)} ใบ`} tone="text-emerald-600" />
            <Row k="รอชำระ:" v={`${num(s.contractsPending)} ใบ`} /><Row k="เกินกำหนด:" v={`${num(s.contractsOverdue)} ใบ`} tone="text-red-600" /></div>
          <div><p className="mb-2 font-bold">จำนวนงวด</p>
            <Row k="งวดที่ครบกำหนด:" v={`${num(s.installments)} งวด`} /><Row k="เก็บได้:" v={`${num(s.installmentsPaid)} งวด`} tone="text-emerald-600" /></div>
          <div><p className="mb-2 font-bold">สรุปตามสี</p>
            <Row k="นับเพียว น้ำเงิน (เก็บได้):" v={`${num(s.countBlue)} ใบ`} tone="text-blue-700" /><Row k="P ดำ (ยังเก็บไม่ได้):" v={`${num(s.pBlack)} ใบ`} />
            <Row k="P น้ำเงิน (ถึงเดือนแล้ว):" v={`${num(s.pBlue)} ใบ`} tone="text-blue-700" /></div>
          <div><p className="mb-2 font-bold">จำนวนเงิน</p>
            <Row k="เงินต้องเก็บ:" v={baht(s.due)} tone="text-orange-600" /><Row k="เงินเก็บได้:" v={baht(s.collected)} tone="text-emerald-600" />
            <Row k="ยอดเงินคงเหลือ (ของสัญญาในเดือนนี้):" v={baht(s.remaining)} tone="text-red-600" /></div>
        </div>
      </Card>
      <p className="text-xs text-muted">คอลัมน์ นับเพียว แดง และ P แดง ยังไม่มีเงื่อนไข จึงแสดง “-” ไว้ก่อน</p>
    </div>
  );
}

export default function Page({ params, searchParams }: PageProps<"/checkers/[id]/report/[ym]">) {
  return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><Content params={params} searchParams={searchParams} /></Suspense>;
}
