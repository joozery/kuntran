import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { baht } from "@/lib/format";

export function BalanceCard({ className, total, month, monthLabel }: { className?: string; total: number; month: number; monthLabel: string }) {
  return (
    <section className={cn("relative overflow-hidden rounded-2xl bg-brand p-5", className)}>
      <div className="absolute -right-10 -top-10 size-40 rounded-full bg-white/20" />
      <div className="absolute -bottom-16 right-10 size-44 rounded-full bg-white/15" />
      <div className="relative flex items-start justify-between">
        <p className="text-sm font-medium">ยอดเก็บเงินรวม</p>
        <Link href="/contracts/new" aria-label="สร้างสัญญา" className="grid size-8 place-items-center rounded-full bg-white"><Plus className="size-4" /></Link>
      </div>
      <p className="relative mt-2 text-4xl font-bold">{baht(total)}</p>
      <p className="relative mt-1 text-sm text-ink/70">เดือน{monthLabel} เก็บได้ {baht(month)}</p>
      <div className="relative mt-5 flex gap-3">
        <Link href="/contracts" className="flex-1 rounded-full bg-white py-2.5 text-center text-sm font-medium">ดูสัญญา</Link>
        <Link href="/branches" className="flex flex-1 items-center justify-center gap-1 rounded-full bg-ink py-2.5 text-sm font-medium text-white">
          สาขา <ArrowUpRight className="size-4" />
        </Link>
      </div>
    </section>
  );
}
