// ซิงก์ "เฉพาะที่เพิ่มใหม่" จากระบบเดิมเข้า MongoDB — ไม่เขียนทับของที่มีอยู่
//
//   node --env-file=.env.local scripts/sync-legacy.mjs           # ดูตัวอย่าง (ไม่เขียน)
//   node --env-file=.env.local scripts/sync-legacy.mjs --write   # เขียนจริง
//
// ทำ 4 อย่าง
//  1) ลูกค้าใหม่ → ถ้าเลขบัตรตรงกับคนที่มีอยู่ หรือ ชื่อเดียวกัน+เบอร์/ที่อยู่ตรงกัน (กติกาเดียวกับ merge-customers) จะผูกกับคนเดิม ไม่สร้างซ้ำ
//  2) สัญญาใหม่ (ที่ legacyId ยังไม่มี) + ตารางงวดของสัญญานั้น + ledger
//  3) สถานะสัญญาที่ระบบเดิมปิดแล้ว (closed/completed) แต่ที่นี่ยัง active → อัปเดตสถานะ
//  4) ไม่แตะสัญญา/ลูกค้า/งวดที่มีอยู่แล้ว (กันทับสิ่งที่แก้หรือสร้างในระบบนี้)
import { MongoClient, ObjectId } from "mongodb";

const WRITE = process.argv.includes("--write");
const API = process.env.LEGACY_API;

const clean = (v) => { if (v === null || v === undefined) return null; const s = String(v).trim(); return s === "" || s === "-" || s === "--" ? null : s; };
const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
const date = (v) => {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  if (d.getUTCFullYear() > 2400) d.setUTCFullYear(d.getUTCFullYear() - 543);
  return d;
};
const sane = (d) => d && d.getUTCFullYear() >= 2015 && d.getUTCFullYear() <= 2035;
const norm = (s) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const digits = (s) => (s ?? "").replace(/\D/g, "");
const round2 = (n) => Math.round(n * 100) / 100;
const get = async (path) => { const r = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`${path} -> ${r.status}`); const j = await r.json(); return j.data ?? j; };
const addrKey = (a) => (a?.line && a?.subdistrict ? [a.line, a.moo, a.subdistrict, a.district].map(norm).join("|") : null);

console.log(`mode: ${WRITE ? "WRITE" : "DRY-RUN"}`);
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);
const cuCol = db.collection("customers"), ctCol = db.collection("contracts"), payCol = db.collection("payments");

const [customersSrc, contractsSrc] = await Promise.all([get("/customers"), get("/installments")]);
console.log(`legacy: customers=${customersSrc.length} contracts=${contractsSrc.length}`);

// ---------- ข้อมูลที่มีอยู่ ----------
const branches = new Map((await db.collection("branches").find({}, { projection: { legacyId: 1 } }).toArray()).map((b) => [b.legacyId, b._id]));
const prods = await db.collection("products").find({ deletedAt: null }, { projection: { legacyId: 1, name: 1, nameKey: 1 } }).toArray();
const prodByLegacy = new Map(prods.map((p) => [p.legacyId, p]));
const prodByKey = new Map(); for (const p of prods) if (!prodByKey.has(p.nameKey)) prodByKey.set(p.nameKey, p._id);

const allCust = await cuCol.find({}).toArray();
const liveCust = allCust.filter((c) => !c.deletedAt);
const custIdByLegacy = new Map(); // legacyId (รวมรายการที่ถูกรวมไปแล้ว) → _id ของคนที่ใช้งานอยู่
for (const c of allCust) custIdByLegacy.set(c.legacyId, c.mergedInto ?? c._id);
const custById = new Map(liveCust.map((c) => [String(c._id), c]));
const byIdCard = new Map(liveCust.filter((c) => c.idCard).map((c) => [c.idCard, c]));
const byName = new Map(); for (const c of liveCust) { const k = norm(c.fullName); if (k) (byName.get(k) ?? byName.set(k, []).get(k)).push(c); }
const haveContract = new Set((await ctCol.distinct("legacyId")).map(Number));
const haveNumbers = new Set(await ctCol.distinct("contractNumber"));
const now = new Date();

