// ย้ายข้อมูลสมุดสต็อกเดิม (/inventory) มาเติมในสินค้า: รหัส ร้านค้า ต้นทุน วันที่รับ หมายเหตุ
// ใช้: node --env-file=.env.local scripts/migrate-inventory.mjs [--write]   (ค่าเริ่มต้น = dry-run)
// ระบบเดิมมีรายการสต็อกแค่ 7 รายการ (จากสินค้า 2,908 ชิ้น) — เติมเฉพาะฟิลด์ที่ยังว่าง ไม่ทับค่าที่กรอกไว้แล้ว
import { MongoClient } from "mongodb";

const write = process.argv.includes("--write");
const r = await fetch(`${process.env.LEGACY_API}/inventory?page=1&limit=500`);
const items = (await r.json()).data ?? [];
const num = (v) => (v == null || v === "" ? null : Number(v));
console.log(`inventory rows: ${items.length}`);

const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const products = client.db(process.env.MONGODB_DB).collection("products");
let matched = 0;
const norm = (x) => x.replace(/\s+/g, " ").trim().toLowerCase();
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
for (const it of items) {
  // product_id ในสมุดสต็อกเดิมไม่ตรงกับสินค้าจริง (ชื่อคนละชิ้น) จึงจับคู่ด้วยชื่อ และต้องเจอสินค้า "ชิ้นเดียว" เท่านั้น
  // (ชื่อต้องมี "หมายเลข NNN" เพื่อระบุตัวเครื่อง — ชื่อกว้างอย่าง "เครื่องซักผ้า 10 Kg Lg" ตรงกับหลายสิบชิ้น จึงข้าม)
  const key = norm(it.product_name);
  const hits = /หมายเลข\s*\d+/.test(key)
    ? await products.find({ nameKey: new RegExp(`^${esc(key)}(?!\\d)`), deletedAt: null }).limit(3).toArray()
    : [];
  if (hits.length !== 1) { console.log(`  - skip inv ${it.id} "${it.product_name}" (${hits.length || "ไม่มี"} ที่ตรง)`); continue; }
  const p = hits[0];
  matched++;
  const set = {};
  const put = (k, v) => { if (v != null && v !== "" && (p[k] == null || p[k] === "")) set[k] = v; };
  put("productCode", it.product_code);
  put("shopName", it.shop_name);
  const cost = num(it.cost_price);
  put("costPrice", cost !== null && cost > 1 ? cost : null); // 1.00 = ค่าสมมติของระบบเดิม
  put("receivedDate", it.receive_date ? new Date(it.receive_date) : null);
  put("remarks", it.remarks);
  console.log(`  #${p.legacyId} ${p.name.slice(0, 40)} ← ${Object.keys(set).join(",") || "(no change)"}`);
  if (write && Object.keys(set).length) await products.updateOne({ _id: p._id }, { $set: { ...set, updatedAt: new Date() } });
}
console.log(`matched ${matched}/${items.length}${write ? " (written)" : " (dry-run, ใส่ --write เพื่อบันทึก)"}`);
await client.close();
