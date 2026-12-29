import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { titles } from "@/data/contract-options";
import type { CustomerOption } from "@/lib/customers";

type Props = {
  /** ใช้เป็นคำนำหน้า name ของทุกช่อง เช่น "customer" → customer_name */
  prefix: "customer" | "guarantor";
  /** บังคับกรอกชื่อ-สกุล (ลูกค้า) */
  required?: boolean;
  /** บังคับกรอกโทรศัพท์ 1 */
  phoneRequired?: boolean;
  /** ค่าเริ่มต้นจากคนที่เลือก — ผู้เรียกต้องเปลี่ยน key เมื่อเปลี่ยนคน */
  person?: CustomerOption | null;
};

/** ช่องกรอกข้อมูลบุคคล ใช้ร่วมกันทั้งลูกค้าและผู้ค้ำ */
export function PersonFields({ prefix, required = false, phoneRequired = false, person }: Props) {
  const n = (field: string) => `${prefix}_${field}`;
  const v = (s: string | number | null | undefined) => s ?? "";
  const titleOptions = person?.title && !(titles as readonly string[]).includes(person.title) ? [person.title, ...titles] : titles;
  // เลขบัตรเดิมจากระบบเก่าบางคนไม่ครบ 13 หลัก — ไม่ให้เบราว์เซอร์ขวางการบันทึกเรื่องอื่น (ฝั่งเซิร์ฟเวอร์ตรวจเมื่อมีการแก้)
  const oddIdCard = !!person?.idCard && !/^\d{13}$/.test(person.idCard);
  return (
    <>
      <Field label="คำนำหน้าชื่อ">
        <Select name={n("title")} options={titleOptions} defaultValue={person?.title ?? undefined} />
      </Field>
      <Field label="ชื่อ-สกุล" required={required} className="lg:col-span-2">
        <Input name={n("name")} required={required} defaultValue={v(person?.name)} />
      </Field>
      <Field label="ชื่อเล่น"><Input name={n("nickname")} defaultValue={v(person?.nickname)} /></Field>

      <Field label="อายุ"><Input name={n("age")} type="number" min={0} max={120} inputMode="numeric" defaultValue={v(person?.age)} /></Field>
      <Field label="เลขบัตรประชาชน" className="lg:col-span-2">
        <Input name={n("id_card")} inputMode="numeric" maxLength={oddIdCard ? undefined : 13} pattern={oddIdCard ? undefined : "[0-9]{13}"} title="ตัวเลข 13 หลัก" defaultValue={v(person?.idCard)} />
      </Field>
      <div className="hidden lg:block" />

      <Field label="บ้านเลขที่"><Input name={n("house_no")} defaultValue={v(person?.line)} /></Field>
      <Field label="หมู่ที่"><Input name={n("moo")} defaultValue={v(person?.moo)} /></Field>
      <Field label="ถนน"><Input name={n("road")} defaultValue={v(person?.road)} /></Field>
      <Field label="ตำบล/แขวง"><Input name={n("subdistrict")} defaultValue={v(person?.subdistrict)} /></Field>

      <Field label="อำเภอ/เขต"><Input name={n("district")} defaultValue={v(person?.district)} /></Field>
      <Field label="จังหวัด"><Input name={n("province")} defaultValue={v(person?.province)} /></Field>
      <div className="hidden lg:col-span-2 lg:block" />

      <Field label="โทรศัพท์ 1" required={phoneRequired}>
        <Input name={n("phone1")} type="tel" inputMode="tel" required={phoneRequired} defaultValue={v(person?.phones[0])} />
      </Field>
      <Field label="โทรศัพท์ 2"><Input name={n("phone2")} type="tel" inputMode="tel" defaultValue={v(person?.phones[1])} /></Field>
      <Field label="โทรศัพท์ 3"><Input name={n("phone3")} type="tel" inputMode="tel" defaultValue={v(person?.phones[2])} /></Field>
    </>
  );
}
