// กลุ่ม 3: แถวงวด 1 ที่ "ระบบเดิมเขียนกำกับไว้เองว่า เงินดาวน์/งวดแรก" และจำนวนเงิน = เงินดาวน์ในสัญญาเป๊ะ → ให้เป็นงวดที่ 0
// เปลี่ยนแค่เลขงวด (1→0 และเลื่อนงวดที่เหลือลง 1) — ไม่แก้ยอดเงิน ไม่เติม/ลบแถวงวด
// ledger/ยอดคงเหลือ: คำนวณใหม่เฉพาะสัญญา "กำลังผ่อน"; สัญญาที่ปิดแล้ว/ผ่อนครบ คงค่าเดิมไว้ (ไม่ให้เกิดยอดค้างปลอมในสัญญาที่จ่ายครบแล้ว)
// ใช้: node --env-file=.env.local scripts/fix-down-payment-3.mjs          (ดูตัวอย่าง)
//      node --env-file=.env.local scripts/fix-down-payment-3.mjs --write  (สำรองข้อมูลแล้วแก้จริง)
import { MongoClient } from "mongodb";
import fs from "node:fs";

const WRITE = process.argv.includes("--write");
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);
const ct = db.collection("contracts"), py = db.collection("payments");
const r2 = (n) => Math.round(n * 100) / 100;

const contracts = await ct.find({ deletedAt: null }).project({ contractNumber: 1, status: 1, plan: 1, ledger: 1 }).toArray();
const pays = await py.find({}).project({ contractId: 1, contractNumber: 1, seq: 1, amount: 1, status: 1, dueDate: 1, paidAt: 1, notes: 1 }).toArray();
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

const targets = []; const skipNoncontig = [];
for (const c of contracts) {
  const rows = (by.get(c.contractNumber) ?? []).slice().sort((a, b) => a.seq - b.seq);
  const down = c.plan?.downPayment ?? 0;
  if (!rows.length || down <= 0 || rows.some((p) => p.seq === 0)) continue;
  const p1 = rows[0];
  if (p1.seq !== 1 || p1.status !== "paid" || p1.amount !== down || !/เงินดาวน์|งวดแรก/.test(p1.notes ?? "")) continue;
  if (!rows.every((p, i) => p.seq === i + 1)) { skipNoncontig.push(c.contractNumber); continue; }
  const nl = c.status === "active" ? ledgerOf(c, rows.map((p) => ({ ...p, seq: p.seq - 1 }))) : null;
  targets.push({ c, rows, nl });
}

const byStatus = {};
for (const t of targets) byStatus[t.c.status] = (byStatus[t.c.status] ?? 0) + 1;
const act = targets.filter((t) => t.nl);
console.log(`matched: ${targets.length} of ${contracts.length}`, byStatus);
console.log(`rows to renumber: ${targets.reduce((s, t) => s + t.rows.length, 0)}; skipped (seq not 1..N): ${skipNoncontig.length}`);
console.log(`active contracts recomputed: ${act.length}; balance change total: ฿${r2(act.reduce((s, t) => s + (t.nl.remaining - (t.c.ledger?.balanceCalc ?? 0)), 0))}`);
console.log(`active contracts that would reach balance 0 (status NOT changed): ${act.filter((t) => t.nl.remaining === 0).length}`);
for (const t of act.slice(0, 3)) console.log(" e.g.", t.c.contractNumber, "balance", t.c.ledger?.balanceCalc, "→", t.nl.remaining);
if (!WRITE) { console.log("\n(dry-run: ไม่ได้แก้ข้อมูล)"); await client.close(); process.exit(0); }

fs.mkdirSync("backups", { recursive: true });
const file = `backups/fix-down-payment-3-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
fs.writeFileSync(file, JSON.stringify({
  contracts: act.map((t) => ({ _id: t.c._id, contractNumber: t.c.contractNumber, ledger: t.c.ledger ?? null, remaining: t.c.plan?.remaining ?? null })),
  payments: targets.flatMap((t) => t.rows.map((p) => ({ _id: p._id, seq: p.seq, notes: p.notes ?? null }))),
}), { mode: 0o600 });
console.log("backup →", file);

let done = 0;
for (const t of targets) {
  await py.bulkWrite(t.rows.map((p) => ({ updateOne: { filter: { _id: p._id, seq: p.seq }, update: { $set: p.seq === 1 ? { seq: 0, notes: "เงินดาวน์ (งวดที่ 0)" } : { seq: p.seq - 1 } } } })), { ordered: true });
  if (t.nl) await ct.updateOne({ _id: t.c._id }, { $set: { ledger: t.nl.ledger, "plan.remaining": t.nl.remaining, updatedAt: new Date() } });
  done++;
}
console.log("fixed contracts:", done);
await client.close();
