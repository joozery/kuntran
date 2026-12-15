// กลุ่มที่ 2: ระบบเดิมใช้ "แถวงวด 1" (จ่ายแล้วในวันทำสัญญา) เป็นที่ทำเครื่องหมายว่าจ่ายดาวน์แล้ว โดยดาวน์จริงไม่มีแถวของตัวเอง
//   แถวทั้งหมดรวมกัน = ยอดรวม − ดาวน์ พอดี และจำนวนแถว = จำนวนงวดในสัญญา
// แก้: งวด 1 → งวด 0 (ชำระแล้ว ยอด = เงินดาวน์ ลงวันทำสัญญา), เลื่อนงวดที่เหลือลง 1, เติมงวดท้ายอีก 1 งวด (ยังไม่ชำระ) ให้ครบจำนวนงวดผ่อนจริง
// ทำเฉพาะสัญญาที่ "กำลังผ่อน (active)" — สัญญาที่ปิดแล้ว/ผ่อนครบไม่เติมงวดค้างให้ (จะกลายเป็นหนี้ที่ไม่มีจริง) จึงไม่แตะ
// ใช้: node --env-file=.env.local scripts/fix-down-payment-2.mjs          (ดูตัวอย่าง)
//      node --env-file=.env.local scripts/fix-down-payment-2.mjs --write  (สำรองข้อมูลแล้วแก้จริง)
import { MongoClient, ObjectId } from "mongodb";
import fs from "node:fs";

const WRITE = process.argv.includes("--write");
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);
const ct = db.collection("contracts"), py = db.collection("payments");
const D = (d) => Math.round(d.getTime() / 864e5);
const r2 = (n) => Math.round(n * 100) / 100;
const dim = (y, m0) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

const contracts = await ct.find({ deletedAt: null }).project({ contractNumber: 1, status: 1, plan: 1, ledger: 1, contractDate: 1 }).toArray();
const pays = await py.find({}).toArray();
const by = new Map();
for (const p of pays) (by.get(p.contractNumber) ?? by.set(p.contractNumber, []).get(p.contractNumber)).push(p);

function ledgerOf(c, rows) {
  let paidTotal = 0, paidCount = 0, pendingCount = 0, scheduledTotal = 0, lastPaidAt = null, nextDueAt = null, n = 0;
  for (const p of rows) {
    if (p.seq === 0) continue;
    n++; scheduledTotal += p.amount;
    if (p.status === "paid") { paidTotal += p.amount; paidCount++; if (p.paidAt && (!lastPaidAt || p.paidAt > lastPaidAt)) lastPaidAt = p.paidAt; }
    else { pendingCount++; if (p.dueDate && (!nextDueAt || p.dueDate < nextDueAt)) nextDueAt = p.dueDate; }
  }
  const remaining = Math.max(0, r2((c.plan.total ?? 0) - (c.plan.downPayment ?? 0) - paidTotal));
  return { ledger: { paidTotal: r2(paidTotal), paidCount, pendingCount, installmentCount: n, scheduledTotal: r2(scheduledTotal), lastPaidAt, nextDueAt, balanceCalc: remaining }, remaining };
}

const targets = []; const skipped = { notActive: 0 };
for (const c of contracts) {
  const rows = (by.get(c.contractNumber) ?? []).slice().sort((a, b) => a.seq - b.seq);
  const pl = c.plan ?? {}; const down = pl.downPayment ?? 0;
  if (!rows.length || down <= 0 || rows.some((p) => p.seq === 0)) continue;
  if (rows.length !== pl.periods || !rows.every((p, i) => p.seq === i + 1)) continue;
  if (Math.abs(rows.reduce((s, p) => s + p.amount, 0) - (pl.total - down)) >= 1) continue;
  const p1 = rows[0];
  if (p1.status !== "paid" || !p1.dueDate || !c.contractDate) continue;
  // งวด 1 ต้องอยู่ที่วันทำสัญญา (ครบกำหนดหรือจ่ายภายใน ±3 วัน) — ถ้าไม่ใช่ แสดงว่าเป็นงวดผ่อนจริง
  const near = Math.abs(D(p1.dueDate) - D(c.contractDate)) <= 3 || (p1.paidAt && Math.abs(D(p1.paidAt) - D(c.contractDate)) <= 3);
  if (!near) continue;
  if (c.status !== "active") { skipped.notActive++; continue; }
  const last = rows[rows.length - 1];
  const t = new Date(last.dueDate.getTime() + 7 * 3600_000);
  const y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, dd = Math.min(t.getUTCDate(), dim(y + Math.floor(m / 12), m % 12));
  const newDue = new Date(Date.UTC(y + Math.floor(m / 12), m % 12, dd, -7));
  const inst = pl.installmentAmount ?? last.amount;
  const after = rows.map((p) => ({ ...p, seq: p.seq - 1 })); // งวด 1 → 0 (ยอด = ดาวน์)
  after[0].amount = down;
  after.push({ seq: rows.length, amount: inst, status: "pending", dueDate: newDue, paidAt: null });
  targets.push({ c, rows, newDue, inst, down, nl: ledgerOf(c, after) });
}

