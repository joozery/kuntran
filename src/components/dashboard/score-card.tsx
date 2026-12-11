import { MoreHorizontal } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import type { DashboardData } from "@/lib/dashboard";

const grade = (r: number) => (r >= 90 ? "ยอดเยี่ยม" : r >= 75 ? "ดี" : r >= 50 ? "พอใช้" : "ต้องปรับปรุง");

export function ScoreCard({ className, score }: { className?: string; score: DashboardData["score"] }) {
  const rate = score.rate;
  return (
    <Card className={className}>
      <CardHeader title="คะแนนการเก็บเงิน" action={<MoreHorizontal className="size-4 text-muted" />} />
      {rate === null ? (
        <p className="mt-3 text-sm text-muted">ยังไม่มีงวดที่ครบกำหนดใน 90 วันที่ผ่านมา</p>
      ) : (
        <>
          <div className="mt-3 flex items-end justify-between">
            <p className="text-2xl font-bold">{grade(rate)}</p>
            <p className="text-2xl font-bold">{rate}%</p>
          </div>
          <div className="mt-3 flex gap-2" role="progressbar" aria-valuenow={rate} aria-valuemin={0} aria-valuemax={100} aria-label="สัดส่วนงวดที่ชำระแล้ว">
            <div className="dashboard-score-bar h-8 rounded-md bg-ink" style={{ flexGrow: Math.max(rate, 1) }} />
            <div className="dashboard-score-bar h-8 rounded-md bg-brand" style={{ flexGrow: Math.max(100 - rate, 1) }} />
          </div>
          <p className="mt-2 text-xs text-muted">ชำระแล้ว {score.paid.toLocaleString("en-US")} จาก {score.due.toLocaleString("en-US")} งวดที่ครบกำหนดใน 90 วันที่ผ่านมา</p>
        </>
      )}
    </Card>
  );
}
