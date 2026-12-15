// สร้างดัชนีที่รายงานเช็คเกอร์/ตารางงวดใช้ (ทำซ้ำได้ ไม่ทำอะไรถ้ามีอยู่แล้ว)
// ใช้: node --env-file=.env.local scripts/ensure-indexes.mjs
import { MongoClient } from "mongodb";
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);
const want = [
  ["contracts", { "staff.inspector.legacyId": 1, status: 1 }, "inspector_status"],
  ["contracts", { "staff.salesperson.legacyId": 1, status: 1 }, "salesperson_status"],
  ["payments", { contractId: 1, dueDate: 1 }, "contract_due"],
];
for (const [col, key, name] of want) {
  const t = Date.now();
  const r = await db.collection(col).createIndex(key, { name });
  console.log(`${col}.${name} → ${r} (${Date.now() - t} ms)`);
}
await client.close();
