"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useModal } from "@/components/providers/modal-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { ProductPicker } from "@/components/products/product-picker";
import { FormSection } from "./form-section";
import { PersonFields } from "./person-fields";
import { SearchField } from "./search-field";
import { createContract } from "@/app/(admin)/contracts/actions";
import type { StaffOptions } from "@/lib/staff";

export function ContractForm({ staff }: { staff: StaffOptions }) {
  const dateRef = React.useRef<HTMLInputElement>(null);
  const priceRef = React.useRef<HTMLInputElement>(null);
  const modal = useModal();
  const router = useRouter();

  // ตั้งค่าวันที่เริ่มต้นเป็นวันนี้ (ทำฝั่ง client หลัง mount เพื่อไม่ให้ SSR/hydration ไม่ตรงกัน)
  React.useEffect(() => {
    if (dateRef.current && !dateRef.current.value) {
      const d = new Date();
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      dateRef.current.value = d.toISOString().slice(0, 10);
    }
  }, []);

  const [saving, setSaving] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const ok = await modal.confirm({
      title: "ยืนยันการสร้างสัญญา?",
      description: "กรุณาตรวจสอบข้อมูลให้ถูกต้องก่อนบันทึก",
      confirmText: "สร้างสัญญา",
    });
    if (!ok) return;
    setSaving(true);
    const res = await createContract(fd);
    setSaving(false);
    if (!res.ok) {
      await modal.error({ title: "สร้างสัญญาไม่สำเร็จ", description: res.error });
      return;
    }
    await modal.success({ title: "สร้างสัญญาสำเร็จ", description: `สัญญาเลขที่ ${res.contractNumber} ถูกบันทึกพร้อมตารางงวดแล้ว` });
    router.push(`/contracts/${res.id}`);
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-6xl space-y-4">
      <FormSection title="ข้อมูลสัญญา">
        <SearchField label="ค้นหาลูกค้า" name="customer_search" required className="sm:col-span-2" />
        <SearchField label="ค้นหาผู้ค้ำ" name="guarantor_search" className="sm:col-span-2" />
        <Field label="เลขสัญญา (ไม่บังคับ)" className="sm:col-span-1 lg:col-span-2">
          <Input name="contract_no" placeholder="สร้างอัตโนมัติ" />
        </Field>
        <Field label="วันที่" className="lg:col-span-2">
          <Input ref={dateRef} name="date" type="date" />
        </Field>
      </FormSection>

      <FormSection title="รายละเอียดลูกค้า">
        <PersonFields prefix="customer" required />
      </FormSection>

      <FormSection title="รายละเอียดผู้ค้ำ">
        <PersonFields prefix="guarantor" />
      </FormSection>

      <FormSection title="รายละเอียดสินค้าและแผนการผ่อน">
        <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-2">
          <span className="text-sm font-medium">สินค้า (จากสต็อก)<span className="ml-0.5 text-red-500">*</span></span>
          <ProductPicker required onPick={(p) => { if (priceRef.current) priceRef.current.value = String(p.price); }} />
        </div>
        <Field label="ราคาขายจริง" required>
          <Input ref={priceRef} name="price" type="number" min={0} step="0.01" inputMode="decimal" required />
        </Field>
        <Field label="รุ่น"><Input name="model" /></Field>
        <Field label="S/N"><Input name="serial_no" /></Field>

        <Field label="ดาวน์">
          <Input name="down_payment" type="number" min={0} step="0.01" inputMode="decimal" />
        </Field>
        <Field label="ผ่อน/เดือน" required>
          <Input name="monthly_payment" type="number" min={0} step="0.01" inputMode="decimal" required />
        </Field>
        <Field label="จำนวนงวด" required>
          <Input name="installments" type="number" min={1} inputMode="numeric" required />
        </Field>
        <Field label="เก็บทุกวันที่">
          <Input name="collect_day" type="number" min={1} max={31} inputMode="numeric" placeholder="1 - 31" />
        </Field>
      </FormSection>

      <FormSection title="พนักงาน">
        <Field label="พนักงานขาย" required>
          <Select name="sales_staff" options={staff.sales} required />
        </Field>
        <Field label="ผู้ตรวจสอบ" required>
          <Select name="checker" options={staff.checkers} required />
        </Field>
        <Field label="สาย (พนักงานเก็บเงิน)">
          <Select name="collector" options={staff.collectors} />
        </Field>
      </FormSection>

      <div className="flex justify-end gap-3 pb-4">
        <Button asChild variant="outline" size="lg" className="min-w-36"><Link href="/contracts">ยกเลิก</Link></Button>
        <Button type="submit" size="lg" className="min-w-36" disabled={saving}>{saving ? "กำลังบันทึก..." : "สร้างสัญญา"}</Button>
      </div>
    </form>
  );
}
