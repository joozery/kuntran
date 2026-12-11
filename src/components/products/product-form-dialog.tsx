"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, inputClass } from "@/components/ui/field";
import { useModal } from "@/components/providers/modal-provider";
import { createProduct, updateProduct } from "@/app/(admin)/products/actions";
import type { ProductRow } from "@/lib/products";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; product: ProductRow | null };

export function ProductFormDialog({ open, onOpenChange, product }: Props) {
  const modal = useModal();
  const router = useRouter();
  const [saving, setSaving] = React.useState(false);
  const editing = product !== null;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "");
    const input = {
      name: s("name"), category: s("category"), price: s("price"), description: s("description"), status: s("status"),
      code: s("code"), shop: s("shop"), costPrice: s("costPrice"), receivedDate: s("receivedDate"), remarks: s("remarks"),
    };
    setSaving(true);
    const res = editing ? await updateProduct(product.id, input) : await createProduct(input);
    setSaving(false);
    if (!res.ok) return void (await modal.error({ title: "บันทึกไม่สำเร็จ", description: res.error }));
    onOpenChange(false);
    router.refresh();
    modal.success({ title: editing ? "บันทึกการแก้ไขแล้ว" : "เพิ่มสินค้าสำเร็จ", description: input.name });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle>{editing ? "แก้ไขสินค้า" : "เพิ่มสินค้า"}</DialogTitle>
        <DialogDescription>{editing ? "แก้ไขรายละเอียดสินค้า" : "เพิ่มสินค้าเข้าคลัง (ใส่รุ่น / S/N ต่อท้ายชื่อเพื่อให้ค้นหาง่าย)"}</DialogDescription>
        <form key={product?.id ?? "new"} onSubmit={onSubmit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="ชื่อสินค้า" required className="sm:col-span-2"><Input name="name" defaultValue={product?.name} maxLength={300} required /></Field>
          <Field label="หมวดหมู่"><Input name="category" defaultValue={product?.category ?? "เฟอร์นิเจอร์/เครื่องใช้ไฟฟ้า"} maxLength={100} /></Field>
          <Field label="ราคา (บาท)" required><Input name="price" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={product?.price ?? ""} required /></Field>
          <Field label="สถานะ">
            <select name="status" defaultValue={product?.status ?? "active"} className={inputClass}>
              <option value="active">เปิดขาย</option>
              <option value="inactive">ปิดขาย</option>
            </select>
          </Field>
          <div className="hidden sm:block" />
          <Field label="รหัสสินค้า"><Input name="code" defaultValue={product?.code ?? ""} maxLength={50} /></Field>
          <Field label="ร้านค้า (ที่รับมา)"><Input name="shop" defaultValue={product?.shop ?? ""} maxLength={100} /></Field>
          <Field label="ราคาต้นทุน (บาท)"><Input name="costPrice" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={product?.costPrice ?? ""} /></Field>
          <Field label="วันที่รับ"><Input name="receivedDate" type="date" defaultValue={product?.receivedDate ?? ""} /></Field>
          <Field label="หมายเหตุ" className="sm:col-span-2"><Input name="remarks" defaultValue={product?.remarks ?? ""} maxLength={500} /></Field>
          <Field label="รายละเอียด" className="sm:col-span-2">
            <textarea name="description" defaultValue={product?.description ?? ""} maxLength={1000} rows={3} className={`${inputClass} h-auto py-2`} />
          </Field>
          <div className="mt-2 flex justify-end gap-3 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>ยกเลิก</Button>
            <Button type="submit" disabled={saving}>{saving ? "กำลังบันทึก..." : editing ? "บันทึก" : "เพิ่มสินค้า"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