// ---------- 1) ลูกค้าใหม่ ----------
const newCust = customersSrc.filter((c) => !custIdByLegacy.has(c.id)).sort((a, b) => a.id - b.id);
const toInsertCust = [], linked = [];
const sameEvidence = (a, b) =>
  (a.phones ?? []).some((p) => digits(p).length > 4 && (b.phones ?? []).some((q) => digits(q) === digits(p))) ||
  (addrKey(a.address) && addrKey(a.address) === addrKey(b.address));
for (const c of newCust) {
  const idCard = clean(c.id_card);
  const fullName = clean(c.full_name) ?? [clean(c.name), clean(c.surname)].filter(Boolean).join(" ");
  const doc = {
    _id: new ObjectId(), legacyId: c.id, code: clean(c.code), title: clean(c.title), name: clean(c.name), surname: clean(c.surname),
    fullName, nickname: clean(c.nickname), age: num(c.age), idCard,
    phones: [c.phone1, c.phone2, c.phone3, c.phone].map(clean).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i),
    email: clean(c.email),
    address: { line: clean(c.address), moo: clean(c.moo), road: clean(c.road), subdistrict: clean(c.subdistrict), district: clean(c.district), province: clean(c.province) },
    status: clean(c.status) ?? "active", branchId: branches.get(c.branch_id) ?? null, checkerLegacyId: c.checker_id ?? null,
    createdAt: date(c.created_at) ?? now, updatedAt: date(c.updated_at) ?? now, deletedAt: null,
  };
  let match = idCard ? byIdCard.get(idCard) : null, why = "เลขบัตรตรงกัน";
  if (!match) {
    const cands = (byName.get(norm(fullName)) ?? []).filter((x) =>
      sameEvidence(doc, x) && !(doc.idCard && x.idCard && doc.idCard !== x.idCard) && !(Number.isFinite(doc.age) && Number.isFinite(x.age) && Math.abs(doc.age - x.age) > 12));
    if (cands.length >= 1) { match = cands[0]; why = "ชื่อ+เบอร์/ที่อยู่ตรงกัน"; }
  }
  if (match) {
    custIdByLegacy.set(c.id, match._id); linked.push({ legacy: c.id, name: fullName, to: match.legacyId, why });
    // เติมข้อมูลที่ขาดให้คนเดิม (เฉพาะช่องว่าง)
    match._fill = match._fill ?? {};
    if (!match.idCard && idCard) { match._fill.idCard = idCard; match.idCard = idCard; byIdCard.set(idCard, match); }
    const ph = [...new Set([...(match.phones ?? []), ...doc.phones])];
    if (ph.length !== (match.phones ?? []).length) { match._fill.phones = ph; match.phones = ph; }
    continue;
  }
  toInsertCust.push(doc); custIdByLegacy.set(c.id, doc._id);
  custById.set(String(doc._id), doc);
  if (idCard) byIdCard.set(idCard, doc);
  const k = norm(fullName); (byName.get(k) ?? byName.set(k, []).get(k)).push(doc);
}
console.log(`\n[1] ลูกค้าใหม่ ${newCust.length}: สร้างใหม่ ${toInsertCust.length} · ผูกกับคนเดิม ${linked.length}`);
for (const l of linked) console.log(`    ${l.name} (#${l.legacy}) → คนเดิม #${l.to} [${l.why}]`);
for (const d of toInsertCust) console.log(`    + ${d.fullName} (#${d.legacyId})`);

