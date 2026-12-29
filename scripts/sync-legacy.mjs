// ซิงก์ข้อมูลจากระบบเดิมเข้า MongoDB — รันซ้ำได้เรื่อยๆ ระหว่างที่ยังใช้สองระบบคู่กัน
//
//   node --env-file=.env.local scripts/sync-legacy.mjs             # ดูอย่างเดียว (ไม่เขียน)
//   node --env-file=.env.local scripts/sync-legacy.mjs --verbose   # ดูอย่างเดียว + รายการทุกบรรทัด
//   node --env-file=.env.local scripts/sync-legacy.mjs --write     # สำรองลง backups/ แล้วเขียนจริง
//
//  1) ลูกค้าใหม่ → ถ้าเป็นคนเดียวกับที่มีอยู่ (เลขบัตร หรือ ชื่อ+เบอร์/ที่อยู่) จะผูกกับคนเดิม
//  2) สัญญาใหม่ + ตารางงวด (แยกเงินดาวน์เป็นงวดที่ 0)
//  3) สัญญาที่มีอยู่: งวดที่จ่ายเพิ่ม ข้อมูลที่ระบบเดิมแก้ และสถานะปิด/ผ่อนครบ
//  สิ่งที่แก้ในระบบนี้จะไม่ถูกทับ: ช่องสัญญาเทียบกับค่าของระบบเดิมครั้งก่อน (collection legacy_sync), งวดที่รับชำระที่นี่มี recordedAt
//  กติกาทั้งหมดอยู่ใน scripts/lib/legacy-rules.mjs
import fs from "node:fs";
import { MongoClient, ObjectId } from "mongodb";
import { baseline, clean, date, diffContract, diffPayments, isReturned, ledgerOf, num, round2, sane, splitDownPayment, toRows } from "./lib/legacy-rules.mjs";

const WRITE = process.argv.includes("--write"), VERBOSE = process.argv.includes("--verbose");
const API = process.env.LEGACY_API;
const CONCURRENCY = 12;

const norm = (s) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const digits = (s) => (s ?? "").replace(/\D/g, "");
const baht = (n) => round2(n).toLocaleString("en-US");
const list = (items, f) => { for (const x of VERBOSE ? items : items.slice(0, 5)) console.log("    " + f(x)); if (!VERBOSE && items.length > 5) console.log(`    … อีก ${items.length - 5} (ดูทั้งหมด: --verbose)`); };
const get = async (path) => {
  for (let t = 1; ; t++) {
    try {
      const r = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(90_000) });
      if (!r.ok) throw new Error(`${path} -> ${r.status}`);
      const j = await r.json();
      return j.data ?? j;
    } catch (e) { if (t === 3) throw e; await new Promise((r) => setTimeout(r, 500 * t)); }
  }
};
const addrKey = (a) => (a?.line && a?.subdistrict ? [a.line, a.moo, a.subdistrict, a.district].map(norm).join("|") : null);

console.log(`mode: ${WRITE ? "WRITE" : "DRY-RUN"}`);
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);
const cuCol = db.collection("customers"), ctCol = db.collection("contracts"), payCol = db.collection("payments"), syncCol = db.collection("legacy_sync");
const now = new Date();

const all = (col, q = {}, o = {}) => col.find(q, { batchSize: 20_000, ...o }).toArray();
const [customersSrc, contractsSrc, branchRows, prods, allCust, mineContracts, baseRows] = await Promise.all([
  get("/customers"), get("/installments"), all(db.collection("branches")),
  all(db.collection("products"), { deletedAt: null }, { projection: { legacyId: 1, name: 1, nameKey: 1 } }), all(cuCol), all(ctCol), all(syncCol),
]);
console.log(`legacy: customers=${customersSrc.length} contracts=${contractsSrc.length} · ours: customers=${allCust.length} contracts=${mineContracts.length}`);

const branches = new Map(branchRows.map((b) => [b.legacyId, b._id]));
const prodByLegacy = new Map(prods.map((p) => [p.legacyId, p]));
const prodByKey = new Map(); for (const p of prods) if (!prodByKey.has(p.nameKey)) prodByKey.set(p.nameKey, p._id);
const liveCust = allCust.filter((c) => !c.deletedAt);
const custIdByLegacy = new Map(allCust.map((c) => [c.legacyId, c.mergedInto ?? c._id])); // รวมรายการที่ถูกรวมไปแล้ว → คนที่ใช้งานอยู่
const custById = new Map(liveCust.map((c) => [String(c._id), c]));
const byIdCard = new Map(liveCust.filter((c) => c.idCard).map((c) => [c.idCard, c]));
const byName = new Map(); for (const c of liveCust) { const k = norm(c.fullName); if (k) (byName.get(k) ?? byName.set(k, []).get(k)).push(c); }
const mineById = new Map(mineContracts.map((c) => [c.legacyId, c]));
const haveNumbers = new Set(mineContracts.map((c) => c.contractNumber));
const baseById = new Map(baseRows.map((b) => [b._id, b.fields]));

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
list(linked, (l) => `${l.name} (#${l.legacy}) → คนเดิม #${l.to} [${l.why}]`);
list(toInsertCust, (d) => `+ ${d.fullName} (#${d.legacyId})`);

