import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { baht } from "@/lib/format";
import { TH_MONTHS } from "@/lib/checker-report";
import { num } from "./format";

type Month = { mo: number; value: string; contracts: number; installments: number; due: number; paid: number; remaining: number };

/** การ์ดรายเดือนของปีที่เลือก — กดเข้าไปดูตารางของเดือนนั้น */
export function MonthCards({ checkerId, year, months }: { checkerId: number; year: number; months: Month[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {months.map((m) => (
        <Link key={m.value} href={`/checkers/${checkerId}/report/${m.value}`} className={cn("rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md", m.installments === 0 && "opacity-60")}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-semibold"><CalendarDays className="size-4 text-muted" />{TH_MONTHS[m.mo - 1]} {year + 543}</h3>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">{num(m.contracts)} สัญญา</span>
          </div>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-muted">เงินต้องเก็บ</dt><dd className="font-medium text-orange-600">{baht(m.due)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">เงินเก็บได้</dt><dd className="font-medium text-emerald-600">{baht(m.paid)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">ยอดเหลือผ่อน</dt><dd className="font-medium text-red-600">{baht(m.remaining)}</dd></div>
          </dl>
        </Link>
      ))}
    </div>
  );
}