// ---------- 2) สัญญาใหม่ ----------
const newContracts = contractsSrc.filter((r) => !haveContract.has(r.id)).sort((a, b) => a.id - b.id);
const contractDocs = [];
const skip = [];
for (const r of newContracts) {
  if (haveNumbers.has(clean(r.contractNumber))) { skip.push(`${r.contractNumber}: เลขที่สัญญาซ้ำกับของที่มีอยู่`); continue; }
  const cid = custIdByLegacy.get(r.customerId);
  if (!cid) { skip.push(`${r.contractNumber}: ไม่พบผู้ซื้อ (#${r.customerId})`); continue; }
  const cust = custById.get(String(cid)) ?? liveCust.find((x) => String(x._id) === String(cid));
  const gid = r.guarantorId ? custIdByLegacy.get(r.guarantorId) : null;
  const guar = gid ? custById.get(String(gid)) : null;
  const issues = [];
  if (r.guarantorId && !gid) issues.push("guarantor_missing");

  const soldName = clean(r.productName), key = norm(soldName);
  let productId = null;
  const byId = prodByLegacy.get(r.productId);
  if (byId && norm(byId.name) === key) productId = byId._id; else if (key && prodByKey.has(key)) productId = prodByKey.get(key);
  if (!productId) issues.push("product_unlinked");

  const contractDate = date(r.contractDate);
  if (!sane(contractDate)) issues.push("contract_date_invalid");
  const total = num(r.totalAmount), down = num(r.downPayment) ?? 0, inst = num(r.installmentAmount), period = num(r.installmentPeriod ?? r.months), remaining = num(r.remainingAmount);
  if (total !== null && inst !== null && period && Math.abs(total - (down + inst * period)) > 1) issues.push("total_mismatch");
  if (remaining !== null && total !== null && remaining > total) issues.push("remaining_gt_total");
  if (r.status === "closed" && remaining > 0) issues.push("closed_with_balance");
  if (r.status === "active" && remaining === 0) issues.push("active_zero_balance");

  contractDocs.push({
    _id: new ObjectId(), legacyId: r.id, contractNumber: clean(r.contractNumber), contractDate,
    status: r.status, branchId: branches.get(r.branchId) ?? null, line: clean(r.line),
    customerId: cid,
    customer: { fullName: cust?.fullName ?? clean(r.customerFullName), phone: cust?.phones?.[0] ?? clean(r.customerPhone1), nickname: cust?.nickname ?? clean(r.customerNickname) },
    guarantorId: gid ?? null,
    guarantor: guar ? { fullName: guar.fullName, phone: guar.phones?.[0] ?? null, nickname: guar.nickname ?? null } : null,
    productId,
    product: { name: soldName, category: clean(r.productCategory), model: clean(r.productModel), serialNumber: clean(r.productSerialNumber), description: clean(r.productDescription), legacyProductId: r.productId },
    plan: { total, downPayment: down, installmentAmount: inst, periods: period, remaining, startDate: date(r.startDate), endDate: date(r.endDate), collectionDate: date(r.collectionDate), dueDate: date(r.dueDate) },
    staff: {
      salesperson: r.salespersonId ? { legacyId: r.salespersonId, name: clean(r.salespersonFullName) } : null,
      inspector: r.inspectorId ? { legacyId: r.inspectorId, name: clean(r.inspectorFullName) } : null,
      collector: r.collectorId ? { legacyId: r.collectorId, name: clean(r.collectorFullName) } : null,
    },
    notes: clean(r.notes), dataIssues: issues, createdAt: date(r.createdAt) ?? now, updatedAt: date(r.updatedAt) ?? now, deletedAt: null,
  });
}
console.log(`\n[2] สัญญาใหม่ ${newContracts.length}: เพิ่ม ${contractDocs.length} · ข้าม ${skip.length}`);
for (const d of contractDocs) console.log(`    + ${d.contractNumber} ${d.customer.fullName} | ผู้ค้ำ ${d.guarantor?.fullName ?? "-"} | ${d.plan.total} ผ่อน ${d.plan.periods} งวด | ${d.dataIssues.join(",") || "ไม่มีปัญหา"}`);
for (const s of skip) console.log("    ! ข้าม", s);

