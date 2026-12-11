"use client";

import { DropdownMenu } from "radix-ui";
import { MapPin, MoreHorizontal, Pencil, Phone, Trash2, UserRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { branchLabel, type Branch } from "@/data/branches";

type Props = { branch: Branch; onEdit: (b: Branch) => void; onDelete: (b: Branch) => void };

const itemCls =
  "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-canvas";

const baht = (n: number) => `฿${n.toLocaleString("en-US")}`;
const num = (n: number) => n.toLocaleString("en-US");
/** ไม่มีรหัสสาขา → ใช้ตัวอักษรแรกๆ ของชื่อแทน */
const badge = (b: Branch) => b.code || Array.from(b.name.replace(/^สาขา/, "").trim()).slice(0, 2).join("");

export function BranchCard({ branch: b, onEdit, onDelete }: Props) {
  const rate = b.dueCount > 0 ? Math.round((b.paidDueCount / b.dueCount) * 100) : 0;
  return (
    <Card className={`flex flex-col ${b.active ? "" : "opacity-70"}`}>
      <div className="flex items-start gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-sm font-bold text-ink">{badge(b)}</div>
        <div className="min-w-0 flex-1 leading-tight">
          <h3 className="truncate text-lg font-bold">{branchLabel(b.name)}</h3>
          <span
            className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              b.active ? "bg-brand-soft text-emerald-800" : "bg-canvas text-muted"
            }`}
          >
            <span className={`size-1.5 rounded-full ${b.active ? "bg-emerald-600" : "bg-muted"}`} />
            {b.active ? "เปิดทำการ" : "ปิดทำการ"}
          </span>
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger className="rounded-full p-2 text-muted outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand" aria-label="จัดการสาขา">
            <MoreHorizontal className="size-4" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-36 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-line">
              <DropdownMenu.Item className={itemCls} onSelect={() => onEdit(b)}><Pencil className="size-4" />แก้ไข</DropdownMenu.Item>
              <DropdownMenu.Item className={`${itemCls} text-red-600`} onSelect={() => onDelete(b)}><Trash2 className="size-4" />ลบ</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      <ul className="mt-4 space-y-2 text-sm text-muted">
        <li className="flex items-center gap-2"><UserRound className="size-4 shrink-0" /><span className="truncate">ผู้จัดการ: <span className="text-ink">{b.manager || "-"}</span></span></li>
        <li className="flex items-center gap-2"><Phone className="size-4 shrink-0" />{b.phone || "-"}</li>
        <li className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0" /><span className="line-clamp-2">{b.address || "-"}</span></li>
      </ul>

      <div className="mt-4 grid grid-cols-3 gap-3 rounded-2xl bg-canvas p-3 text-center">
        <div><p className="text-xl font-bold">{num(b.contracts)}</p><p className="text-xs text-muted">สัญญา</p></div>
        <div><p className="text-xl font-bold">{num(b.customers)}</p><p className="text-xs text-muted">ลูกค้า</p></div>
        <div><p className="text-xl font-bold">{num(b.products)}</p><p className="text-xs text-muted">สินค้า</p></div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-muted">เก็บเงินเดือนนี้</span>
          <span className="font-semibold">{baht(b.collected)}</span>
        </div>
        {b.dueCount > 0 ? (
          <>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuenow={rate} aria-valuemin={0} aria-valuemax={100} aria-label="สัดส่วนงวดที่ชำระแล้วจากที่ครบกำหนดเดือนนี้">
              <div className="h-full rounded-full bg-brand" style={{ width: `${rate}%` }} />
            </div>
            <p className="mt-1 text-right text-xs text-muted">ชำระแล้ว {num(b.paidDueCount)}/{num(b.dueCount)} งวดที่ครบกำหนดเดือนนี้ ({rate}%)</p>
          </>
        ) : (
          <p className="mt-2 text-right text-xs text-muted">ไม่มีงวดครบกำหนดเดือนนี้</p>
        )}
      </div>
    </Card>
  );
}
