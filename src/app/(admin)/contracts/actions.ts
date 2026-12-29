"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { MANAGERS, requireUser } from "@/lib/auth";
import { bangkokDate, daysInMonth, nextIds, recomputeLedger } from "@/lib/ledger";
import type { CollectionStatus, ContractDoc, ContractStatus } from "@/lib/contracts";
import { resolveStaff } from "@/lib/staff-resolve";

// Server Action ถูกเรียกผ่าน POST ตรงๆ ได้ ไม่ได้ผ่านแค่ปุ่มใน UI — จึงตรวจสิทธิ์ในทุก action
//   ทุกบทบาท: สร้าง/แก้ไข/บันทึกชำระ    ผู้ดูแลระบบ+ผู้จัดการสาขา: ลบสัญญา

const STATUSES: ContractStatus[] = ["active", "completed", "closed"];
const text = (v: FormDataEntryValue | null, max = 200) => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s === "" ? null : s;
};
const money = (v: FormDataEntryValue | null) => {
  const n = Number(typeof v === "string" ? v.replace(/,/g, "") : NaN);
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? Math.round(n * 100) / 100 : null;
};

export async function updateContract(legacyId: number, formData: FormData) {
  await requireUser();
  const status = text(formData.get("status")) as ContractStatus | null;
  if (!status || !STATUSES.includes(status)) throw new Error("สถานะไม่ถูกต้อง");
  const installmentAmount = money(formData.get("installmentAmount"));
  const periods = Number(formData.get("periods"));
  if (installmentAmount === null || !Number.isInteger(periods) || periods < 1 || periods > 120) throw new Error("ยอดผ่อน/จำนวนงวดไม่ถูกต้อง");

  const db = await getDb();
  // ค่าว่าง = ไม่เปลี่ยน (ฟอร์มแสดงชื่อเดิมเป็น placeholder)
  const salesperson = await resolveStaff(db, "sales", formData.get("salesperson"));
  const inspector = await resolveStaff(db, "checker", formData.get("inspector"));
  const collector = await resolveStaff(db, "collector", formData.get("collector"));
  const cur = await db.collection("contracts").findOne({ legacyId, deletedAt: null }, { projection: { staff: 1 } });
  if (!cur) throw new Error("ไม่พบสัญญา");

  // เปลี่ยน/ผูกสินค้าจากสต็อก (ว่าง = ไม่เปลี่ยน) — ใช้แก้สัญญาเก่าที่ผูกสินค้าผิดได้
  const pid = text(formData.get("product_id"), 20);
  const productSet: Record<string, unknown> = {};
  if (pid) {
    const stock = await db.collection("products").findOne({ legacyId: Number(pid), deletedAt: null }, { projection: { _id: 1, legacyId: 1 } });
    if (!stock) throw new Error("ไม่พบสินค้านี้ในสต็อก");
    if (await db.collection("contracts").findOne({ productId: stock._id, status: "active", deletedAt: null, legacyId: { $ne: legacyId } }, { projection: { _id: 1 } })) {
      throw new Error("สินค้านี้มีสัญญาอื่นที่กำลังผ่อนอยู่แล้ว");
    }
    productSet.productId = stock._id;
    productSet["product.legacyProductId"] = stock.legacyId;
  }

  await db.collection("contracts").updateOne(
    { legacyId, deletedAt: null },
    {
      $set: {
        ...productSet,
        status,
        ...(collector ? { line: collector.name, "staff.collector": collector } : {}),
        notes: text(formData.get("notes"), 1000),
        "plan.installmentAmount": installmentAmount,
        "plan.periods": periods,
        ...(salesperson ? { "staff.salesperson": salesperson } : {}),
        ...(inspector ? { "staff.inspector": inspector } : {}),
        updatedAt: new Date(),
      },
    },
  );
  if (pid) {
    // ผูกสินค้าแล้ว — เอาป้าย "ผูกสินค้าไม่ได้" ออก
    await db.collection<ContractDoc>("contracts").updateOne({ legacyId }, { $pull: { dataIssues: "product_unlinked" } });
  }
  revalidatePath("/contracts");
  redirect(`/contracts/${legacyId}`);
}

