"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import type { Branch } from "@/data/branches";

export type BranchFormData = Pick<Branch, "code" | "name" | "manager" | "phone" | "address" | "active">;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = เพิ่มสาขาใหม่, มีค่า = แก้ไขสาขานั้น */
  branch: Branch | null;
  onSubmit: (data: BranchFormData) => void | Promise<void>;
};

export function BranchFormDialog({ open, onOpenChange, branch, onSubmit }: Props) {
  const editing = branch !== null;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    onSubmit({
      code: text("code").toUpperCase(),
      name: text("name"),
      manager: text("manager"),
      phone: text("phone"),
      address: text("address"),
      active: f.get("active") === "on",
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle>{editing ? "แก้ไขสาขา" : "เพิ่มสาขา"}</DialogTitle>
        <DialogDescription>{editing ? "แก้ไขข้อมูลสาขา" : "สร้างสาขาใหม่เข้าสู่ระบบ"}</DialogDescription>

        <form key={branch?.id ?? "new"} onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="รหัสสาขา">
            <Input name="code" defaultValue={branch?.code} maxLength={5} placeholder="เช่น BKK" pattern="[A-Za-z0-9]{2,5}" title="ตัวอักษรอังกฤษ/ตัวเลข 2–5 ตัว" />
          </Field>
          <Field label="ชื่อสาขา" required className="sm:col-span-2">
            <Input name="name" defaultValue={branch?.name} placeholder="เช่น สาขากรุงเทพ" required />
          </Field>
          <Field label="ผู้จัดการสาขา" className="sm:col-span-2">
            <Input name="manager" defaultValue={branch?.manager} />
          </Field>
          <Field label="โทรศัพท์">
            <Input name="phone" type="tel" inputMode="tel" defaultValue={branch?.phone} />
          </Field>
          <Field label="ที่อยู่" className="sm:col-span-3">
            <Input name="address" defaultValue={branch?.address} />
          </Field>
          <label className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3 sm:col-span-3">
            <span className="text-sm font-medium">เปิดทำการ</span>
            <Switch name="active" defaultChecked={branch?.active ?? true} />
          </label>

          <div className="mt-2 flex justify-end gap-3 sm:col-span-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>ยกเลิก</Button>
            <Button type="submit">{editing ? "บันทึก" : "เพิ่มสาขา"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
