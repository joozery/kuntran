// แก้สัญญาเก่าที่ระบบเดิมนับ "เงินดาวน์" เป็นงวดที่ 1 → ให้เป็นงวดที่ 0 และเลื่อนงวดที่เหลือลง 1
// ใช้: node --env-file=.env.local scripts/fix-down-payment.mjs          (ดูตัวอย่าง ไม่แก้ข้อมูล)
//      node --env-file=.env.local scripts/fix-down-payment.mjs --write  (สำรองข้อมูลแล้วแก้จริง)
//
// เงื่อนไข (เข้มงวด — ยอดเงินไม่เปลี่ยนสักบาท มีแค่เลขงวดเปลี่ยน):
//   - สัญญาไม่ถูกลบ, ยังไม่มีงวด 0, ดาวน์ > 0
//   - งวดที่ 1 ชำระแล้ว และจำนวนเงิน = เงินดาวน์ในสัญญา
//   - จำนวนแถวงวด = จำนวนงวดในสัญญา + 1 (แถวแรกเป็นดาวน์ล้วนๆ ที่เกินมา)
//   - เลขงวดต่อเนื่อง 1..N
// หลังแก้คำนวณ ledger/ยอดคงเหลือใหม่ด้วยสูตรเดียวกับระบบ (ไม่นับงวด 0) แต่ "ไม่เปลี่ยนสถานะสัญญา"
import { MongoClient } from "mongodb";
import fs from "node:fs";

const WRITE = process.argv.includes("--write");
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);
const ct = db.collection("contracts"), py = db.collection("payments");

const contracts = await ct.find({ deletedAt: null }, { projection: { contractNumber: 1, status: 1, plan: 1, ledger: 1 } }).toArray();
const pays = await py.find({}, { projection: { contractId: 1, contractNumber: 1, seq: 1, amount: 1, status: 1, dueDate: 1, paidAt: 1 } }).toArray();
const by = new Map();
for (const p of pays) (by.get(p.contractNumber) ?? by.set(p.contractNumber, []).get(p.contractNumber)).push(p);

const r2 = (n) => Math.round(n * 100) / 100;
function ledgerOf(c, rows) {
  let paidTotal = 0, paidCount = 0, pendingCount = 0, scheduledTotal = 0, lastPaidAt = null, nextDueAt = null, n = 0;
  for (const p of rows) {
    if (p.seq === 0) continue;
    n++; scheduledTotal += p.amount;
    if (p.status === "paid") { paidTotal += p.amount; paidCount++; if (p.paidAt && (!lastPaidAt || p.paidAt > lastPaidAt)) lastPaidAt = p.paidAt; }
    else { pendingCount++; if (p.dueDate && (!nextDueAt || p.dueDate < nextDueAt)) nextDueAt = p.dueDate; }
  }
  const remaining = Math.max(0, r2((c.plan?.total ?? 0) - (c.plan?.downPayment ?? 0) - paidTotal));
  return { ledger: { paidTotal: r2(paidTotal), paidCount, pendingCount, installmentCount: n, scheduledTotal: r2(scheduledTotal), lastPaidAt, nextDueAt, balanceCalc: remaining }, remaining };
}

const targets = [];
let sumMismatch = 0;
for (const c of contracts) {
  const rows = (by.get(c.contractNumber) ?? []).slice().sort((a, b) => a.seq - b.seq);
  const down = c.plan?.downPayment ?? 0;
  if (!rows.length || down <= 0 || rows.some((p) => p.seq === 0)) continue;
  const p1 = rows[0];
  if (p1.seq !== 1 || p1.status !== "paid" || p1.amount !== down) continue;
  if (rows.length !== (c.plan?.periods ?? -1) + 1) continue;
  if (!rows.every((p, i) => p.seq === i + 1)) continue;
  const after = rows.map((p) => ({ ...p, seq: p.seq - 1 }));
  const nl = ledgerOf(c, after);
  if (Math.abs(rows.reduce((s, p) => s + p.amount, 0) - (c.plan?.total ?? 0)) >= 1) sumMismatch++;
  targets.push({ c, rows, nl });
}

const flips = targets.filter((t) => t.nl.remaining === 0 && t.c.status === "active").length;
const delta = targets.reduce((s, t) => s + (t.nl.remaining - (t.c.ledger?.balanceCalc ?? 0)), 0);
const byStatus = {};
for (const t of targets) byStatus[t.c.status] = (byStatus[t.c.status] ?? 0) + 1;
console.log(`contracts matched: ${targets.length} of ${contracts.length}`, byStatus);
console.log(`rows to renumber: ${targets.reduce((s, t) => s + t.rows.length, 0)}`);
console.log(`balance change total (new − old balanceCalc): ${r2(delta)}`);
console.log(`row-sum ≠ contract total (amount data inconsistent, left as is): ${sumMismatch}`);
console.log(`active contracts that would reach balance 0 (status NOT changed): ${flips}`);
for (const t of targets.slice(0, 4)) console.log(" e.g.", t.c.contractNumber, "balance", t.c.ledger?.balanceCalc, "→", t.nl.remaining);

if (!WRITE) { console.log("\n(dry-run: ไม่ได้แก้ข้อมูล — ใส่ --write เพื่อแก้จริง)"); await client.close(); process.exit(0); }

fs.mkdirSync("backups", { recursive: true });
const file = `backups/fix-down-payment-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
fs.writeFileSync(file, JSON.stringify({
  contracts: targets.map((t) => ({ _id: t.c._id, contractNumber: t.c.contractNumber, ledger: t.c.ledger ?? null, remaining: t.c.plan?.remaining ?? null })),
  payments: targets.flatMap((t) => t.rows.map((p) => ({ _id: p._id, seq: p.seq }))),
}), { mode: 0o600 });
console.log("backup →", file);

let done = 0;
for (const t of targets) {
  // เรียงจากงวดน้อยไปมาก (1→0, 2→1, ...) จึงไม่ชนกันแม้มี unique index ของ (contractId, seq)
  await py.bulkWrite(t.rows.map((p) => ({ updateOne: { filter: { _id: p._id, seq: p.seq }, update: { $set: p.seq === 1 ? { seq: 0, notes: "เงินดาวน์ (งวดที่ 0)" } : { seq: p.seq - 1 } } } })), { ordered: true });
  await ct.updateOne({ _id: t.c._id }, { $set: { ledger: t.nl.ledger, "plan.remaining": t.nl.remaining, updatedAt: new Date() } });
  done++;
}
console.log("fixed contracts:", done);
await client.close();
