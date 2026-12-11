// ย้ายข้อมูล branches / products / customers / contracts จากระบบเดิม (api.kuntran.online) เข้า MongoDB
//
//   node --env-file=.env.local scripts/migrate-contracts.mjs            # dry-run (ไม่เขียนอะไร)
//   node --env-file=.env.local scripts/migrate-contracts.mjs --write    # เขียนจริง (upsert รันซ้ำได้)
//
// หลักการ: ทุก document เก็บ legacyId + upsert ด้วย legacyId => idempotent
import { MongoClient, ObjectId } from "mongodb";

const WRITE = process.argv.includes("--write");
const API = process.env.LEGACY_API;
const BATCH = 1000;

// ---------- helpers ----------
const clean = (v) => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" || s === "-" || s === "--" ? null : s;
};
const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
const date = (v) => {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  // ระบบเดิมบางช่องเก็บปี พ.ศ. (เช่น 2570) => แปลงเป็น ค.ศ.
  if (d.getUTCFullYear() > 2400) d.setUTCFullYear(d.getUTCFullYear() - 543);
  return d;
};
const sane = (d) => d && d.getUTCFullYear() >= 2015 && d.getUTCFullYear() <= 2035;
const get = async (path) => {
  const r = await fetch(`${API}${path}`);
  if (!r.ok) throw new Error(`${path} -> ${r.status}`);
  const j = await r.json();
  return j.data ?? j;
};
const norm = (s) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

// ---------- extract ----------
console.log(`mode: ${WRITE ? "WRITE" : "DRY-RUN"}`);
const [branchesSrc, productsSrc, customersSrc, contractsSrc] = await Promise.all([
  get("/branches"),
  get("/products"),
  get("/customers"),
  get("/installments"),
]);
console.log(`source: branches=${branchesSrc.length} products=${productsSrc.length} customers=${customersSrc.length} contracts=${contractsSrc.length}`);

// ---------- transform ----------
const now = new Date();
const branchId = new Map(); // legacy -> ObjectId
const productId = new Map();
const customerId = new Map();

const branches = branchesSrc.map((b) => {
  const _id = new ObjectId();
  branchId.set(b.id, _id);
  return { _id, legacyId: b.id, name: clean(b.name), address: clean(b.address), phone: clean(b.phone), manager: clean(b.manager), isActive: !!b.isActive, createdAt: date(b.createdAt) ?? now, updatedAt: date(b.updatedAt) ?? now };
});

const products = productsSrc.map((p) => {
  const _id = new ObjectId();
  productId.set(p.id, _id);
  return {
    _id, legacyId: p.id, name: clean(p.name), nameKey: norm(p.name), description: clean(p.description),
    price: num(p.price), category: clean(p.category), status: p.status ?? "active",
    branchId: branchId.get(p.branchId) ?? null, createdAt: date(p.createdAt) ?? now, updatedAt: date(p.updatedAt) ?? now,
  };
});
const productsByLegacy = new Map(products.map((p) => [p.legacyId, p]));
const productsByNameKey = new Map();
for (const p of products) if (!productsByNameKey.has(p.nameKey)) productsByNameKey.set(p.nameKey, p._id);

const seenIdCards = new Set();
const customers = customersSrc.map((c) => {
  const _id = new ObjectId();
  customerId.set(c.id, _id);
  let idCard = clean(c.id_card);
  if (idCard && seenIdCards.has(idCard)) idCard = null; // กัน unique ชน
  if (idCard) seenIdCards.add(idCard);
  const fullName = clean(c.full_name) ?? [clean(c.name), clean(c.surname)].filter(Boolean).join(" ");
  return {
    _id, legacyId: c.id, code: clean(c.code), title: clean(c.title), name: clean(c.name), surname: clean(c.surname),
    fullName, nickname: clean(c.nickname), age: num(c.age), idCard,
    phones: [c.phone1, c.phone2, c.phone3, c.phone].map(clean).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i),
    email: clean(c.email),
    address: { line: clean(c.address), moo: clean(c.moo), road: clean(c.road), subdistrict: clean(c.subdistrict), district: clean(c.district), province: clean(c.province) },
    status: clean(c.status) ?? "active", branchId: branchId.get(c.branch_id) ?? null, checkerLegacyId: c.checker_id ?? null,
    createdAt: date(c.created_at) ?? now, updatedAt: date(c.updated_at) ?? now,
  };
});
const customerById = new Map(customers.map((c) => [c.legacyId, c]));