const addDebt = targets.reduce((s, t) => s + t.inst, 0);
const dBal = targets.reduce((s, t) => s + (t.nl.remaining - (t.c.ledger?.balanceCalc ?? 0)), 0);
console.log(`matched (active only): ${targets.length}; skipped (matched pattern but closed/completed, untouched): ${skipped.notActive}`);
console.log(`new pending installment rows to add: ${targets.length} = ฿${r2(addDebt)}`);
console.log(`down payment rows (seq 0) total: ฿${r2(targets.reduce((s, t) => s + t.down, 0))}`);
console.log(`balance change total (new − old): ฿${r2(dBal)}`);
for (const t of targets.slice(0, 4)) console.log(" e.g.", t.c.contractNumber, "down", t.down, "inst", t.inst, "balance", t.c.ledger?.balanceCalc, "→", t.nl.remaining, "newDue", t.newDue.toISOString().slice(0, 10));
if (!WRITE) { console.log("\n(dry-run: ไม่ได้แก้ข้อมูล)"); await client.close(); process.exit(0); }

fs.mkdirSync("backups", { recursive: true });
const file = `backups/fix-down-payment-2-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
fs.writeFileSync(file, JSON.stringify({
  contracts: targets.map((t) => ({ _id: t.c._id, contractNumber: t.c.contractNumber, ledger: t.c.ledger ?? null, plan: t.c.plan })),
  payments: targets.flatMap((t) => t.rows.map((p) => ({ _id: p._id, seq: p.seq, amount: p.amount, notes: p.notes ?? null }))),
  addedPaymentContractNumbers: targets.map((t) => t.c.contractNumber),
}), { mode: 0o600 });
console.log("backup →", file);

const counters = db.collection("counters");
const top = (await py.find({}, { projection: { legacyId: 1 } }).sort({ legacyId: -1 }).limit(1).toArray())[0]?.legacyId ?? 0;
await counters.updateOne({ _id: "payments" }, { $max: { seq: top } }, { upsert: true });
const got = await counters.findOneAndUpdate({ _id: "payments" }, { $inc: { seq: targets.length } }, { returnDocument: "after" });
let nid = got.seq - targets.length + 1;

const now = new Date(); let done = 0;
for (const t of targets) {
  await py.bulkWrite(t.rows.map((p) => ({ updateOne: { filter: { _id: p._id, seq: p.seq }, update: { $set: p.seq === 1 ? { seq: 0, amount: t.down, notes: "เงินดาวน์ (งวดที่ 0)" } : { seq: p.seq - 1 } } } })), { ordered: true });
  await py.insertOne({
    _id: new ObjectId(), legacyId: nid++, contractId: t.rows[0].contractId, contractNumber: t.c.contractNumber, seq: t.rows.length, amount: t.inst, status: "pending",
    dueDate: t.newDue, paidAt: null, notes: `งวดที่ ${t.rows.length}`, receiptNumber: null, checker: null, dataIssues: [], createdAt: now,
  });
  await ct.updateOne({ _id: t.c._id }, { $set: { ledger: t.nl.ledger, "plan.remaining": t.nl.remaining, "plan.endDate": t.newDue, updatedAt: now } });
  done++;
}
console.log("fixed contracts:", done);
await client.close();
