// ย้ายรายการชำระ (payments) จากระบบเดิมเข้า MongoDB และสรุปยอดลงใน contracts.ledger
// ต้องรัน migrate-contracts.mjs --write ก่อน
//
//   node --env-file=.env.local scripts/migrate-payments.mjs           # dry-run
//   node --env-file=.env.local scripts/migrate-payments.mjs --write   # เขียนจริง (upsert รันซ้ำได้)
import { MongoClient, ObjectId } from "mongodb";

const WRITE = process.argv.includes("--write");
const API = process.env.LEGACY_API;
const BATCH = 2000;
const CONCURRENCY = 10;

const clean = (v) => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" || s === "-" ? null : s;
};
const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
const toDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  if (d.getUTCFullYear() > 2400) d.setUTCFullYear(d.getUTCFullYear() - 543); // ปี พ.ศ.
  return d;
};
const sane = (d) => d && d.getUTCFullYear() >= 2015 && d.getUTCFullYear() <= 2035;
const round2 = (n) => Math.round(n * 100) / 100;

console.log(`mode: ${WRITE ? "WRITE" : "DRY-RUN"}`);
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);

const contractDocs = await db.collection("contracts")
  .find({}, { projection: { legacyId: 1, contractNumber: 1, "plan.total": 1, "plan.downPayment": 1 } }).toArray();
if (!contractDocs.length) throw new Error("ไม่พบ contracts — รัน migrate-contracts.mjs --write ก่อน");
console.log("contracts in db:", contractDocs.length);