// ตารางงวดของสัญญาใหม่
const payments = [], ledgers = [];
for (const c of contractDocs) {
  const list = await get(`/installments/${c.legacyId}/payments`);
  const startIdx = payments.length;
  let paidTotal = 0, paidCount = 0, pendingCount = 0, lastPaidAt = null, nextDueAt = null, scheduledTotal = 0;
  [...list].sort((a, b) => (new Date(a.dueDate ?? 0) - new Date(b.dueDate ?? 0)) || a.id - b.id).forEach((p, idx) => {
    const issues = [];
    const amount = num(p.amount) ?? 0, status = p.status === "paid" ? "paid" : "pending", dueDate = date(p.dueDate);
    let paidAt = status === "paid" ? date(p.paymentDate) : null;
    if (status === "paid" && !sane(paidAt)) { issues.push("paid_date_invalid"); paidAt = null; }
    if (status === "paid" && amount <= 0) issues.push("paid_amount_zero");
    if (!sane(dueDate)) issues.push("due_date_invalid");
    const m = (p.notes ?? "").match(/งวดที่\s*(\d+)/);
    const seq = m ? Number(m[1]) : (p.notes ?? "").includes("งวดแรก") ? 1 : idx + 1;
    scheduledTotal += amount;
    if (status === "paid") { paidCount++; paidTotal += amount; if (paidAt && (!lastPaidAt || paidAt > lastPaidAt)) lastPaidAt = paidAt; }
    else { pendingCount++; if (sane(dueDate) && (!nextDueAt || dueDate < nextDueAt)) nextDueAt = dueDate; }
    payments.push({
      _id: new ObjectId(), legacyId: p.id, contractId: c._id, contractNumber: c.contractNumber, seq, amount, status, dueDate, paidAt,
      notes: clean(p.notes), receiptNumber: clean(p.receiptNumber), checker: p.checkerId ? { legacyId: p.checkerId, name: clean(p.checkerFullName) } : null,
      dataIssues: issues, createdAt: date(p.createdAt) ?? now,
    });
  });
  // ระบบเดิมนับเงินดาวน์เป็นงวดที่ 1 → ถ้างวดแรกเป็นดาวน์ล้วน (จ่ายแล้ว ยอดเท่าดาวน์ และมีแถวเกินจำนวนงวด 1 แถว) ให้เป็นงวด 0 (เหมือน scripts/fix-down-payment.mjs)
  const mine = payments.slice(startIdx);
  const down = c.plan.downPayment ?? 0;
  if (down > 0 && mine.length === (c.plan.periods ?? -1) + 1 && mine[0].seq === 1 && mine[0].status === "paid" && mine[0].amount === down && mine.every((p, i) => p.seq === i + 1)) {
    mine.forEach((p) => { p.seq -= 1; });
    mine[0].notes = "เงินดาวน์ (งวดที่ 0)";
  }
  // กลุ่ม 2 (เหมือน scripts/fix-down-payment-2.mjs): แถวงวด 1 ที่จ่ายในวันทำสัญญาเป็นตัวแทนของดาวน์ — เฉพาะสัญญากำลังผ่อน
  {
    const sumRows = mine.reduce((x, p) => x + p.amount, 0);
    const dayN = (d) => Math.round(d.getTime() / 864e5);
    const p1 = mine[0];
    if (c.status === "active" && down > 0 && !mine.some((p) => p.seq === 0) && mine.length === c.plan.periods && Math.abs(sumRows - ((c.plan.total ?? 0) - down)) < 1 && p1?.status === "paid" && p1.dueDate && c.contractDate
        && (Math.abs(dayN(p1.dueDate) - dayN(c.contractDate)) <= 3 || (p1.paidAt && Math.abs(dayN(p1.paidAt) - dayN(c.contractDate)) <= 3)) && mine.every((p, i) => p.seq === i + 1)) {
      const lastDue = mine[mine.length - 1].dueDate;
      const t = new Date(lastDue.getTime() + 7 * 3600_000), mm = t.getUTCMonth() + 1, yy = t.getUTCFullYear() + Math.floor(mm / 12), mo = mm % 12;
      const dueDate = new Date(Date.UTC(yy, mo, Math.min(t.getUTCDate(), new Date(Date.UTC(yy, mo + 1, 0)).getUTCDate()), -7));
      mine.forEach((p) => { p.seq -= 1; });
      mine[0].amount = down; mine[0].notes = "เงินดาวน์ (งวดที่ 0)";
      const extra = { _id: new ObjectId(), legacyId: null, contractId: c._id, contractNumber: c.contractNumber, seq: mine.length, amount: c.plan.installmentAmount ?? 0, status: "pending", dueDate, paidAt: null, notes: `งวดที่ ${mine.length}`, receiptNumber: null, checker: null, dataIssues: [], createdAt: now };
      payments.push(extra); mine.push(extra); extra.needsId = true;
      nextDueAt = nextDueAt && nextDueAt < dueDate ? nextDueAt : dueDate;
    }
  }
  const inst = mine.filter((p) => p.seq !== 0);
  paidTotal = inst.filter((p) => p.status === "paid").reduce((x, p) => x + p.amount, 0);
  c.ledger = { paidTotal: round2(paidTotal), paidCount: inst.filter((p) => p.status === "paid").length, pendingCount: inst.filter((p) => p.status !== "paid").length, installmentCount: inst.length, scheduledTotal: round2(inst.reduce((x, p) => x + p.amount, 0)), lastPaidAt, nextDueAt, balanceCalc: round2((c.plan.total ?? 0) - (c.plan.downPayment ?? 0) - paidTotal) };
}
const dupPay = (await payCol.distinct("legacyId", { legacyId: { $in: payments.map((p) => p.legacyId).filter((x) => x !== null) } })).length;
console.log(`    ตารางงวดที่จะเพิ่ม ${payments.length} งวด (ซ้ำกับที่มีอยู่ ${dupPay})`);

