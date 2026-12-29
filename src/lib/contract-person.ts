import { ObjectId, type Db } from "mongodb";
import { nextIds } from "./ledger";
import { text } from "./form";
import type { CustomerDoc } from "./customers";

export type PersonInput = {
  id: number | null; title: string | null; name: string; nickname: string | null; age: number | null; idCard: string | null; phones: string[];
  address: { line: string | null; moo: string | null; road: string | null; subdistrict: string | null; district: string | null; province: string | null };
};
export type PersonRef = { _id: ObjectId; legacyId: number; fullName: string; phone: string | null; nickname: string | null };

const LABEL = { customer: "ลูกค้า", guarantor: "ผู้ค้ำ" } as const;

/** อ่านข้อมูลบุคคลจากฟอร์มสัญญา — ไม่มีชื่อ = null */
export function readPerson(fd: FormData, prefix: "customer" | "guarantor"): PersonInput | null {
  const f = (k: string, max = 300) => text(fd.get(`${prefix}_${k}`), max);
  const name = f("name");
  if (!name) return null;
  const age = Number(f("age")), id = Number(f("id"));
  return {
    id: Number.isInteger(id) && id > 0 ? id : null,
    title: f("title", 20), name, nickname: f("nickname"), age: Number.isInteger(age) && age > 0 && age <= 120 ? age : null, idCard: f("id_card", 30),
    phones: [1, 2, 3].map((i) => f(`phone${i}`, 50)).filter((v): v is string => !!v),
    address: { line: f("house_no"), moo: f("moo"), road: f("road"), subdistrict: f("subdistrict"), district: f("district"), province: f("province") },
  };
}

/**
 * เตรียมบันทึกบุคคลจากฟอร์มสัญญา: ตรวจทุกอย่างก่อน แล้วคืน save() ให้ผู้เรียกสั่งเขียนเมื่อส่วนอื่นผ่านแล้ว
 * (ฐานข้อมูลเป็น standalone ใช้ transaction ไม่ได้ — จึงต้องไม่เขียนอะไรก่อนตรวจครบ)
 * - เลือกคนเดิมไว้ (มี id): แก้ข้อมูลที่ตัวลูกค้า และอัปเดตชื่อ/เบอร์ที่ติดอยู่ในทุกสัญญาของเขา
 * - ไม่ได้เลือก: หาจากเลขบัตร ถ้าไม่เจอจึงสร้างใหม่
 */
export async function preparePerson(db: Db, p: PersonInput, kind: "customer" | "guarantor", branchId: unknown): Promise<{ ref: PersonRef; save: () => Promise<void> }> {
  const nothing = async () => {};
  const customers = db.collection<CustomerDoc & { updatedAt: Date }>("customers");
  const ref = (d: Pick<CustomerDoc, "_id" | "legacyId" | "fullName" | "phones" | "nickname">): PersonRef => ({ _id: d._id, legacyId: d.legacyId, fullName: d.fullName, phone: d.phones?.[0] ?? null, nickname: d.nickname ?? null });
  const checkIdCard = () => { if (p.idCard && !/^\d{13}$/.test(p.idCard)) throw new Error(`เลขบัตรประชาชน${LABEL[kind]}ต้องเป็นตัวเลข 13 หลัก`); };
  const now = new Date();

  if (p.id === null) {
    checkIdCard();
    const found = p.idCard ? await customers.findOne({ idCard: p.idCard, deletedAt: null }) : null;
    if (found) return { ref: ref(found), save: nothing };
    const [legacyId] = await nextIds(db, "customers");
    const { id: _id, name, ...rest } = p;
    void _id;
    const doc = { _id: new ObjectId(), legacyId, code: null, ...rest, name, surname: null, fullName: name, email: null, status: "active", branchId, checkerLegacyId: null, createdAt: now, updatedAt: now, deletedAt: null };
    return { ref: ref(doc), save: async () => { await customers.insertOne(doc); } };
  }

  const cur = await customers.findOne({ legacyId: p.id });
  if (!cur) throw new Error(`ไม่พบข้อมูล${LABEL[kind]}ที่เลือก`);
  const set: Partial<CustomerDoc> = {};
  const same = (a: string | null | undefined, b: string | null) => (a ?? "").trim() === (b ?? "");
  if (!same(cur.fullName, p.name)) {
    const [first, ...surname] = p.name.split(/\s+/);
    Object.assign(set, { fullName: p.name, name: first, surname: surname.join(" ") || null });
  }
  if (!same(cur.title, p.title)) set.title = p.title;
  if (!same(cur.nickname, p.nickname)) set.nickname = p.nickname;
  if ((cur.age ?? null) !== p.age) set.age = p.age;
  if (!same(cur.idCard, p.idCard)) {
    checkIdCard(); // ตรวจเฉพาะตอนแก้ — เลขบัตรเดิมจากระบบเก่าบางคนไม่ครบ 13 หลัก
    if (p.idCard && (await customers.findOne({ idCard: p.idCard, deletedAt: null, _id: { $ne: cur._id } }, { projection: { _id: 1 } }))) throw new Error(`เลขบัตรประชาชน${LABEL[kind]}ซ้ำกับลูกค้าคนอื่นในระบบ`);
    set.idCard = p.idCard;
  }
  if ((cur.phones ?? []).map((x) => x.trim()).join("|") !== p.phones.join("|")) set.phones = p.phones;
  const keys = ["line", "moo", "road", "subdistrict", "district", "province"] as const;
  if (keys.some((k) => !same(cur.address?.[k], p.address[k]))) set.address = p.address;
  if (!Object.keys(set).length) return { ref: ref(cur), save: nothing };

  const next = ref({ ...cur, ...set });
  const save = async () => {
    await customers.updateOne({ _id: cur._id }, { $set: { ...set, updatedAt: now } });
    if (set.fullName === undefined && !set.phones && set.nickname === undefined) return;
    const snap = (k: string) => ({ $set: { [`${k}.fullName`]: next.fullName, [`${k}.phone`]: next.phone, [`${k}.nickname`]: next.nickname } });
    await db.collection("contracts").updateMany({ customerId: cur._id }, snap("customer"));
    await db.collection("contracts").updateMany({ guarantorId: cur._id, guarantor: { $type: "object" } }, snap("guarantor"));
  };
  return { ref: next, save };
}
