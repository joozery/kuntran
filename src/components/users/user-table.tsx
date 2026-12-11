"use client";

import { DropdownMenu } from "radix-ui";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { User } from "@/data/users";
import { RoleBadge } from "./role-badge";

type Props = {
  users: User[];
  /** id ของผู้ใช้ที่ล็อกอินอยู่ — ปิดสวิตช์/ลบตัวเองไม่ได้ */
  meId: string;
  onToggleActive: (id: string, active: boolean) => void;
  onEdit: (user: User) => void;
  onDelete: (user: User) => void;
};

const itemCls =
  "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-canvas";

const columns = ["ผู้ใช้งาน", "บทบาท", "โทรศัพท์", "เข้าสู่ระบบล่าสุด", "สถานะ", ""];

function RowActions({ user, self, onEdit, onDelete }: { user: User; self: boolean; onEdit: Props["onEdit"]; onDelete: Props["onDelete"] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="rounded-full p-2 text-muted outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand" aria-label="จัดการ">
        <MoreHorizontal className="size-4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-36 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-line">
          <DropdownMenu.Item className={itemCls} onSelect={() => onEdit(user)}><Pencil className="size-4" />แก้ไข</DropdownMenu.Item>
          <DropdownMenu.Item disabled={self} className={`${itemCls} text-red-600 data-[disabled]:opacity-40`} onSelect={() => onDelete(user)}><Trash2 className="size-4" />ลบ</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function UserTable({ users, meId, onToggleActive, onEdit, onDelete }: Props) {
  return (
    <>
      {/* มือถือ: แสดงเป็นการ์ดรายคน */}
      <ul className="space-y-3 md:hidden">
        {users.map((u) => (
          <li key={u.id} className="rounded-2xl border border-line p-4">
            <div className="flex items-start gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold">{u.name.charAt(0)}</div>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate font-medium">{u.name}</p>
                <p className="truncate text-xs text-muted">@{u.username}</p>
                <div className="mt-2"><RoleBadge role={u.role} /></div>
              </div>
              <RowActions user={u} self={u.id === meId} onEdit={onEdit} onDelete={onDelete} />
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
              <span>{u.lastLogin}</span>
              <div className="flex items-center gap-2">
                <span className={u.active ? "text-emerald-700" : ""}>{u.active ? "ใช้งาน" : "ปิดใช้งาน"}</span>
                <Switch checked={u.active} disabled={u.id === meId} onCheckedChange={(v) => onToggleActive(u.id, v)} aria-label={`เปิด/ปิดบัญชี ${u.name}`} />
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* จอใหญ่: ตาราง */}
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="text-xs text-muted">
          <tr>{columns.map((h, i) => <th key={i} className="px-2 py-3 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className="border-t border-line">
              <td className="px-2 py-3">
                <div className="flex items-center gap-3">
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold">{u.name.charAt(0)}</div>
                  <div className="leading-tight">
                    <p className="font-medium">{u.name}</p>
                    <p className="text-xs text-muted">@{u.username}{u.email && ` · ${u.email}`}</p>
                  </div>
                </div>
              </td>
              <td className="px-2 py-3"><RoleBadge role={u.role} /></td>
              <td className="px-2 py-3 text-muted">{u.phone || "-"}</td>
              <td className="px-2 py-3 text-muted">{u.lastLogin}</td>
              <td className="px-2 py-3">
                <div className="flex items-center gap-2">
                  <Switch checked={u.active} disabled={u.id === meId} onCheckedChange={(v) => onToggleActive(u.id, v)} aria-label={`เปิด/ปิดบัญชี ${u.name}`} />
                  <span className={u.active ? "text-emerald-700" : "text-muted"}>{u.active ? "ใช้งาน" : "ปิดใช้งาน"}</span>
                </div>
              </td>
              <td className="px-2 py-3 text-right">
                <RowActions user={u} self={u.id === meId} onEdit={onEdit} onDelete={onDelete} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
      {users.length === 0 && <p className="py-16 text-center text-muted">ไม่พบผู้ใช้งานที่ตรงกับการค้นหา</p>}
    </>
  );
}