const COLLECTION: CollectionStatus[] = ["normal", "urgent", "returned"];

/** จัดการสถานะจากหน้าตารางผ่อนชำระ: สถานะสัญญา / สถานะติดตาม / ส่วนลด */
export async function updateContractStatus(legacyId: number, formData: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireUser();
  const status = text(formData.get("status")) as ContractStatus | null;
  const collection = text(formData.get("collectionStatus")) as CollectionStatus | null;
  const hasDiscount = formData.get("discount") === "yes";
  if (!status || !STATUSES.includes(status)) return { ok: false, error: "สถานะสัญญาไม่ถูกต้อง" };
  if (!collection || !COLLECTION.includes(collection)) return { ok: false, error: "สถานะการติดตามไม่ถูกต้อง" };
  const amount = hasDiscount ? money(formData.get("discountAmount")) : null;
  if (hasDiscount && (amount === null || amount <= 0)) return { ok: false, error: "กรอกจำนวนเงินส่วนลดให้ถูกต้อง" };

  const db = await getDb();
  const r = await db.collection("contracts").updateOne(
    { legacyId, deletedAt: null },
    { $set: { status, collectionStatus: collection, discount: { enabled: hasDiscount, amount }, updatedAt: new Date() } },
  );
  if (!r.matchedCount) return { ok: false, error: "ไม่พบสัญญา" };
  revalidatePath("/contracts");
  revalidatePath(`/contracts/${legacyId}`);
  revalidatePath(`/contracts/${legacyId}/schedule`);
  return { ok: true };
}

/** ลบแบบ soft delete: ซ่อนจากระบบแต่ข้อมูล (และรายการชำระ) ยังอยู่ กู้คืนได้ */
export async function deleteContract(legacyId: number) {
  await requireUser(MANAGERS);
  const db = await getDb();
  const r = await db.collection("contracts").updateOne({ legacyId, deletedAt: null }, { $set: { deletedAt: new Date() } });
  if (!r.matchedCount) throw new Error("ไม่พบสัญญา");
  revalidatePath("/contracts");
}

/* ---------- สร้างสัญญาใหม่ / บันทึกการชำระ ---------- */

type PersonInput = { title: string | null; name: string; nickname: string | null; age: number | null; idCard: string | null; phones: string[]; address: { line: string | null; moo: string | null; road: string | null; subdistrict: string | null; district: string | null; province: string | null } };

function person(fd: FormData, prefix: "customer" | "guarantor"): PersonInput | null {
  const name = text(fd.get(`${prefix}_name`), 150);
  if (!name) return null;
  const idCard = text(fd.get(`${prefix}_id_card`), 13);
  if (idCard && !/^\d{13}$/.test(idCard)) throw new Error(`เลขบัตรประชาชน${prefix === "customer" ? "ลูกค้า" : "ผู้ค้ำ"}ต้องเป็นตัวเลข 13 หลัก`);
  const age = Number(fd.get(`${prefix}_age`));
  return {
    title: text(fd.get(`${prefix}_title`), 20), name, nickname: text(fd.get(`${prefix}_nickname`), 50),
    age: Number.isInteger(age) && age > 0 && age < 120 ? age : null, idCard,
    phones: [1, 2, 3].map((i) => text(fd.get(`${prefix}_phone${i}`), 30)).filter((v): v is string => !!v),
    address: {
      line: text(fd.get(`${prefix}_house_no`), 100), moo: text(fd.get(`${prefix}_moo`), 20), road: text(fd.get(`${prefix}_road`), 100),
      subdistrict: text(fd.get(`${prefix}_subdistrict`), 100), district: text(fd.get(`${prefix}_district`), 100), province: text(fd.get(`${prefix}_province`), 100),
    },
  };
}

