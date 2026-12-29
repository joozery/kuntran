import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { baht } from "@/lib/format";
import { branchLabel } from "@/data/branches";
import type { DashboardData } from "@/lib/dashboard";

type Status = DashboardData["recent"][number]["status"];
const label: Record<Status, string> = { active: "กำลังผ่อน", overdue: "ค้างชำระ", completed: "เสร็จสิ้น", closed: "เสร็จสิ้นครบ" };
const style: Record<Status, string> = {
  active: "bg-brand-soft text-emerald-700",
  overdue: "bg-red-50 text-red-600",
  completed: "bg-sky-50 text-sky-700",
  closed: "bg-canvas text-muted",
};
const columns = ["เลขที่สัญญา", "ลูกค้า", "สาขา", "ค่างวด/เดือน", "สถานะ"];

export function RecentContracts({ className, recent }: { className?: string; recent: DashboardData["recent"] }) {
  return (
    <Card className={className}>
      <CardHeader title="รายการสัญญาล่าสุด" action={<Link href="/contracts"><Chip>ดูทั้งหมด</Chip></Link>} />
      {recent.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">ยังไม่มีสัญญา</p>
      ) : (
        <>
          {/* มือถือ: การ์ดต่อสัญญา */}
          <ul className="mt-3 divide-y divide-line md:hidden">
            {recent.map((r) => (
              <li key={r.id}>
                <Link href={`/contracts/${r.id}`} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{r.contractNumber}</p>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${style[r.status]}`}>{label[r.status]}</span>
                    </div>
                    <p className="mt-1 truncate text-sm">{r.customer}</p>
                    <p className="truncate text-xs text-muted">{r.product} · {branchLabel(r.branch)}</p>
                  </div>
                  <p className="shrink-0 font-semibold">{baht(r.installment)}</p>
                </Link>
              </li>
            ))}
          </ul>

          {/* จอใหญ่: ตาราง */}
          <div className="mt-3 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>{columns.map((h) => <th key={h} className="py-2 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="py-3"><Link href={`/contracts/${r.id}`} className="font-medium hover:underline">{r.contractNumber}</Link><p className="max-w-56 truncate text-xs text-muted">{r.product}</p></td>
                    <td className="py-3">{r.customer}</td>
                    <td className="py-3 text-muted">{branchLabel(r.branch)}</td>
                    <td className="py-3 font-medium">{baht(r.installment)}</td>
                    <td className="py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${style[r.status]}`}>{label[r.status]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
