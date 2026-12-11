import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { baht } from "@/lib/format";
import type { DashboardData } from "@/lib/dashboard";

export function CashflowChart({ className, cashflow }: { className?: string; cashflow: DashboardData["cashflow"] }) {
  const { months, collected, overdue, yearCollected, year } = cashflow;
  const max = Math.max(1, ...collected, ...overdue); // สเกลเดียวกันทั้งสองแถบ
  return (
    <Card className={className}>
      <CardHeader title="กระแสการเก็บเงิน" action={<Chip>ปี {year + 543}</Chip>} />
      <div className="mt-2 flex items-end justify-between">
        <div>
          <p className="text-xs text-muted">ยอดเก็บได้รวมปีนี้</p>
          <p className="text-2xl font-bold">{baht(yearCollected)}</p>
        </div>
        <div className="flex gap-4 text-xs">
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-ink" />เก็บได้</span>
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-brand" />ค้างชำระ</span>
        </div>
      </div>
      <div className="mt-4 flex h-56 items-stretch gap-2 sm:gap-3">
        {months.map((m, i) => (
          <div key={m} className="flex flex-1 flex-col" title={`${m}: เก็บได้ ${baht(collected[i])} · ค้างชำระ ${baht(overdue[i])}`}>
            <div className="flex flex-1 items-end justify-center">
              <div className="dashboard-chart-bar w-full max-w-7 rounded-md bg-ink" style={{ height: `${(collected[i] / max) * 100}%` }} />
            </div>
            <div className="my-1 h-px bg-line" />
            <div className="flex flex-1 items-start justify-center">
              <div className="dashboard-chart-bar dashboard-chart-bar-overdue w-full max-w-7 rounded-md bg-brand" style={{ height: `${(overdue[i] / max) * 100}%` }} />
            </div>
            <span className="mt-2 text-center text-[11px] text-muted">{m}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">ค้างชำระ = งวดที่ครบกำหนดแล้วยังไม่ชำระ ของสัญญาที่กำลังผ่อน (นับตามเดือนที่ครบกำหนด)</p>
    </Card>
  );
}