// ---------- ตารางงวดจากระบบเดิม ----------
// ข้ามสัญญาที่ปิดแล้วทั้งสองฝั่งและไม่ถูกแก้หลังจากที่เรามี
const need = contractsSrc.filter((r) => { const m = mineById.get(r.id); return !m || m.status === "active" || r.status === "active" || date(r.updatedAt) > m.updatedAt; });
const payments = new Map(), queue = [...need];
await Promise.all(Array.from({ length: CONCURRENCY }, async () => { while (queue.length) { const r = queue.pop(); payments.set(r.id, await get(`/installments/${r.id}/payments`)); } }));
console.log(`\nดึงตารางงวดแล้ว ${payments.size} สัญญา`);

// ---------- 2) สัญญาใหม่ ----------
const contractDocs = [], skip = [], insertPay = [];
for (const r of contractsSrc.filter((x) => !mineById.has(x.id)).sort((a, b) => a.id - b.id)) {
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

  const c = contractDocs.at(-1), rows = toRows(payments.get(r.id));
  splitDownPayment(c, rows);
  c.ledger = ledgerOf(c.plan, rows);
  if (c.status !== "active" && isReturned(rows)) c.collectionStatus = "returned";
  if (c.status === "active") c.plan.remaining = c.ledger.balanceCalc;
  for (const p of rows) insertPay.push({ _id: new ObjectId(), ...p, contractId: c._id, contractNumber: c.contractNumber });
}
console.log(`\n[2] สัญญาใหม่ ${contractDocs.length + skip.length}: เพิ่ม ${contractDocs.length} (${insertPay.length} งวด) · ข้าม ${skip.length}`);
list(contractDocs, (d) => `+ ${d.contractNumber} ${d.customer.fullName} | ${baht(d.plan.total)} ผ่อน ${d.plan.periods} งวด | ${d.dataIssues.join(",") || "ไม่มีปัญหา"}`);
for (const s of skip) console.log("    ! ข้าม", s);

