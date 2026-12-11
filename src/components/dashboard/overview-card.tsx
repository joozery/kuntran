import { Banknote, CalendarClock, FileText } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { baht, bahtCompact, deltaText } from "@/lib/format";
import type { DashboardData } from "@/lib/dashboard";

const tone = (d: number | null, goodWhenUp = true) =>
  d === null || d === 0 ? "bg-canvas text-muted" : (d > 0) === goodWhenUp ? "bg-brand-soft text-emerald-700" : "bg-red-50 text-red-600";

export function OverviewCard({ className, d }: { className?: string; d: DashboardData }) {
  const overduePct = d.activeContracts > 0 ? Math.round((d.overdueContracts / d.activeContracts) * 100) : 0;
  const stats = [
    { label: "สัญญาใหม่", value: d.newContracts.toLocaleString("en-US"), note: `${deltaText(d.newContractsDelta)} จากเดือนก่อน`, cls: tone(d.newContractsDelta), icon: FileText },
    { label: "เก็บค่างวดได้", value: bahtCompact(d.monthCollected), title: baht(d.monthCollected), note: `${deltaText(d.collectedDelta)} จากเดือนก่อน`, cls: tone(d.collectedDelta), icon: Banknote },
    { label: "ค้างชำระ", value: d.overdueContracts.toLocaleString("en-US"), note: `${overduePct}% ของที่กำลังผ่อน`, cls: tone(overduePct > 0 ? 1 : 0, false), icon: CalendarClock },
  ];
  return (
    <Card className={className}>
      <CardHeader title={`ภาพรวมเดือน${d.monthLabel}`} />
      <div className="mt-4 grid grid-cols-3 gap-3">
        {stats.map(({ label, value, title, note, cls, icon: Icon }) => (
          <div key={label} className="rounded-xl border border-line p-3">
            <div className="flex items-center gap-2 text-xs text-muted">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-ink"><Icon className="size-3.5" /></span>
              <span className="truncate">{label}</span>
            </div>
            <p className="mt-2 text-lg font-bold" title={title}>{value}</p>
            <p className="mt-0.5 text-[11px] leading-tight"><span className={`rounded px-1 py-0.5 font-medium ${cls}`}>{note}</span></p>
          </div>
        ))}
      </div>
    </Card>
  );
}