/** หาลูกค้าเดิมจากเลขบัตร ถ้าไม่เจอจึงสร้างใหม่ */
async function upsertCustomer(db: Awaited<ReturnType<typeof getDb>>, p: PersonInput, branchId: unknown) {
  const customers = db.collection("customers");
  if (p.idCard) {
    const found = await customers.findOne({ idCard: p.idCard }, { projection: { _id: 1, legacyId: 1, fullName: 1, phones: 1, nickname: 1 } });
    if (found) return found;
  }
  const [legacyId] = await nextIds(db, "customers");
  const now = new Date();
  const doc = {
    _id: new ObjectId(), legacyId, code: null, title: p.title, name: p.name, surname: null, fullName: p.name,
    nickname: p.nickname, age: p.age, idCard: p.idCard, phones: p.phones, email: null, address: p.address, status: "active", branchId, checkerLegacyId: null, createdAt: now, updatedAt: now,
  };
  await customers.insertOne(doc);
  return doc;
}

export async function createContract(formData: FormData): Promise<{ ok: true; id: number; contractNumber: string } | { ok: false; error: string }> {
  try {
    await requireUser();
    const cust = person(formData, "customer");
    if (!cust) throw new Error("กรุณากรอกชื่อลูกค้า");
    const guar = person(formData, "guarantor");

    const price = money(formData.get("price"));
    const down = money(formData.get("down_payment")) ?? 0;
    const installmentAmount = money(formData.get("monthly_payment"));
    const periods = Number(formData.get("installments"));
    if (price === null || installmentAmount === null || installmentAmount <= 0) throw new Error("กรุณากรอกราคาขายและยอดผ่อน/เดือนให้ถูกต้อง");
    if (!Number.isInteger(periods) || periods < 1 || periods > 120) throw new Error("จำนวนงวดต้องอยู่ระหว่าง 1–120");

    // วันที่ทำสัญญา (เวลาไทย) และวันที่เก็บเงินทุกเดือน
    const ds = text(formData.get("date"), 10);
    const m = ds?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const now = new Date();
    const bkk = new Date(now.getTime() + 7 * 3600_000);
    const [cy, cm, cd] = m ? [Number(m[1]), Number(m[2]) - 1, Number(m[3])] : [bkk.getUTCFullYear(), bkk.getUTCMonth(), bkk.getUTCDate()];
    const collectDayRaw = Number(formData.get("collect_day"));
    const collectDay = Number.isInteger(collectDayRaw) && collectDayRaw >= 1 && collectDayRaw <= 31 ? collectDayRaw : cd;
    const contractDate = bangkokDate(cy, cm, cd);

    const db = await getDb();
    const contracts = db.collection("contracts");

    // สินค้าต้องมาจากสต็อก และยังไม่มีสัญญา "กำลังผ่อน" ผูกอยู่ (1 สินค้า = 1 ชิ้น)
    const productLegacyId = Number(formData.get("product_id"));
    if (!Number.isInteger(productLegacyId)) throw new Error("กรุณาเลือกสินค้าจากสต็อก");
    const stock = await db.collection("products").findOne({ legacyId: productLegacyId, deletedAt: null, status: { $ne: "inactive" } });
    if (!stock) throw new Error("ไม่พบสินค้านี้ในสต็อก หรือถูกปิดขายแล้ว");
    if (await contracts.findOne({ productId: stock._id, status: "active", deletedAt: null }, { projection: { _id: 1 } })) throw new Error("สินค้านี้มีสัญญาที่กำลังผ่อนอยู่แล้ว ขายซ้ำไม่ได้");

    let contractNumber = text(formData.get("contract_no"), 30)?.toUpperCase() ?? null;
    if (contractNumber) {
      if (await contracts.findOne({ contractNumber }, { projection: { _id: 1 } })) throw new Error(`เลขสัญญา ${contractNumber} มีอยู่แล้ว`);
    }

    const [legacyId] = await nextIds(db, "contracts");
    if (!contractNumber) {
      // ต่อจากเลข F สูงสุดที่มี
      const top = await contracts.find({ contractNumber: /^F\d+$/ }, { projection: { contractNumber: 1 } }).toArray();
      const max = top.reduce((a, d) => Math.max(a, Number(String(d.contractNumber).slice(1))), 0);
      contractNumber = `F${max + 1}`;
    }

    const branch = await db.collection("branches").findOne({}, { projection: { _id: 1 } });
    const customer = await upsertCustomer(db, cust, branch?._id ?? null);
    const guarantor = guar ? await upsertCustomer(db, guar, branch?._id ?? null) : null;

    const total = Math.round((down + installmentAmount * periods) * 100) / 100; // ยอดรวม = ดาวน์ + ผ่อน × งวด (ตามที่ระบบเดิมใช้)
    const sales = await resolveStaff(db, "sales", formData.get("sales_staff"));
    const checker = await resolveStaff(db, "checker", formData.get("checker"));
    const collector = await resolveStaff(db, "collector", formData.get("collector"));
    if (!sales) throw new Error("กรุณาเลือกพนักงานขาย");
    if (!checker) throw new Error("กรุณาเลือกผู้ตรวจสอบ");
    const _id = new ObjectId();
    const contract = {
      _id, legacyId, contractNumber, contractDate, status: "active", branchId: branch?._id ?? null, line: collector?.name ?? null,
      customerId: customer._id, customer: { fullName: customer.fullName ?? cust.name, phone: cust.phones[0] ?? null, nickname: cust.nickname },
      guarantorId: guarantor?._id ?? null, guarantor: guarantor ? { fullName: guarantor.fullName ?? guar!.name, phone: guar!.phones[0] ?? null, nickname: guar!.nickname } : null,
      productId: stock._id,
      product: { name: stock.name as string, category: (stock.category as string | null) ?? null, model: text(formData.get("model"), 100), serialNumber: text(formData.get("serial_no"), 100), description: null, legacyProductId: stock.legacyId as number, price },
      plan: { total, downPayment: down, installmentAmount, periods, remaining: Math.round((total - down) * 100) / 100, startDate: contractDate, endDate: null as Date | null, collectionDate: null as Date | null, dueDate: null, collectDay },
      staff: { salesperson: sales, inspector: checker, collector },
      notes: null, dataIssues: [] as string[], createdAt: now, updatedAt: now, deletedAt: null,
    };

    // ตารางงวด: งวดที่ 1 = เดือนถัดจากวันทำสัญญา ตามวันเก็บเงิน (ปรับเป็นวันสุดท้ายของเดือนถ้าเดือนนั้นไม่มีวันนั้น)
    const ids = await nextIds(db, "payments", periods);
    const schedule: Record<string, unknown>[] = Array.from({ length: periods }, (_, i) => {
      const t = cm + 1 + i, y = cy + Math.floor(t / 12), mo = ((t % 12) + 12) % 12;
      return {
        _id: new ObjectId(), legacyId: ids[i], contractId: _id, contractNumber, seq: i + 1, amount: installmentAmount, status: "pending",
        dueDate: bangkokDate(y, mo, Math.min(collectDay, daysInMonth(y, mo))), paidAt: null, notes: `งวดที่ ${i + 1}`, receiptNumber: null, checker: null, dataIssues: [] as string[], createdAt: now,
      };
    });
    contract.plan.collectionDate = schedule[0].dueDate as Date; // วันนัดเก็บครั้งแรก (งวดที่ 1)
    contract.plan.endDate = schedule[schedule.length - 1].dueDate as Date;
    // เงินดาวน์ = งวดที่ 0 (ชำระแล้วในวันทำสัญญา) — งวดผ่อนเริ่มนับที่งวด 1 ต่อจากนี้
    if (down > 0) {
      const [downId] = await nextIds(db, "payments");
      schedule.unshift({
        _id: new ObjectId(), legacyId: downId, contractId: _id, contractNumber, seq: 0, amount: down, status: "paid",
        dueDate: contractDate, paidAt: contractDate, notes: "เงินดาวน์ (งวดที่ 0)", receiptNumber: null, checker: null, dataIssues: [] as string[], createdAt: now,
      });
    }

    await contracts.insertOne(contract);
    try {
      await db.collection("payments").insertMany(schedule);
      await recomputeLedger(db, legacyId);
    } catch (e) {
      await db.collection("payments").deleteMany({ contractId: _id });
      await contracts.deleteOne({ _id });
      throw e;
    }
    revalidatePath("/contracts");
    return { ok: true, id: legacyId, contractNumber };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "สร้างสัญญาไม่สำเร็จ" };
  }
}

