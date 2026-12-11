import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { bahtCompact } from "@/lib/format";
import { branchLabel } from "@/data/branches";
import type { DashboardData } from "@/lib/dashboard";

export function BranchRanking({ className, branches }: { className?: string; branches: DashboardData["branches"] }) {
  const max = Math.max(1, ...branches.map((b) => b.value));
  return (
    <Card className={className}>
      <CardHeader title="สาขายอดขายสูงสุด" action={<Link href="/branches" aria-label="ดูสาขาทั้งหมด"><MoreHorizontal className="size-4 text-muted" /></Link>} />
      <p className="text-xs text-muted">ยอดขายรวมของสัญญาที่ทำในปีนี้</p>
      {branches.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">ยังไม่มีสัญญาในปีนี้</p>
      ) : (
        <ul className="mt-4 space-y-5">
          {branches.map((b) => (
            <li key={b.name}>
              <div className="mb-2 flex justify-between gap-3 text-sm">
                <span className="truncate">{branchLabel(b.name)}</span><span className="shrink-0 font-semibold">{bahtCompact(b.value)}</span>
              </div>
              <div className="h-2.5 rounded-full bg-canvas">
                <div className="dashboard-ranking-bar h-full rounded-full bg-brand" style={{ width: `${(b.value / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
