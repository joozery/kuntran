"use client";

import * as React from "react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useModal } from "@/components/providers/modal-provider";
import { deleteContract } from "@/app/(admin)/contracts/actions";

const itemCls = "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-canvas";

export function ContractRowActions({ id, contractNumber, customerName }: { id: number; contractNumber: string; customerName: string }) {
  const modal = useModal();
  const [pending, startTransition] = React.useTransition();

  async function onDelete() {
    const ok = await modal.confirm({
      title: `ลบสัญญา ${contractNumber}?`,
      description: `สัญญาของ “${customerName}” จะถูกซ่อนจากระบบ (ข้อมูลและประวัติชำระยังเก็บไว้ในฐานข้อมูล)`,
      confirmText: "ลบสัญญา",
      variant: "danger",
    });
    if (!ok) return;
    startTransition(async () => {
      try {
        await deleteContract(id);
        await modal.success({ title: "ลบสัญญาแล้ว", description: `สัญญา ${contractNumber} ถูกลบเรียบร้อย` });
      } catch {
        await modal.error({ title: "ลบไม่สำเร็จ", description: "ไม่พบสัญญา หรือเกิดข้อผิดพลาด ลองรีเฟรชหน้าแล้วทำใหม่" });
      }
    });
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        disabled={pending}
        className="rounded-full p-2 text-muted outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50"
        aria-label={`จัดการสัญญา ${contractNumber}`}
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-40 min-w-36 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-line">
          <DropdownMenu.Item asChild className={itemCls}><Link href={`/contracts/${id}`}><Eye className="size-4" />ดูรายละเอียด</Link></DropdownMenu.Item>
          <DropdownMenu.Item asChild className={itemCls}><Link href={`/contracts/${id}/edit`}><Pencil className="size-4" />แก้ไข</Link></DropdownMenu.Item>
          <DropdownMenu.Item className={`${itemCls} text-red-600`} onSelect={onDelete}><Trash2 className="size-4" />ลบ</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
