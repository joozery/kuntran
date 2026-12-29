// ติดป้าย "รับคืนสินค้า" ให้สัญญาเก่าที่จบโดยผ่อนไม่หมด (ระบบเดิมเพิ่งเริ่มบันทึกหมายเหตุรับคืนในปี 2569)
//   node --env-file=.env.local scripts/mark-returned.mjs           # ดูอย่างเดียว
//   node --env-file=.env.local scripts/mark-returned.mjs --write   # สำรองลง backups/ แล้วเขียนจริง
//   เพิ่ม --include-urgent เพื่อรวมสัญญาที่เคยเร่งรัดแล้วจบไปทั้งที่ยังมียอดค้าง
// เกณฑ์: สถานะ completed + เคยจ่ายอย่างน้อย 1 งวด + ยังมีงวดค้างและยอดค้าง + ยังไม่มีสถานะติดตาม + ไม่ได้ระบุว่าเร่งรัด — เปลี่ยนเฉพาะ collectionStatus
import fs from "node:fs";
import { MongoClient } from "mongodb";

const WRITE = process.argv.includes("--write"), URGENT = process.argv.includes("--include-urgent");
const client = await new MongoClient(process.env.MONGODB_URI).connect();
const col = client.db(process.env.MONGODB_DB).collection("contracts"), pay = client.db(process.env.MONGODB_DB).collection("payments");
const cs = await col.find({ status: "completed", deletedAt: null, collectionStatus: { $in: [null] } }, { projection: { contractNumber: 1, ledger: 1, updatedAt: 1 }, batchSize: 5000 }).toArray();
const urgent = new Set((await pay.distinct("contractId", { contractId: { $in: cs.map((c) => c._id) }, notes: /สถานะ:\s*เร่งรัด/ })).map(String));
const groups = { mark: [], urgent: [], neverPaid: [], noDebt: [], noPending: [] };
for (const c of cs) {
  const l = c.ledger ?? {};
  groups[!URGENT && urgent.has(String(c._id)) ? "urgent" : !l.paidCount ? "neverPaid" : !(l.balanceCalc > 0) ? "noDebt" : !l.pendingCount ? "noPending" : "mark"].push(c);
}
console.log(`mode: ${WRITE ? "WRITE" : "DRY-RUN"} · completed ที่ยังไม่มีป้าย ${cs.length}`);
for (const [k, l] of Object.entries(groups)) console.log(`  ${k}: ${l.length}  เช่น ${l.slice(-4).map((c) => c.contractNumber).join(", ")}`);
if (WRITE && groups.mark.length) {
  fs.mkdirSync("backups", { recursive: true });
  const file = `backups/mark-returned-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  fs.writeFileSync(file, JSON.stringify(groups.mark.map((c) => ({ _id: c._id, contractNumber: c.contractNumber, collectionStatus: null }))), { mode: 0o600 });
  const r = await col.updateMany({ _id: { $in: groups.mark.map((c) => c._id) }, status: "completed", collectionStatus: { $in: [null] } }, { $set: { collectionStatus: "returned" } });
  console.log(`backup → ${file}\nติดป้ายแล้ว ${r.modifiedCount} สัญญา`);
}
await client.close();
