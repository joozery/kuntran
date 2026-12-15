"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { baht } from "@/lib/format";
import type { StaffRow } from "@/lib/staff";
import { cn } from "@/lib/utils";
import { CheckerActions } from "./staff-actions-cell";

type Props = { title: string; desc: string; rows: StaffRow[]; salesLabel: string; checkerActions?: boolean };
const n = (v: number) => v.toLocaleString("en-US");

export function StaffList({ title, desc, rows, salesLabel, checkerActions }: Props) {
  const [q, setQ] = React.useState("");
  const [tab, setTab] = React.useState<"all" | "working" | "idle">("all");
  const term = q.trim().toLowerCase();
  const shown = rows.filter((r) =>
    (tab === "all" || (tab === "working" ? r.active_contracts > 0 : r.active_contracts === 0)) &&
    (!term || r.name.toLowerCase().includes(term) || r.phone.includes(term)));
  const working = rows.filter((r) => r.active_contracts > 0).length;

  const summary = [
    { label: "ทั้งหมด", value: n(rows.length) },
    { label: "มีสัญญาที่ดูแลอยู่", value: n(working) },
    { label: "สัญญาที่กำลังผ่อน", value: n(rows.reduce((s, r) => s + r.active_contracts, 0)) },
    { label: "ค้างชำระ", value: n(rows.reduce((s, r) => s + r.overdue, 0)) },
  ];
  const tabs = [
    { key: "all", label: "ทั้งหมด", count: rows.length },
    { key: "working", label: "มีงานอยู่", count: working },
    { key: "idle", label: "ไม่มีงาน", count: rows.length - working },
  ] as const;

  return (
    <div className="space-y-4">
      <div className="hidden rounded-2xl bg-white p-5 shadow-sm md:block">
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="text-sm text-muted">{desc}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {summary.map((s) => (
          <Card key={s.label} className="p-4"><p className="text-xs text-muted">{s.label}</p><p className="mt-1 text-xl font-bold">{s.value}</p></Card>
        ))}
      </div>

      <div className="sticky top-0 z-10 -mx-1 space-y-3 bg-canvas px-1 py-1">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อหรือเบอร์โทร" className="pl-9" />
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1 shadow-sm md:inline-grid md:w-96">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} aria-pressed={tab === t.key}
              className={`rounded-lg px-2 py-1.5 text-center text-sm ${tab === t.key ? "bg-ink font-medium text-white" : "text-muted"}`}>
              {t.label} <span className="text-xs opacity-70">{n(t.count)}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <Card className="py-16 text-center text-sm text-muted">ไม่พบรายชื่อ</Card>
      ) : (
        <>
          {/* มือถือ: การ์ด */}
          <ul className="space-y-3 md:hidden">
            {shown.map((r) => (
              <li key={r.id} className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-semibold">{r.name}</p>
                  {!r.active && <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] text-muted">ไม่ใช้งาน</span>}
                </div>
                <p className="text-xs text-muted">{r.phone || "ไม่มีเบอร์โทร"}</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-canvas p-2"><dt className="text-[11px] text-muted">สัญญา</dt><dd className="font-semibold">{n(r.contracts)}</dd></div>
                  <div className="rounded-xl bg-canvas p-2"><dt className="text-[11px] text-muted">กำลังผ่อน</dt><dd className="font-semibold">{n(r.active_contracts)}</dd></div>
                  <div className={`rounded-xl p-2 ${r.overdue ? "bg-red-50" : "bg-canvas"}`}><dt className="text-[11px] text-muted">ค้างชำระ</dt><dd className={cn("font-semibold", r.overdue ? "text-red-600" : null)}>{n(r.overdue)}</dd></div>
                </dl>
                <p className="mt-2 flex justify-between text-xs text-muted"><span>{salesLabel} {baht(r.salesTotal)}</span><span>ยอดคงเหลือ {baht(r.outstanding)}</span></p>
                {checkerActions && <div className="mt-3 border-t border-line pt-3"><CheckerActions p={r} /></div>}
              </li>
            ))}
          </ul>

          {/* จอใหญ่: ตาราง */}
          <Card className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>{["ชื่อ", "เบอร์โทร", "สัญญาทั้งหมด", "กำลังผ่อน", "ค้างชำระ", salesLabel, "ยอดคงเหลือ", ...(checkerActions ? ["จัดการ"] : [])].map((h, i) => <th key={h} className={cn("py-2 font-medium", i >= 2 ? "text-right" : null)}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="py-3 font-medium">{r.name}{!r.active && <span className="ml-2 rounded-full bg-canvas px-2 py-0.5 text-[11px] font-normal text-muted">ไม่ใช้งาน</span>}</td>
                    <td className="py-3 text-muted">{r.phone || "-"}</td>
                    <td className="py-3 text-right">{n(r.contracts)}</td>
                    <td className="py-3 text-right">{n(r.active_contracts)}</td>
                    <td className={cn("py-3 text-right", r.overdue ? "font-medium text-red-600" : null)}>{n(r.overdue)}</td>
                    <td className="py-3 text-right">{baht(r.salesTotal)}</td>
                    <td className="py-3 text-right">{baht(r.outstanding)}</td>
                    {checkerActions && <td className="py-3 pl-4"><CheckerActions p={r} /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
