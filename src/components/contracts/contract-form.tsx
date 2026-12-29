"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useModal } from "@/components/providers/modal-provider";
import { Button } from "@/components/ui/button";
import { Field, Input, inputClass } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { ProductPicker } from "@/components/products/product-picker";
import { FormSection } from "./form-section";
import { PersonFields } from "./person-fields";
import { PersonPicker } from "./person-picker";
import { createContract, updateContract } from "@/app/(admin)/contracts/actions";
import type { StaffOptions } from "@/lib/staff";
import type { CustomerOption } from "@/lib/customers";

/** ค่าเดิมของสัญญา (หน้าแก้ไข) */
export type ContractInitial = {
  id: number; contractNumber: string; date: string; status: string; notes: string;
  customer: CustomerOption | null; guarantor: CustomerOption | null;
  product: { id: number; name: string; price: number } | null; productName: string | null;
  price: number | null; model: string; serialNumber: string; down: number; installmentAmount: number; periods: number | null; collectDay: number | null;
  salesperson?: string; inspector?: string; collector?: string; line: string | null;
};

/** ฟอร์มสัญญา ใช้ร่วมกันทั้งสร้างใหม่และแก้ไข (มี initial = แก้ไข) */
export function ContractForm({ staff, initial, statusOptions = [] }: { staff: StaffOptions; initial?: ContractInitial; statusOptions?: { value: string; label: string }[] }) {
  const editing = !!initial;
  const [customer, setCustomer] = React.useState(initial?.customer ?? null);
  const [guarantor, setGuarantor] = React.useState(initial?.guarantor ?? null);
  const dateRef = React.useRef<HTMLInputElement>(null);
  const priceRef = React.useRef<HTMLInputElement>(null);
  const modal = useModal();
  const router = useRouter();

  // ตั้งค่าวันที่เริ่มต้นเป็นวันนี้ (ทำฝั่ง client หลัง mount เพื่อไม่ให้ SSR/hydration ไม่ตรงกัน)
  React.useEffect(() => {
    if (!editing && dateRef.current && !dateRef.current.value) {
      const d = new Date();
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      dateRef.current.value = d.toISOString().slice(0, 10);
    }
  }, [editing]);

  const [saving, setSaving] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (initial) return saveEdit(initial, fd);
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

  async function saveEdit(c: ContractInitial, fd: FormData) {
    const ok = await modal.confirm({
      title: `บันทึกการแก้ไขสัญญา ${c.contractNumber}?`,
      description: "ถ้าแก้ข้อมูลลูกค้าหรือผู้ค้ำ จะเปลี่ยนในทุกสัญญาของคนนั้น ถ้าแก้ยอดผ่อน จำนวนงวด หรือวันเก็บ จะปรับเฉพาะงวดที่ยังไม่จ่าย",
      confirmText: "บันทึก",
    });
    if (!ok) return;
    setSaving(true);
    const res = await updateContract(c.id, fd).catch(() => ({ ok: false as const, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง" }));
    setSaving(false);
    if (!res.ok) {
      await modal.error({ title: "บันทึกไม่สำเร็จ", description: res.error });
      return;
    }
    await modal.success({ title: "บันทึกการแก้ไขแล้ว" });
    router.push(`/contracts/${c.id}`);
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-6xl space-y-4">
      <FormSection title="ข้อมูลสัญญา">
        <PersonPicker label="ค้นหาลูกค้า" name="customer_id" selected={customer} onSelect={setCustomer} className="sm:col-span-2" />
        <PersonPicker label="ค้นหาผู้ค้ำ" name="guarantor_id" selected={guarantor} onSelect={setGuarantor} className="sm:col-span-2" />
        <Field label={editing ? "เลขสัญญา" : "เลขสัญญา (ไม่บังคับ)"} className="sm:col-span-1 lg:col-span-2">
          <Input name="contract_no" placeholder="สร้างอัตโนมัติ" required={editing} defaultValue={initial?.contractNumber} />
        </Field>
        <Field label="วันที่" className="lg:col-span-2">
          <Input ref={dateRef} name="date" type="date" defaultValue={initial?.date} />
        </Field>
      </FormSection>

      <FormSection title="รายละเอียดลูกค้า">
        <PersonFields key={customer?.id ?? "new"} prefix="customer" required phoneRequired={!editing} person={customer} />
      </FormSection>

      <FormSection title="รายละเอียดผู้ค้ำ">
        <PersonFields key={guarantor?.id ?? "new"} prefix="guarantor" person={guarantor} />
      </FormSection>

      <FormSection title="รายละเอียดสินค้าและแผนการผ่อน">
        <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-2">
          <span className="text-sm font-medium">สินค้า (จากสต็อก){!editing && <span className="ml-0.5 text-red-500">*</span>}</span>
          <ProductPicker required={!editing} initial={initial?.product} exceptContract={initial?.id} onPick={(p) => { if (priceRef.current && !(editing && priceRef.current.value)) priceRef.current.value = String(p.price); }} />
          {initial && (
            <p className="text-xs text-muted">
              {initial.product ? "เปลี่ยนได้ถ้าผูกผิดชิ้น" : "ยังไม่ได้ผูกกับสินค้าในสต็อก"}{initial.productName ? ` · ชื่อตามสัญญา: ${initial.productName}` : ""}
            </p>
          )}
        </div>
        <Field label="ราคาขายจริง" required={!editing}>
          <Input ref={priceRef} name="price" type="number" min={0} step="0.01" inputMode="decimal" required={!editing} defaultValue={initial?.price ?? undefined} />
        </Field>
        <Field label="รุ่น"><Input name="model" defaultValue={initial?.model} /></Field>
        <Field label="S/N"><Input name="serial_no" defaultValue={initial?.serialNumber} /></Field>

        <Field label="ดาวน์">
          <Input name="down_payment" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={initial?.down} />
        </Field>
        <Field label="ผ่อน/เดือน" required>
          <Input name="monthly_payment" type="number" min={0} step="0.01" inputMode="decimal" required defaultValue={initial?.installmentAmount} />
        </Field>
        <Field label="จำนวนงวด" required>
          <Input name="installments" type="number" min={1} max={120} inputMode="numeric" required defaultValue={initial?.periods ?? undefined} />
        </Field>
        <Field label="เก็บทุกวันที่">
          <Input name="collect_day" type="number" min={1} max={31} inputMode="numeric" placeholder="1 - 31" defaultValue={initial?.collectDay ?? undefined} />
        </Field>
      </FormSection>

      <FormSection title="พนักงาน">
        <Field label="พนักงานขาย" required={!editing}>
          <Select name="sales_staff" options={staff.sales} required={!editing} defaultValue={initial?.salesperson} />
        </Field>
        <Field label="ผู้ตรวจสอบ" required={!editing}>
          <Select name="checker" options={staff.checkers} required={!editing} defaultValue={initial?.inspector} />
        </Field>
        <Field label="สาย (พนักงานเก็บเงิน)">
          <Select name="collector" options={staff.collectors} defaultValue={initial?.collector} placeholder={initial?.line ? `ไม่เปลี่ยน (${initial.line})` : undefined} />
        </Field>
      </FormSection>

      {initial && (
        <FormSection title="สถานะและหมายเหตุ">
          <Field label="สถานะ" required>
            <Select name="status" required defaultValue={initial.status} options={statusOptions} />
          </Field>
          <Field label="หมายเหตุ" className="sm:col-span-2 lg:col-span-3">
            <textarea name="notes" defaultValue={initial.notes} maxLength={1000} rows={3} className={`${inputClass} h-auto py-2`} />
          </Field>
        </FormSection>
      )}

      <div className="flex justify-end gap-3 pb-4">
        <Button asChild variant="outline" size="lg" className="min-w-36"><Link href={initial ? `/contracts/${initial.id}` : "/contracts"}>ยกเลิก</Link></Button>
        <Button type="submit" size="lg" className="min-w-36" disabled={saving}>{saving ? "กำลังบันทึก..." : editing ? "บันทึก" : "สร้างสัญญา"}</Button>
      </div>
    </form>
  );
}