const issueCount = {};
const contracts = contractsSrc.map((r) => {
  const issues = [];
  const cust = customerById.get(r.customerId);
  const guar = r.guarantorId ? customerById.get(r.guarantorId) : null;
  if (r.guarantorId && !guar) issues.push("guarantor_missing");

  // สินค้าในสัญญา: ระบบเดิม productId ชี้มั่ว (ชื่อไม่ตรง 1,000+ รายการ) => เก็บ snapshot ตามที่ขายจริง
  // และเชื่อม productId เฉพาะเมื่อชื่อสินค้าตรงกับสต็อกจริง
  const soldName = clean(r.productName);
  const key = norm(soldName);
  let linkedProduct = null;
  const byId = productsByLegacy.get(r.productId);
  if (byId && norm(byId.name) === key) linkedProduct = byId._id;
  else if (key && productsByNameKey.has(key)) linkedProduct = productsByNameKey.get(key);
  if (!linkedProduct) issues.push("product_unlinked");

  const contractDate = date(r.contractDate);
  if (!sane(contractDate)) issues.push("contract_date_invalid");
  const total = num(r.totalAmount), down = num(r.downPayment) ?? 0, inst = num(r.installmentAmount), period = num(r.installmentPeriod ?? r.months), remaining = num(r.remainingAmount);
  if (total !== null && inst !== null && period && Math.abs(total - (down + inst * period)) > 1) issues.push("total_mismatch");
  if (remaining !== null && total !== null && remaining > total) issues.push("remaining_gt_total");
  if (r.status === "closed" && remaining > 0) issues.push("closed_with_balance");
  if (r.status === "active" && remaining === 0) issues.push("active_zero_balance");

  for (const i of issues) issueCount[i] = (issueCount[i] ?? 0) + 1;

  return {
    _id: new ObjectId(), legacyId: r.id, contractNumber: clean(r.contractNumber), contractDate,
    status: r.status, branchId: branchId.get(r.branchId) ?? null, line: clean(r.line),
    customerId: customerId.get(r.customerId) ?? null,
    customer: { fullName: cust?.fullName ?? clean(r.customerFullName), phone: cust?.phones[0] ?? clean(r.customerPhone1), nickname: cust?.nickname ?? clean(r.customerNickname) },
    guarantorId: guar ? customerId.get(r.guarantorId) : null,
    guarantor: guar ? { fullName: guar.fullName, phone: guar.phones[0] ?? null, nickname: guar.nickname } : null,
    productId: linkedProduct,
    product: { name: soldName, category: clean(r.productCategory), model: clean(r.productModel), serialNumber: clean(r.productSerialNumber), description: clean(r.productDescription), legacyProductId: r.productId },
    plan: { total, downPayment: down, installmentAmount: inst, periods: period, remaining, startDate: date(r.startDate), endDate: date(r.endDate), collectionDate: date(r.collectionDate), dueDate: date(r.dueDate) },
    staff: {
      salesperson: r.salespersonId ? { legacyId: r.salespersonId, name: clean(r.salespersonFullName) } : null,
      inspector: r.inspectorId ? { legacyId: r.inspectorId, name: clean(r.inspectorFullName) } : null,
      collector: r.collectorId ? { legacyId: r.collectorId, name: clean(r.collectorFullName) } : null,
    },
    notes: clean(r.notes), dataIssues: issues,
    createdAt: date(r.createdAt) ?? now, updatedAt: date(r.updatedAt) ?? now,
  };
});

// ---------- report ----------
console.log("\ntransformed:", { branches: branches.length, products: products.length, customers: customers.length, contracts: contracts.length });
console.log("data issues (จำนวนสัญญา):", issueCount);
console.log("contracts linked to stock product:", contracts.filter((c) => c.productId).length, "/", contracts.length);
console.log("contracts with no issues:", contracts.filter((c) => !c.dataIssues.length).length);
const dupNo = contracts.length - new Set(contracts.map((c) => c.contractNumber)).size;
console.log("duplicate contractNumber:", dupNo);

if (!WRITE) {
  console.log("\nDRY-RUN เสร็จ — ไม่ได้เขียนอะไร (ใส่ --write เพื่อเขียนจริง)");
  process.exit(0);
}

// ---------- load ----------
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);

async function load(name, docs) {
  const col = db.collection(name);
  for (let i = 0; i < docs.length; i += BATCH) {
    const ops = docs.slice(i, i + BATCH).map(({ _id, ...doc }) => ({
      updateOne: { filter: { legacyId: doc.legacyId }, update: { $set: doc, $setOnInsert: { _id } }, upsert: true },
    }));
    await col.bulkWrite(ops, { ordered: false });
  }
  console.log(`  ${name}: ${docs.length} upserted`);
}

// legacyId unique ก่อน เพื่อให้ upsert ทำงานได้เร็วและกันซ้ำ
for (const n of ["branches", "products", "customers", "contracts"]) await db.collection(n).createIndex({ legacyId: 1 }, { unique: true });
await load("branches", branches);
await load("products", products);
await load("customers", customers);
await load("contracts", contracts);

console.log("\ncreating indexes...");
await db.collection("branches").createIndex({ name: 1 });
await db.collection("products").createIndexes([
  { key: { nameKey: 1 } },
  { key: { branchId: 1, status: 1, name: 1 } },
  { key: { category: 1 } },
]);
await db.collection("customers").createIndexes([
  { key: { idCard: 1 }, unique: true, partialFilterExpression: { idCard: { $type: "string" } } },
  { key: { code: 1 }, sparse: true },
  { key: { fullName: 1 } },
  { key: { phones: 1 } },
  { key: { branchId: 1, status: 1 } },
]);
await db.collection("contracts").createIndexes([
  { key: { contractNumber: 1 }, unique: true },
  { key: { branchId: 1, status: 1, contractDate: -1 } }, // หน้ารายการหลัก: กรองสาขา+สถานะ เรียงล่าสุด
  { key: { status: 1, contractDate: -1 } },
  { key: { customerId: 1 } },
  { key: { guarantorId: 1 }, sparse: true },
  { key: { productId: 1 }, sparse: true },
  { key: { "customer.fullName": 1 } }, // ค้นหาชื่อลูกค้า (prefix)
  { key: { "customer.phone": 1 } },
  { key: { "staff.collector.legacyId": 1, status: 1 } },
  { key: { "plan.dueDate": 1, status: 1 } }, // ติดตามค่างวดถึงกำหนด
  { key: { dataIssues: 1 }, sparse: true },
]);

console.log("\nverify:");
for (const n of ["branches", "products", "customers", "contracts"]) console.log(" ", n, await db.collection(n).countDocuments());
const agg = await db.collection("contracts").aggregate([{ $group: { _id: "$status", n: { $sum: 1 }, total: { $sum: "$plan.total" }, remaining: { $sum: "$plan.remaining" } } }]).toArray();
console.log("  by status:", agg);
await client.close();
