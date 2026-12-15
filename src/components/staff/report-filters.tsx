"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Filter, Search } from "lucide-react";
import { Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";

const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

/** แถบค้นหา + เลือกเดือน/ปี (พ.ศ.) ของรายงานค่างวดรายเดือน — เปลี่ยนเดือน/ปีแล้วไปหน้านั้นทันที */
export function ReportFilters({ base, y, mo, q, years }: { base: string; y: number; mo: number; q: string; years: number[] }) {
  const router = useRouter();
  const [term, setTerm] = React.useState(q);
  const [, startTransition] = React.useTransition();
  const go = (ny: number, nm: number, nq: string) => startTransition(() => router.push(`${base}/${ny}-${String(nm + 1).padStart(2, "0")}${nq.trim() ? `?q=${encodeURIComponent(nq.trim())}` : ""}`));

  return (
    <form onSubmit={(e) => { e.preventDefault(); go(y, mo, term); }} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
      <div className="relative min-w-60 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="ค้นหาตามเลขสัญญา หรือชื่อลูกค้า..." className="pl-9" maxLength={80} />
      </div>
      <p className="flex items-center gap-1.5 text-sm text-muted"><Clock className="size-4" />เดือนที่เลือก: {MONTHS[mo]} {y + 543}</p>
      <Filter className="size-4 text-muted" />
      <Select name="month" aria-label="เดือน" variant="pill" className="w-36" value={String(mo)} onValueChange={(v) => go(y, Number(v), term)} options={MONTHS.map((m, i) => ({ value: String(i), label: m }))} />
      <Select name="year" aria-label="ปี" variant="pill" className="w-28" value={String(y)} onValueChange={(v) => go(Number(v), mo, term)} options={years.map((yy) => ({ value: String(yy), label: String(yy + 543) }))} />
      <Link href={base} className="text-sm font-medium text-red-600 hover:underline">ล้างการกรอง</Link>
    </form>
  );
}
