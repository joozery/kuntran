"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { Eye, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useModal } from "@/components/providers/modal-provider";
import { deleteProduct } from "@/app/(admin)/products/actions";
import type { ProductRow } from "@/lib/products";
import { ProductFormDialog } from "./product-form-dialog";

const itemCls = "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-canvas";

export function ProductRowActions({ product }: { product: ProductRow }) {
  const modal = useModal();
  const router = useRouter();
  const [edit, setEdit] = React.useState(false);

  async function onDelete() {
    const ok = await modal.confirm({
      title: "ลบสินค้า?",
      description: `ต้องการลบ “${product.name}” ใช่หรือไม่ (ลบได้เฉพาะสินค้าที่ยังไม่มีสัญญาผูกอยู่)`,
      confirmText: "ลบสินค้า",
      variant: "danger",
    });
    if (!ok) return;
    const res = await deleteProduct(product.id);
    if (!res.ok) return void (await modal.error({ title: "ลบไม่สำเร็จ", description: res.error }));
    router.refresh();
    modal.success("ลบสินค้าแล้ว");
  }

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="rounded-full p-2 text-muted outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand" aria-label={`จัดการสินค้า ${product.name}`}>
          <MoreHorizontal className="size-4" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={6} className="z-40 min-w-36 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-line">
            <DropdownMenu.Item asChild className={itemCls}><Link href={`/products/${product.id}`}><Eye className="size-4" />ดูรายละเอียด</Link></DropdownMenu.Item>
            <DropdownMenu.Item className={itemCls} onSelect={() => setEdit(true)}><Pencil className="size-4" />แก้ไข</DropdownMenu.Item>
            <DropdownMenu.Item className={`${itemCls} text-red-600`} onSelect={onDelete}><Trash2 className="size-4" />ลบ</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <ProductFormDialog open={edit} onOpenChange={setEdit} product={product} />
    </>
  );
}

/** ปุ่มเพิ่มสินค้า: เดสก์ท็อปเป็นปุ่มปกติ, มือถือเป็นปุ่มลอยมุมขวาล่าง */
export function AddProductButton() {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} className="hidden md:inline-flex"><Plus className="size-4" />เพิ่มสินค้า</Button>
      <button
        onClick={() => setOpen(true)}
        aria-label="เพิ่มสินค้า"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-30 grid size-14 place-items-center rounded-full bg-brand text-ink shadow-lg shadow-ink/20 transition-transform active:scale-95 md:hidden"
      >
        <Plus className="size-6" />
      </button>
      <ProductFormDialog open={open} onOpenChange={setOpen} product={null} />
    </>
  );
}