/** บันทึกรับชำระ 1 งวด: ตัดงวดที่ค้างเก่าสุดก่อน (เดือนที่ไม่จ่ายจะไม่ถูกข้ามหรือเลื่อนวัน) */
export async function recordPayment(contractLegacyId: number, formData?: FormData): Promise<{ ok: true; remaining: number } | { ok: false; error: string }> {
  try {
    await requireUser();
    const db = await getDb();
    const c = await db.collection("contracts").findOne({ legacyId: contractLegacyId, deletedAt: null }, { projection: { _id: 1 } });
    if (!c) throw new Error("ไม่พบสัญญา");
    const receipt = formData ? text(formData.get("receiptNumber"), 50) : null;
    // วันที่ชำระจริง (เวลาไทย) — ใช้นับเงินเก็บได้ตามเดือนในรายงาน; ว่าง = วันนี้
    let paidAt = new Date();
    const ds = formData ? text(formData.get("paidDate"), 10) : null;
    if (ds) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ds);
      const [y, mo, d] = m ? [Number(m[1]), Number(m[2]) - 1, Number(m[3])] : [0, 0, 0];
      if (!m || y < 2020 || y > 2100 || mo > 11 || d < 1 || d > daysInMonth(y, mo)) throw new Error("วันที่ชำระไม่ถูกต้อง");
      paidAt = bangkokDate(y, mo, d);
      if (paidAt.getTime() > Date.now()) throw new Error("วันที่ชำระเป็นวันในอนาคตไม่ได้");
    }
    const amount = formData && text(formData.get("amount")) !== null ? money(formData.get("amount")) : undefined;
    if (amount !== undefined && (amount === null || amount <= 0)) throw new Error("จำนวนเงินไม่ถูกต้อง");
    const collector = formData ? await resolveStaff(db, "collector", formData.get("collector")) : null;
    const slipRaw = formData ? text(formData.get("slipId"), 40) : null;
    if (slipRaw && (!ObjectId.isValid(slipRaw) || !(await db.collection("slips").findOne({ _id: new ObjectId(slipRaw) }, { projection: { _id: 1 } })))) throw new Error("ไม่พบไฟล์สลีปที่แนบ");
    const next = await db.collection("payments").findOneAndUpdate(
      { contractId: c._id, status: "pending" },
      { $set: { status: "paid", paidAt, ...(receipt ? { receiptNumber: receipt } : {}), ...(amount !== undefined ? { amount } : {}), ...(collector ? { collector } : {}), ...(slipRaw ? { slipId: slipRaw } : {}) } },
      { sort: { seq: 1 }, returnDocument: "after" },
    );
    if (!next) throw new Error("ไม่มีงวดที่ค้างชำระแล้ว");
    const { remaining } = await recomputeLedger(db, contractLegacyId);
    revalidatePath("/contracts");
    revalidatePath(`/contracts/${contractLegacyId}`);
    return { ok: true, remaining };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "บันทึกการชำระไม่สำเร็จ" };
  }
}
