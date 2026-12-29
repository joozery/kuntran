import { ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { bkkDay, moveToDay, scheduleChanges, type ScheduleRow } from "./schedule-edit";
import { preparePerson, readPerson } from "./contract-person";
import { formDate, money, text } from "./form";
import { closedAtChange, nextIds, recomputeLedger } from "./ledger";
import { resolveStaff } from "./staff-resolve";
import { STATUSES, type ContractDoc, type ContractStatus } from "./contracts";

/**
 * แก้ไขสัญญาทุกช่องเหมือนตอนสร้าง
 * ฐานข้อมูลเป็น standalone (ไม่มี transaction): ตรวจและคำนวณให้ครบก่อน เก็บงานเขียนไว้ใน writes แล้วค่อยเขียนทีเดียว ถ้าเขียนพลาดจะคืนสัญญาและตารางงวดเดิม
 * แก้ยอดผ่อน/จำนวนงวด/วันเก็บ/ดาวน์ จะปรับเฉพาะงวดที่ยังไม่จ่าย แล้วคำนวณยอดคงเหลือใหม่
 * ผู้เรียกต้องตรวจสิทธิ์ก่อน — ข้อมูลไม่ถูกต้องจะ throw
 */
export async function saveContractEdit(legacyId: number, formData: FormData): Promise<void> {
  const status = text(formData.get("status")) as ContractStatus | null;
  if (!status || !STATUSES.includes(status)) throw new Error("สถานะไม่ถูกต้อง");
  const customerIn = readPerson(formData, "customer");
  if (!customerIn) throw new Error("กรุณากรอกชื่อลูกค้า");
  const guarantorIn = readPerson(formData, "guarantor");

  const db = await getDb();
  const contracts = db.collection<ContractDoc & { branchId?: unknown; updatedAt: Date }>("contracts");
  const payments = db.collection("payments");

  const writes: (() => Promise<unknown>)[] = [];
  const cur = await contracts.findOne({ legacyId, deletedAt: null });
  if (!cur) throw new Error("ไม่พบสัญญา");
  const now = new Date();
  const set: Record<string, unknown> = { status, notes: text(formData.get("notes"), 1000), updatedAt: now, ...closedAtChange(cur.status, status, now) };

  // เลขสัญญา (ว่าง = ใช้เลขเดิม) — ตารางงวดอ้างเลขสัญญาด้วย ต้องเปลี่ยนตาม
  const contractNumber = text(formData.get("contract_no"), 30)?.toUpperCase() ?? cur.contractNumber;
  if (contractNumber !== cur.contractNumber) {
    if (await contracts.findOne({ contractNumber }, { projection: { _id: 1 } })) throw new Error(`เลขสัญญา ${contractNumber} มีอยู่แล้ว`);
    set.contractNumber = contractNumber;
    writes.push(() => payments.updateMany({ contractId: cur._id }, { $set: { contractNumber } }));
  }

  // วันที่ทำสัญญา — ไม่เลื่อนตารางงวด ยกเว้นแถวเงินดาวน์ที่ลงวันเดียวกับวันทำสัญญา
  const contractDate = formDate(formData.get("date"), "วันที่ทำสัญญา");
  if (contractDate && contractDate.getTime() !== cur.contractDate?.getTime()) {
    set.contractDate = contractDate;
    if (cur.contractDate) {
      for (const k of ["dueDate", "paidAt"]) writes.push(() => payments.updateMany({ contractId: cur._id, seq: 0, [k]: cur.contractDate }, { $set: { [k]: contractDate } }));
      if (cur.plan?.startDate?.getTime() === cur.contractDate.getTime()) set["plan.startDate"] = contractDate;
    }
  }

  // ลูกค้า / ผู้ค้ำ
  const { ref: customer, save: saveCustomer } = await preparePerson(db, customerIn, "customer", cur.branchId ?? null);
  writes.push(saveCustomer);
  set.customerId = customer._id;
  set.customer = { ...cur.customer, fullName: customer.fullName, phone: customer.phone, nickname: customer.nickname };
  if (guarantorIn) {
    const wasSame = !!cur.guarantorId && String(cur.guarantorId) === String(cur.customerId);
    const sameId = guarantorIn.id !== null && guarantorIn.id === customer.legacyId;
    // ข้อมูลเดิมบางสัญญาผู้ค้ำเป็นคนเดียวกับลูกค้า: ใช้ข้อมูลจากช่องลูกค้าเป็นหลัก
    const { ref: g, save: saveGuarantor } = sameId ? { ref: customer, save: null } : await preparePerson(db, guarantorIn, "guarantor", cur.branchId ?? null);
    if (g._id.equals(customer._id) && !wasSame) throw new Error("ลูกค้าและผู้ค้ำเป็นคนเดียวกันไม่ได้");
    if (saveGuarantor) writes.push(saveGuarantor);
    set.guarantorId = g._id;
    set.guarantor = { ...cur.guarantor, fullName: g.fullName, phone: g.phone, nickname: g.nickname };
  } else {
    set.guarantorId = null;
    set.guarantor = null;
  }

  // สินค้า (ว่าง = ไม่เปลี่ยน) — ใช้แก้สัญญาเก่าที่ผูกสินค้าผิดได้
  const pid = text(formData.get("product_id"), 20);
  let linked = false;
  if (pid) {
    const stock = await db.collection("products").findOne({ legacyId: Number(pid), deletedAt: null }, { projection: { _id: 1, legacyId: 1 } });
    if (!stock) throw new Error("ไม่พบสินค้านี้ในสต็อก");
    if (String(stock._id) !== String(cur.productId)) {
      if (await contracts.findOne({ productId: stock._id, status: "active", deletedAt: null, legacyId: { $ne: legacyId } }, { projection: { _id: 1 } })) throw new Error("สินค้านี้มีสัญญาอื่นที่กำลังผ่อนอยู่แล้ว");
      set.productId = stock._id;
      set["product.legacyProductId"] = stock.legacyId;
    }
    linked = true;
  }
  set["product.model"] = text(formData.get("model"));
  set["product.serialNumber"] = text(formData.get("serial_no"));
  if (text(formData.get("price"))) {
    const price = money(formData.get("price"));
    if (price === null) throw new Error("ราคาขายไม่ถูกต้อง");
    set["product.price"] = price;
  }

  // พนักงาน (ว่าง = ไม่เปลี่ยน) — คนเดิมที่ถูกปิดใช้งานแล้วยังคงไว้ได้
  const pick = async (role: "sales" | "checker" | "collector", field: string, now_: { legacyId: number } | null | undefined) => {
    const raw = formData.get(field);
    return now_ && String(now_.legacyId) === raw ? null : resolveStaff(db, role, raw);
  };
  const salesperson = await pick("sales", "sales_staff", cur.staff?.salesperson);
  const inspector = await pick("checker", "checker", cur.staff?.inspector);
  const collector = await pick("collector", "collector", cur.staff?.collector);
  if (salesperson) set["staff.salesperson"] = salesperson;
  if (inspector) set["staff.inspector"] = inspector;
  if (collector) { set["staff.collector"] = collector; set.line = collector.name; }

  // แผนผ่อน — คำนวณใหม่เฉพาะเมื่อมีการแก้จริง (ไม่ไปขยับยอดของสัญญาเก่าที่แค่แก้เบอร์โทร)
  const collectionDate = cur.plan?.collectionDate ?? cur.plan?.dueDate ?? null;
  const before = { installmentAmount: cur.plan?.installmentAmount ?? 0, periods: cur.plan?.periods ?? 0, collectDay: cur.plan?.collectDay ?? bkkDay(collectionDate) };
  const oldDown = cur.plan?.downPayment ?? 0;
  const installmentAmount = money(formData.get("monthly_payment")), periods = Number(formData.get("installments"));
  const downRaw = text(formData.get("down_payment")), down = downRaw ? money(downRaw) : 0;
  const dayRaw = text(formData.get("collect_day")), collectDay = dayRaw ? Number(dayRaw) : before.collectDay;
  if (installmentAmount === null || down === null) throw new Error("ยอดผ่อน/เงินดาวน์ไม่ถูกต้อง");
  if (periods !== before.periods && (!Number.isInteger(periods) || periods < 1 || periods > 120)) throw new Error("จำนวนงวดต้องอยู่ระหว่าง 1–120");
  if (collectDay !== null && (!Number.isInteger(collectDay) || collectDay < 1 || collectDay > 31)) throw new Error("วันที่เก็บเงินต้องอยู่ระหว่าง 1–31");
  const after = { installmentAmount, periods, collectDay };
  const amountsChanged = installmentAmount !== before.installmentAmount || periods !== before.periods || down !== oldDown;
  const planChanged = amountsChanged || collectDay !== before.collectDay;

  if (planChanged) {
    if (amountsChanged && installmentAmount <= 0) throw new Error("ยอดผ่อน/เดือนต้องมากกว่า 0");
    const rows = await payments.find({ contractId: cur._id }, { projection: { seq: 1, amount: 1, status: 1, dueDate: 1 } }).toArray() as unknown as ScheduleRow<ObjectId>[];
    const ch = scheduleChanges(rows, before, after, contractDate ?? cur.contractDate);
    for (const u of ch.update) writes.push(() => payments.updateOne({ _id: u._id, status: "pending" }, { $set: u.set }));
    if (ch.remove.length) writes.push(() => payments.deleteMany({ _id: { $in: ch.remove }, status: "pending" }));
    const row = (id: number, x: { seq: number; amount: number; dueDate: Date | null; status: string; paidAt: Date | null; notes: string }) =>
      ({ _id: new ObjectId(), legacyId: id, contractId: cur._id, contractNumber, ...x, receiptNumber: null, checker: null, dataIssues: [] as string[], createdAt: now });
    if (ch.append.length) {
      const ids = await nextIds(db, "payments", ch.append.length);
      writes.push(() => payments.insertMany(ch.append.map((a, i) => row(ids[i], { ...a, status: "pending", paidAt: null, notes: `งวดที่ ${a.seq}` }))));
    }

    // เงินดาวน์ = งวดที่ 0 (สัญญาเก่าที่ไม่มีแถวงวด 0 ไม่เติมให้ เพราะดาวน์อาจถูกบันทึกเป็นงวดที่ 1)
    if (down !== oldDown) {
      const zero = rows.find((r) => r.seq === 0);
      if (zero && down > 0) writes.push(() => payments.updateOne({ _id: zero._id }, { $set: { amount: down } }));
      else if (zero) writes.push(() => payments.deleteOne({ _id: zero._id }));
      else if (oldDown === 0) {
        const [id] = await nextIds(db, "payments");
        const d = contractDate ?? cur.contractDate;
        writes.push(() => payments.insertOne(row(id, { seq: 0, amount: down, dueDate: d, status: "paid", paidAt: d, notes: "เงินดาวน์ (งวดที่ 0)" })));
      }
    }

    if (amountsChanged) {
      set["plan.installmentAmount"] = installmentAmount;
      set["plan.periods"] = periods;
      set["plan.downPayment"] = down;
      set["plan.total"] = Math.round((down + installmentAmount * periods) * 100) / 100;
    }
    if (collectDay !== null && collectDay !== before.collectDay) {
      set["plan.collectDay"] = collectDay;
      if (collectionDate) set["plan.collectionDate"] = moveToDay(collectionDate, collectDay);
    }
    // วันครบสัญญา = งวดสุดท้ายของตารางหลังปรับ
    if (periods !== before.periods || collectDay !== before.collectDay) {
      const gone = new Set(ch.remove.map(String)), moved = new Map(ch.update.map((x) => [String(x._id), x.set.dueDate]));
      const dues = [...rows.filter((r) => r.seq !== 0 && !gone.has(String(r._id))).map((r) => moved.get(String(r._id)) ?? r.dueDate), ...ch.append.map((x) => x.dueDate)];
      const end = Math.max(0, ...dues.map((d) => d?.getTime() ?? 0));
      if (end) set["plan.endDate"] = new Date(end);
    }
  }

  // ตรวจครบแล้ว → เขียน
  const oldPayments = await payments.find({ contractId: cur._id }).toArray();
  try {
    for (const w of writes) await w();
    await contracts.updateOne({ _id: cur._id }, { $set: set, ...(linked ? { $pull: { dataIssues: "product_unlinked" } } : {}) });
    if (planChanged) await recomputeLedger(db, legacyId);
  } catch (e) {
    await payments.deleteMany({ contractId: cur._id, _id: { $nin: oldPayments.map((x) => x._id) } });
    for (const { _id, ...doc } of oldPayments) await payments.replaceOne({ _id }, doc, { upsert: true });
    const { _id, ...doc } = cur;
    await contracts.replaceOne({ _id }, doc);
    throw e;
  }
}
