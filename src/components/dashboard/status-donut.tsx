import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import type { DashboardData } from "@/lib/dashboard";

const R = 40;
const C = 2 * Math.PI * R;
const meta = {
  normal: { label: "กำลังผ่อน (ปกติ)", color: "#0d2b1c" },
  overdue: { label: "ค้างชำระ", color: "#84e05c" },
  completed: { label: "เสร็จสิ้น", color: "#b9ee9b" },
  closed: { label: "เสร็จสิ้นครบ", color: "#d6dbd3" },
} as const;

export function StatusDonut({ className, breakdown, total }: { className?: string; breakdown: DashboardData["statusBreakdown"]; total: number }) {
  const segments = breakdown.map((s, i) => {
    const frac = (n: number) => (total > 0 ? n / total : 0);
    const before = breakdown.slice(0, i).reduce((sum, x) => sum + x.count, 0);
    return { ...s, ...meta[s.key], pct: Math.round(frac(s.count) * 100), len: frac(s.count) * C, start: frac(before) * C };
  });

  return (
    <Card className={className}>
      <CardHeader title="สถานะสัญญา" action={<Chip>ทั้งหมด</Chip>} />
      <div className="relative mx-auto mt-4 size-44">
        <svg viewBox="0 0 100 100" className="dashboard-donut" role="img" aria-label="สัดส่วนสถานะสัญญา">
          {segments.filter((s) => s.len > 0).map((s) => (
            <circle key={s.key} cx="50" cy="50" r={R} fill="none" stroke={s.color} strokeWidth="12"
              strokeDasharray={`${Math.max(s.len - 1.5, 0.5)} ${C - Math.max(s.len - 1.5, 0.5)}`} strokeDashoffset={-s.start} />
          ))}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-xs text-muted">สัญญาทั้งหมด</p>
            <p className="text-2xl font-bold">{total.toLocaleString("en-US")}</p>
          </div>
        </div>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-2 text-sm">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center gap-2" title={`${s.count.toLocaleString("en-US")} สัญญา`}>
            <i className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="truncate text-muted">{s.label}</span>
            <span className="ml-auto font-semibold">{s.pct}%</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
