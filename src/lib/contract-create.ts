import { ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { preparePerson, readPerson } from "./contract-person";
import { money, text } from "./form";
import { bangkokDate, daysInMonth, nextIds, recomputeLedger } from "./ledger";
import { resolveStaff } from "./staff-resolve";

/** สร้างสัญญาใหม่พร้อมตารางงวด (ผู้เรียกต้องตรวจสิทธิ์ก่อน — ข้อมูลไม่ถูกต้องจะ throw) */
export async function insertContract(formData: FormData): Promise<{ id: number; contractNumber: string }> {
  const cust = readPerson(formData, "customer");
  if (!cust) throw new Error("กรุณากรอกชื่อลูกค้า");
  const guar = readPerson(formData, "guarantor");
  if (guar && ((guar.id !== null && guar.id === cust.id) || (guar.idCard && guar.idCard === cust.idCard))) throw new Error("ลูกค้าและผู้ค้ำเป็นคนเดียวกันไม่ได้");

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
  const { ref: customer, save: saveCustomer } = await preparePerson(db, cust, "customer", branch?._id ?? null);
  const g = guar ? await preparePerson(db, guar, "guarantor", branch?._id ?? null) : null;
  const guarantor = g?.ref ?? null;

  const total = Math.round((down + installmentAmount * periods) * 100) / 100; // ยอดรวม = ดาวน์ + ผ่อน × งวด (ตามที่ระบบเดิมใช้)
  const sales = await resolveStaff(db, "sales", formData.get("sales_staff"));
  const checker = await resolveStaff(db, "checker", formData.get("checker"));
  const collector = await resolveStaff(db, "collector", formData.get("collector"));
  if (!sales) throw new Error("กรุณาเลือกพนักงานขาย");
  if (!checker) throw new Error("กรุณาเลือกผู้ตรวจสอบ");
  const _id = new ObjectId();
  const contract = {
    _id, legacyId, contractNumber, contractDate, status: "active", branchId: branch?._id ?? null, line: collector?.name ?? null,
    customerId: customer._id, customer: { fullName: customer.fullName, phone: customer.phone, nickname: customer.nickname },
    guarantorId: guarantor?._id ?? null, guarantor: guarantor ? { fullName: guarantor.fullName, phone: guarantor.phone, nickname: guarantor.nickname } : null,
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

  await saveCustomer();
  await g?.save();
  await contracts.insertOne(contract);
  try {
    await db.collection("payments").insertMany(schedule);
    await recomputeLedger(db, legacyId);
  } catch (e) {
    await db.collection("payments").deleteMany({ contractId: _id });
    await contracts.deleteOne({ _id });
    throw e;
  }
  return { id: legacyId, contractNumber };
}
