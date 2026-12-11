import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { titles } from "@/data/contract-options";

type Props = {
  /** ใช้เป็นคำนำหน้า name ของทุกช่อง เช่น "customer" → customer_name */
  prefix: "customer" | "guarantor";
  /** true = บังคับกรอกชื่อ-สกุลและโทรศัพท์ 1 (ลูกค้า) */
  required?: boolean;
};

/** ช่องกรอกข้อมูลบุคคล ใช้ร่วมกันทั้งลูกค้าและผู้ค้ำ */
export function PersonFields({ prefix, required = false }: Props) {
  const n = (field: string) => `${prefix}_${field}`;
  return (
    <>
      <Field label="คำนำหน้าชื่อ">
        <Select name={n("title")} options={titles} />
      </Field>
      <Field label="ชื่อ-สกุล" required={required} className="lg:col-span-2">
        <Input name={n("name")} required={required} />
      </Field>
      <Field label="ชื่อเล่น"><Input name={n("nickname")} /></Field>

      <Field label="อายุ"><Input name={n("age")} type="number" min={0} max={120} inputMode="numeric" /></Field>
      <Field label="เลขบัตรประชาชน" className="lg:col-span-2">
        <Input name={n("id_card")} inputMode="numeric" maxLength={13} pattern="[0-9]{13}" title="ตัวเลข 13 หลัก" />
      </Field>
      <div className="hidden lg:block" />

      <Field label="บ้านเลขที่"><Input name={n("house_no")} /></Field>
      <Field label="หมู่ที่"><Input name={n("moo")} /></Field>
      <Field label="ถนน"><Input name={n("road")} /></Field>
      <Field label="ตำบล/แขวง"><Input name={n("subdistrict")} /></Field>

      <Field label="อำเภอ/เขต"><Input name={n("district")} /></Field>
      <Field label="จังหวัด"><Input name={n("province")} /></Field>
      <div className="hidden lg:col-span-2 lg:block" />

      <Field label="โทรศัพท์ 1" required={required}>
        <Input name={n("phone1")} type="tel" inputMode="tel" required={required} />
      </Field>
      <Field label="โทรศัพท์ 2"><Input name={n("phone2")} type="tel" inputMode="tel" /></Field>
      <Field label="โทรศัพท์ 3"><Input name={n("phone3")} type="tel" inputMode="tel" /></Field>
    </>
  );
}