// ---------- 3) สัญญาที่มีอยู่ ----------
const minePay = new Map();
for (const p of await all(payCol)) { const k = String(p.contractId); (minePay.get(k) ?? minePay.set(k, []).get(k)).push(p); }
const changes = [], conflicts = [], clash = [];
for (const r of contractsSrc) {
  const m = mineById.get(r.id);
  if (!m || m.deletedAt) continue;
  if (clean(r.contractNumber) !== m.contractNumber && !baseById.has(r.id)) { clash.push(`${r.contractNumber} (ระบบเดิม) กับ ${m.contractNumber} (ที่นี่) ใช้ id ${r.id} เดียวกัน`); continue; }
  const { set, conflicts: cf } = diffContract(m, r, baseById.get(r.id));
  if (cf.length) conflicts.push(`${m.contractNumber}: ${cf.join(", ")}`);
  if (r.guarantorId && !m.guarantorId && !baseById.has(r.id)) {
    const g = custById.get(String(custIdByLegacy.get(r.guarantorId)));
    if (g) Object.assign(set, { guarantorId: g._id, guarantor: { fullName: g.fullName, phone: g.phones?.[0] ?? null, nickname: g.nickname ?? null } });
  }
  if (set["staff.collector"]) set.line = set["staff.collector"].name;
  const closing = m.status === "active" && (r.status === "closed" || r.status === "completed");
  if (closing) set.status = r.status;
  const src = payments.get(r.id), before = minePay.get(String(m._id)) ?? [];
  const pay = src ? diffPayments(before, src, m.contractDate) : { insert: [], update: [], remove: [], rows: before };
  const plan = { ...m.plan }; for (const k of Object.keys(set)) if (k.startsWith("plan.")) plan[k.slice(5)] = set[k];
  // ดาวน์เพิ่งถูกกรอกในระบบเดิม และยังไม่มีงวด 0 → แยกเงินดาวน์ตามกติกาเดียวกับสัญญาใหม่
  let renumber = [];
  if ("plan.downPayment" in set && !pay.rows.some((p) => p.seq === 0)) {
    const rows = pay.rows.map((p) => ({ ...p })).sort((a, b) => a.seq - b.seq), was = new Map(rows.map((p) => [p, { seq: p.seq, amount: p.amount }]));
    const extra = splitDownPayment({ ...m, ...set, status: set.status ?? m.status, plan }, rows);
    if (rows.some((p) => p.seq === 0) && !pay.insert.length) { renumber = rows.filter((p) => was.has(p)).map((p) => ({ _id: p._id, set: { seq: p.seq, amount: p.amount, notes: p.notes } })); pay.rows = rows; if (extra) pay.insert.push(extra); }
  }
  if ((set.status ?? m.status) !== "active" && !m.collectionStatus && isReturned(pay.rows)) set.collectionStatus = "returned";
  const touched = pay.insert.length || pay.update.length || pay.remove.length || renumber.length;
  if (!touched && !Object.keys(set).length) continue;
  const moneyChanged = touched || ["plan.total", "plan.downPayment"].some((k) => k in set);
  if (moneyChanged) {
    set.ledger = ledgerOf(plan, pay.rows, m.discount);
    // สัญญาเก่าบางส่วน plan.remaining ไม่ตรงกับ ledger อยู่ก่อนแล้ว (เงินดาวน์ปนเป็นงวดที่ 1) — ไม่ตัดสินแทน แค่หักเงินที่รับเพิ่ม
    const planChanged = ["plan.total", "plan.downPayment"].some((k) => k in set), received = [...pay.insert, ...pay.update.filter((u) => u.kind === "paid").map((u) => u.set)].filter((p) => p.status === "paid" && p.seq !== 0).reduce((t, p) => t + p.amount, 0);
    const agrees = Math.abs((m.plan.remaining ?? 0) - (m.ledger?.balanceCalc ?? 0)) < 1;
    set["plan.remaining"] = (set.status ?? m.status) !== "active" ? num(r.remainingAmount) ?? set.ledger.balanceCalc
      : agrees || planChanged ? set.ledger.balanceCalc : Math.max(0, round2((m.plan.remaining ?? 0) - received));
  }
  changes.push({ m, set, pay, renumber, closing, before });
}
const paidNew = changes.flatMap((c) => c.pay.insert.filter((p) => p.status === "paid")), paidOld = changes.flatMap((c) => c.pay.update.filter((u) => u.kind === "paid").map((u) => u.set));
const nowPaid = [...paidNew, ...paidOld], sum = (l) => l.reduce((t, p) => t + p.amount, 0);
const month = {}; for (const p of nowPaid) { const k = p.paidAt ? new Date(p.paidAt.getTime() + 7 * 3600_000).toISOString().slice(0, 7) : "ไม่มีวันที่"; month[k] ??= [0, 0]; month[k][0]++; month[k][1] += p.amount; }
const fieldCount = {}; for (const c of changes) for (const k of Object.keys(c.set)) if (!["ledger", "plan.remaining", "status", "line"].includes(k)) fieldCount[k] = (fieldCount[k] ?? 0) + 1;
console.log(`\n[3] สัญญาที่มีอยู่และต้องอัปเดต ${changes.length}`);
console.log(`  รับชำระที่เรายังไม่มี ${nowPaid.length} งวด รวม ${baht(sum(nowPaid))} บาท (แถวใหม่ ${paidNew.length} · งวดที่ค้างอยู่ ${paidOld.length})`);
for (const [k, [n, s]] of Object.entries(month).sort()) console.log(`    ${k}: ${n} งวด ${baht(s)} บาท`);
console.log(`  แก้วันที่จ่าย/เลขใบเสร็จ ${changes.flatMap((c) => c.pay.update.filter((u) => u.kind === "detail")).length} แถว · ลบแถวค้างที่ระบบเดิมลบแล้ว ${changes.flatMap((c) => c.pay.remove).length} แถว`);
console.log("  ช่องสัญญาที่เปลี่ยน:", fieldCount);
const closing = changes.filter((c) => c.closing);
console.log(`  ปิดสัญญา ${closing.length} (ผ่อนครบ ${closing.filter((c) => c.set.status === "completed").length} · ปิด ${closing.filter((c) => c.set.status === "closed").length})`);
list(closing, (c) => `${c.m.contractNumber} → ${c.set.status}`);
const act = changes.filter((c) => !c.closing && c.m.status === "active" && c.set.ledger);
console.log(`  ยอดคงเหลือรวมของสัญญาที่กำลังผ่อนที่ถูกอัปเดต: ${baht(act.reduce((t, c) => t + (c.m.plan.remaining ?? 0), 0))} → ${baht(act.reduce((t, c) => t + c.set["plan.remaining"], 0))}`);
console.log(`  กำลังผ่อนแต่ยอดเหลือ 0 (ไม่เปลี่ยนสถานะให้): ${act.filter((c) => c.set["plan.remaining"] === 0).map((c) => c.m.contractNumber).join(", ") || "ไม่มี"}`);
if (conflicts.length) { console.log(`  ! แก้ทั้งสองระบบ (คงค่าของระบบนี้ไว้) ${conflicts.length}`); for (const c of conflicts) console.log("    ", c); }
if (clash.length) { console.log(`  !! id สัญญาชนกัน (ข้าม) ${clash.length}`); for (const c of clash) console.log("    ", c); }