// ---------- 3) สถานะที่ระบบเดิมเปลี่ยน ----------
const mine = new Map((await ctCol.find({}, { projection: { legacyId: 1, status: 1, contractNumber: 1, "ledger.pendingCount": 1 } }).toArray()).map((x) => [x.legacyId, x]));
const statusChanges = contractsSrc.filter((r) => { const m = mine.get(r.id); return m && m.status === "active" && (r.status === "closed" || r.status === "completed"); });
console.log(`\n[3] สัญญาที่ระบบเดิมปิดแล้ว แต่ที่นี่ยัง active: ${statusChanges.length}`);
for (const r of statusChanges) console.log(`    ${r.contractNumber}: active → ${r.status} (งวดค้างที่นี่ ${mine.get(r.id).ledger?.pendingCount ?? "?"})`);

if (!WRITE) { console.log("\nDRY-RUN เสร็จ — ไม่ได้เขียนอะไร"); await client.close(); process.exit(0); }
if (dupPay) throw new Error("มี payments legacyId ซ้ำ — ยกเลิก");

// ---------- เขียนจริง ----------
const strip = ({ _fill, ...d }) => d;
if (toInsertCust.length) await cuCol.insertMany(toInsertCust.map(strip));
for (const c of liveCust) if (c._fill && Object.keys(c._fill).length) await cuCol.updateOne({ _id: c._id }, { $set: { ...c._fill, updatedAt: now } });
if (contractDocs.length) await ctCol.insertMany(contractDocs);
{
  // งวดที่เติมเอง (กลุ่ม 2) ไม่มี id ในระบบเดิม — ใช้ช่วงเลข 900,000,000+ เพื่อไม่ชนกับ id ที่ระบบเดิมจะออกให้ในอนาคต
  let top = Math.max(900000000, (await payCol.find({ legacyId: { $gte: 900000000 } }, { projection: { legacyId: 1 } }).sort({ legacyId: -1 }).limit(1).toArray())[0]?.legacyId ?? 0);
  for (const p of payments) if (p.legacyId === null) { p.legacyId = ++top; delete p.needsId; }
}
if (payments.length) await payCol.insertMany(payments);
for (const r of statusChanges) await ctCol.updateOne({ legacyId: r.id, status: "active" }, { $set: { status: r.status, updatedAt: now } });
// ให้ตัวนับเลขของแอปตามทัน
const counters = db.collection("counters");
for (const [name, col] of [["contracts", ctCol], ["customers", cuCol], ["payments", payCol]]) {
  const top = await col.find({}, { projection: { legacyId: 1 } }).sort({ legacyId: -1 }).limit(1).toArray();
  await counters.updateOne({ _id: name }, { $max: { seq: top[0]?.legacyId ?? 0 } }, { upsert: true });
}
console.log(`\nเขียนแล้ว: ลูกค้า +${toInsertCust.length}, สัญญา +${contractDocs.length}, งวด +${payments.length}, อัปเดตสถานะ ${statusChanges.length}`);
await client.close();
