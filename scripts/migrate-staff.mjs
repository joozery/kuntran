// ย้ายพนักงานจากระบบเดิม (employees + checkers) เข้า Mongo คอลเลกชัน `staff`
// ใช้: node --env-file=.env.local scripts/migrate-staff.mjs [--write]   (ค่าเริ่มต้น = dry-run)
// legacyId ของ employees และ checkers เป็นคนละชุดกัน จึงเก็บ source แยก และใช้ (source, legacyId) เป็น key
import { MongoClient } from "mongodb";

const write = process.argv.includes("--write");
const API = process.env.LEGACY_API;
const get = async (p) => {
  const out = [];
  for (let page = 1; page < 20; page++) {
    const r = await fetch(`${API}${p}${p.includes("?") ? "&" : "?"}page=${page}&limit=200`);
    const j = await r.json();
    out.push(...(j.data ?? []));
    if (!j.pagination?.hasNextPage) break;
  }
  return out;
};

const [employees, checkers] = await Promise.all([get("/employees"), get("/checkers")]);
const kindOf = (e) => (e.position === "collector" ? "collector" : "sales");
const docs = [
  ...employees.map((e) => ({ source: "employee", kind: kindOf(e), position: e.position ?? null, e })),
  ...checkers.map((e) => ({ source: "checker", kind: "checker", position: "checker", e })),
].map(({ source, kind, position, e }) => ({
  source, kind, position, legacyId: e.id,
  name: (e.name ?? "").trim(), surname: (e.surname ?? "").trim(),
  fullName: (e.fullName ?? `${e.name ?? ""} ${e.surname ?? ""}`).trim(),
  phone: e.phone ?? null, email: e.email ?? null,
  active: (e.status ?? "active") === "active",
  legacyBranchId: e.branchId ?? null,
  createdAt: e.createdAt ? new Date(e.createdAt) : new Date(),
}));

const count = (k) => docs.filter((d) => d.kind === k).length;
console.log(`employees ${employees.length}, checkers ${checkers.length} → sales ${count("sales")}, collector ${count("collector")}, checker ${count("checker")}`);
if (!write) { console.log("dry-run (ใส่ --write เพื่อบันทึก)"); process.exit(0); }

const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);
const branch = await db.collection("branches").findOne({ legacyId: 1 });
await db.collection("staff").createIndex({ source: 1, legacyId: 1 }, { unique: true });
await db.collection("staff").createIndex({ kind: 1, active: 1 });
const res = await db.collection("staff").bulkWrite(docs.map((d) => ({
  updateOne: {
    filter: { source: d.source, legacyId: d.legacyId },
    update: { $set: { ...d, branchId: branch?._id ?? null, deletedAt: null }, $setOnInsert: { migratedAt: new Date() } },
    upsert: true,
  },
})));
console.log(`upserted ${res.upsertedCount}, modified ${res.modifiedCount}; total staff = ${await db.collection("staff").countDocuments()}`);
await client.close();