// ---------- extract (ทีละสัญญา, จำกัด concurrency) ----------
const raw = new Map();
const failed = [];
let next = 0;
async function worker() {
  while (next < contractDocs.length) {
    const c = contractDocs[next++];
    for (let t = 0; t < 3; t++) {
      try {
        const r = await fetch(`${API}/installments/${c.legacyId}/payments`, { signal: AbortSignal.timeout(30000) });
        if (!r.ok) throw new Error(String(r.status));
        raw.set(c.legacyId, (await r.json()).data ?? []);
        break;
      } catch {
        if (t === 2) failed.push(c.legacyId);
        else await new Promise((r) => setTimeout(r, 500 * (t + 1)));
      }
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
if (failed.length) throw new Error(`ดึงข้อมูลไม่ได้ ${failed.length} สัญญา เช่น ${failed.slice(0, 5)} — ยกเลิก ไม่เขียนอะไร`);

// ---------- transform ----------
const now = new Date();
const issueCount = {};
const payments = [];
const ledgers = [];

for (const c of contractDocs) {
  const list = raw.get(c.legacyId) ?? [];
  let paidTotal = 0, paidCount = 0, pendingCount = 0, lastPaidAt = null, nextDueAt = null, scheduledTotal = 0;

  // เรียงตามวันครบกำหนด/ id เพื่อกำหนดงวดที่ในกรณีไม่มีโน้ต
  const sorted = [...list].sort((a, b) => (new Date(a.dueDate ?? 0) - new Date(b.dueDate ?? 0)) || a.id - b.id);
  sorted.forEach((p, idx) => {
    const issues = [];
    const amount = num(p.amount) ?? 0;
    const status = p.status === "paid" ? "paid" : "pending";
    const dueDate = toDate(p.dueDate);
    let paidAt = status === "paid" ? toDate(p.paymentDate) : null;
    if (status === "paid" && !sane(paidAt)) { issues.push("paid_date_invalid"); paidAt = null; }
    if (status === "paid" && amount <= 0) issues.push("paid_amount_zero");
    if (!sane(dueDate)) issues.push("due_date_invalid");

    const m = (p.notes ?? "").match(/งวดที่\s*(\d+)/);
    const seq = m ? Number(m[1]) : (p.notes ?? "").includes("งวดแรก") ? 1 : idx + 1;

    for (const i of issues) issueCount[i] = (issueCount[i] ?? 0) + 1;
    scheduledTotal += amount;
    if (status === "paid") {
      paidCount++; paidTotal += amount;
      if (paidAt && (!lastPaidAt || paidAt > lastPaidAt)) lastPaidAt = paidAt;
    } else {
      pendingCount++;
      if (sane(dueDate) && (!nextDueAt || dueDate < nextDueAt)) nextDueAt = dueDate;
    }

    payments.push({
      _id: new ObjectId(), legacyId: p.id, contractId: c._id, contractNumber: c.contractNumber, seq,
      amount, status, dueDate, paidAt, notes: clean(p.notes), receiptNumber: clean(p.receiptNumber),
      checker: p.checkerId ? { legacyId: p.checkerId, name: clean(p.checkerFullName) } : null,
      dataIssues: issues, createdAt: toDate(p.createdAt) ?? now,
    });
  });

  const total = c.plan?.total ?? 0, down = c.plan?.downPayment ?? 0;
  ledgers.push({
    contractLegacyId: c.legacyId,
    ledger: {
      paidTotal: round2(paidTotal), paidCount, pendingCount, installmentCount: list.length,
      scheduledTotal: round2(scheduledTotal), lastPaidAt, nextDueAt,
      // ยอดคำนวณจากรายการชำระจริง (ยังไม่ทับ plan.remaining ของระบบเดิม — รอยืนยันสูตร)
      balanceCalc: round2(total - down - paidTotal),
    },
  });
}

// ---------- report ----------
const paid = payments.filter((p) => p.status === "paid");
console.log("\ntransformed payments:", payments.length, "(paid", paid.length, "/ pending", payments.length - paid.length, ")");
console.log("paid sum:", round2(paid.reduce((s, p) => s + p.amount, 0)));
console.log("data issues (รายการชำระ):", issueCount);
console.log("duplicate legacyId:", payments.length - new Set(payments.map((p) => p.legacyId)).size);

if (!WRITE) {
  console.log("\nDRY-RUN เสร็จ — ไม่ได้เขียนอะไร (ใส่ --write เพื่อเขียนจริง)");
  await client.close();
  process.exit(0);
}

// ---------- load ----------
const col = db.collection("payments");
await col.createIndex({ legacyId: 1 }, { unique: true });
for (let i = 0; i < payments.length; i += BATCH) {
  const ops = payments.slice(i, i + BATCH).map(({ _id, ...doc }) => ({
    updateOne: { filter: { legacyId: doc.legacyId }, update: { $set: doc, $setOnInsert: { _id } }, upsert: true },
  }));
  await col.bulkWrite(ops, { ordered: false });
}
console.log(`  payments: ${payments.length} upserted`);

const contracts = db.collection("contracts");
for (let i = 0; i < ledgers.length; i += BATCH) {
  await contracts.bulkWrite(
    ledgers.slice(i, i + BATCH).map((l) => ({ updateOne: { filter: { legacyId: l.contractLegacyId }, update: { $set: { ledger: l.ledger } } } })),
    { ordered: false },
  );
}
console.log(`  contracts.ledger: ${ledgers.length} updated`);

console.log("\ncreating indexes...");
await col.createIndexes([
  { key: { contractId: 1, seq: 1 } }, // ตารางงวดของสัญญาเดียว
  { key: { status: 1, dueDate: 1 } }, // ติดตามค้างชำระ/ครบกำหนด
  { key: { paidAt: -1 }, partialFilterExpression: { status: "paid" } }, // รายงานรับเงินล่าสุด
  { key: { "checker.legacyId": 1, paidAt: -1 } },
  { key: { receiptNumber: 1 }, sparse: true },
  { key: { dataIssues: 1 }, sparse: true },
]);
await contracts.createIndexes([
  { key: { "ledger.nextDueAt": 1, status: 1 } },
]);

console.log("\nverify:");
console.log("  payments:", await col.countDocuments(), "paid:", await col.countDocuments({ status: "paid" }));
const agg = await col.aggregate([{ $match: { status: "paid" } }, { $group: { _id: null, sum: { $sum: "$amount" } } }]).toArray();
console.log("  paid sum:", agg[0]?.sum);
console.log("  contracts with ledger:", await contracts.countDocuments({ ledger: { $exists: true } }));
await client.close();