if (!WRITE) { console.log("\nDRY-RUN เสร็จ — ไม่ได้เขียนอะไร"); await client.close(); process.exit(0); }

// ---------- เขียนจริง ----------
for (const c of changes) for (const p of c.pay.insert) insertPay.push({ _id: new ObjectId(), ...p, contractId: c.m._id, contractNumber: c.m.contractNumber });
const ids = insertPay.map((p) => p.legacyId).filter((x) => x !== null);
if (new Set(ids).size !== ids.length || (await payCol.countDocuments({ legacyId: { $in: ids } }))) throw new Error("มีเลขรายการชำระซ้ำ — ยกเลิก ไม่ได้เขียนอะไร");

fs.mkdirSync("backups", { recursive: true });
const filled = liveCust.filter((c) => c._fill && Object.keys(c._fill).length), file = `backups/sync-legacy-${now.toISOString().replace(/[:.]/g, "-")}.json`;
fs.writeFileSync(file, JSON.stringify({
  contracts: changes.map((c) => c.m), payments: changes.flatMap((c) => c.before), customers: filled.map(({ _fill, ...c }) => ({ _id: c._id, filled: Object.keys(_fill) })),
  inserted: { customers: toInsertCust.map((c) => c._id), contracts: contractDocs.map((c) => c._id), payments: insertPay.map((p) => p._id) },
}), { mode: 0o600 });
console.log("\nbackup →", file);

// งวดที่เติมเองไม่มี id ในระบบเดิม — ใช้ช่วงเลข 900,000,000+ เพื่อไม่ชนกับ id ที่ระบบเดิมจะออกให้ในอนาคต
let top = Math.max(900000000, (await payCol.find({ legacyId: { $gte: 900000000 } }, { projection: { legacyId: 1 } }).sort({ legacyId: -1 }).limit(1).toArray())[0]?.legacyId ?? 0);
for (const p of insertPay) if (p.legacyId === null) p.legacyId = ++top;

// ลำดับ: ลูกค้า → สัญญาใหม่ → งวด → ยอดในสัญญา → baseline ท้ายสุด (ถ้าหลุดกลางทาง รันซ้ำแล้วทำต่อได้)
const bulk = async (col, ops) => { for (let i = 0; i < ops.length; i += 1000) await col.bulkWrite(ops.slice(i, i + 1000), { ordered: false }); };
if (toInsertCust.length) await cuCol.insertMany(toInsertCust);
await bulk(cuCol, filled.map((c) => ({ updateOne: { filter: { _id: c._id }, update: { $set: { ...c._fill, updatedAt: now } } } })));
if (insertPay.length) await payCol.insertMany(insertPay);
if (contractDocs.length) await ctCol.insertMany(contractDocs);
await bulk(payCol, changes.flatMap((c) => [
  ...c.pay.update.map((u) => ({ updateOne: { filter: { _id: u.row._id, recordedAt: { $exists: false } }, update: { $set: u.set } } })),
  ...c.pay.remove.map((p) => ({ deleteOne: { filter: { _id: p._id, status: "pending" } } })),
  ...c.renumber.map((x) => ({ updateOne: { filter: { _id: x._id }, update: { $set: x.set } } })),
]));
await bulk(ctCol, changes.map((c) => ({ updateOne: { filter: { _id: c.m._id }, update: { $set: { ...c.set, updatedAt: now } } } })));
const clashIds = new Set(contractsSrc.filter((r) => { const m = mineById.get(r.id); return m && clean(r.contractNumber) !== m.contractNumber && !baseById.has(r.id); }).map((r) => r.id));
const known = new Set([...mineById.keys(), ...contractDocs.map((c) => c.legacyId)]);
await bulk(syncCol, contractsSrc.filter((r) => known.has(r.id) && !clashIds.has(r.id)).map((r) => ({ replaceOne: { filter: { _id: r.id }, replacement: { fields: baseline(r), syncedAt: now }, upsert: true } })));

// ให้ตัวนับเลขของแอปตามทัน
for (const [name, col] of [["contracts", ctCol], ["customers", cuCol], ["payments", payCol]]) {
  const t = await col.find({}, { projection: { legacyId: 1 } }).sort({ legacyId: -1 }).limit(1).toArray();
  await db.collection("counters").updateOne({ _id: name }, { $max: { seq: t[0]?.legacyId ?? 0 } }, { upsert: true });
}
console.log(`เขียนแล้ว: ลูกค้า +${toInsertCust.length}, สัญญา +${contractDocs.length} แก้ ${changes.length}, งวด +${insertPay.length}`);
await client.close();
