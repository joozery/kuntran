// รวมลูกค้าที่เป็นคนเดียวกันแต่ถูกสร้างซ้ำหลายรายการ (ระบบเดิมสร้างลูกค้าใหม่ทุกครั้งที่ทำสัญญา / ผู้ค้ำกลายเป็นผู้ซื้อ)
// ใช้: node --env-file=.env.local scripts/merge-customers.mjs          (ดูตัวอย่าง ไม่แก้ข้อมูล)
//      node --env-file=.env.local scripts/merge-customers.mjs --write  (สำรองข้อมูลแล้วรวมจริง)
//
// กติกา: ชื่อ-นามสกุลตรงกันทุกตัวอักษร และมี "หลักฐาน" อย่างน้อย 1 อย่างว่าเป็นคนเดียวกัน
//   - เลขบัตรเดียวกัน (ไม่เกิดเพราะ unique) / เบอร์โทรตรงกัน / ที่อยู่ (เลขที่+หมู่+ตำบล+อำเภอ) ตรงกัน
// ไม่รวมถ้า: เลขบัตรคนละเลข / อายุห่างกันเกิน 12 ปี (คนละคน) หรือไม่มีหลักฐานเลย (เก็บไว้ให้คนตัดสินเอง)
// คำนำหน้าไม่ตรงกัน (นาย/นางสาว) ไม่ถือว่าขัดกัน เพราะเป็นข้อมูลที่พิมพ์ผิดบ่อยในระบบเดิม
import { MongoClient } from "mongodb";
import fs from "node:fs";

const WRITE = process.argv.includes("--write");
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);
const cu = db.collection("customers"), ct = db.collection("contracts");

const nm = (s) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const digits = (s) => (s ?? "").replace(/\D/g, "");
const addrKey = (a) => (a?.line && a?.subdistrict ? [a.line, a.moo, a.subdistrict, a.district].map(nm).join("|") : null);

const all = await cu.find({ deletedAt: null }).toArray();
const useCount = new Map();
for (const f of ["customerId", "guarantorId"])
  for (const r of await ct.aggregate([{ $match: { deletedAt: null, [f]: { $ne: null } } }, { $group: { _id: `$${f}`, n: { $sum: 1 } } }]).toArray())
    useCount.set(String(r._id), (useCount.get(String(r._id)) ?? 0) + r.n);

const byName = new Map();
for (const c of all) { const k = nm(c.fullName); if (k) (byName.get(k) ?? byName.set(k, []).get(k)).push(c); }

const clusters = []; const skipped = { noEvidence: 0, conflictingIdCard: 0, conflictingAge: 0 };
for (const group of byName.values()) {
  if (group.length < 2) continue;
  // union-find ตามหลักฐาน
  const p = group.map((_, i) => i);
  const find = (i) => (p[i] === i ? i : (p[i] = find(p[i])));
  const link = (i, j) => { p[find(i)] = find(j); };
  const seen = new Map();
  group.forEach((c, i) => {
    const keys = [...(c.phones ?? []).map((x) => "p:" + digits(x)).filter((x) => x.length > 4), addrKey(c.address) && "a:" + addrKey(c.address)].filter(Boolean);
    for (const k of keys) { if (seen.has(k)) link(i, seen.get(k)); else seen.set(k, i); }
  });
  const parts = new Map();
  group.forEach((c, i) => (parts.get(find(i)) ?? parts.set(find(i), []).get(find(i))).push(c));
  for (const members of parts.values()) {
    if (members.length < 2) { skipped.noEvidence++; continue; }
    const cards = new Set(members.map((m) => m.idCard).filter(Boolean));
    if (cards.size > 1) { skipped.conflictingIdCard++; continue; }
    const ages = members.map((m) => m.age).filter((a) => Number.isFinite(a));
    if (ages.length > 1 && Math.max(...ages) - Math.min(...ages) > 12) { skipped.conflictingAge++; continue; }
    // ตัวหลัก: มีเลขบัตร > ใช้ในสัญญามากสุด > legacyId น้อยสุด (เก่าสุด)
    members.sort((a, b) => Number(!!b.idCard) - Number(!!a.idCard) || (useCount.get(String(b._id)) ?? 0) - (useCount.get(String(a._id)) ?? 0) || a.legacyId - b.legacyId);
    clusters.push({ primary: members[0], dups: members.slice(1) });
  }
}

const dupIds = clusters.flatMap((c) => c.dups.map((d) => d._id));
const affected = await ct.countDocuments({ deletedAt: null, $or: [{ customerId: { $in: dupIds } }, { guarantorId: { $in: dupIds } }] });
console.log(`mode: ${WRITE ? "WRITE" : "DRY-RUN"}`);
console.log({ customers: all.length, mergeGroups: clusters.length, recordsToRemove: dupIds.length, afterMerge: all.length - dupIds.length, contractsToRepoint: affected, leftAlone: skipped });
for (const c of clusters.slice(0, 6)) console.log(" ", c.primary.fullName, "← keep", c.primary.legacyId, "| remove", c.dups.map((d) => d.legacyId).join(","));

if (!WRITE) { await client.close(); process.exit(0); }

// ---- สำรองก่อนแก้ ----
fs.mkdirSync("backups", { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const file = `backups/merge-customers-${stamp}.json`;
const contractsBefore = await ct.find({ $or: [{ customerId: { $in: dupIds } }, { guarantorId: { $in: dupIds } }] }, { projection: { _id: 1, customerId: 1, guarantorId: 1 } }).toArray();
fs.writeFileSync(file, JSON.stringify({ clusters: clusters.map((c) => ({ primary: c.primary, dups: c.dups })), contractsBefore }), { mode: 0o600 });
console.log("backup →", file);

const now = new Date();
let repointed = 0;
for (const { primary, dups } of clusters) {
  const ids = dups.map((d) => d._id);
  const set = {};
  const phones = [...new Set([...(primary.phones ?? []), ...dups.flatMap((d) => d.phones ?? [])])];
  if (phones.length !== (primary.phones ?? []).length) set.phones = phones;
  for (const f of ["idCard", "nickname", "age", "email", "title", "code"]) {
    if (primary[f] == null) { const v = dups.map((d) => d[f]).find((x) => x != null); if (v != null) set[f] = v; }
  }
  const addr = { ...(primary.address ?? {}) };
  for (const k of ["line", "moo", "road", "subdistrict", "district", "province"]) if (!addr[k]) { const v = dups.map((d) => d.address?.[k]).find(Boolean); if (v) addr[k] = v; }
  set.address = addr; set.updatedAt = now;
  await cu.updateOne({ _id: primary._id }, { $set: set, $addToSet: { mergedFromLegacyIds: { $each: dups.map((d) => d.legacyId) } } });
  const r1 = await ct.updateMany({ customerId: { $in: ids } }, { $set: { customerId: primary._id } });
  const r2 = await ct.updateMany({ guarantorId: { $in: ids } }, { $set: { guarantorId: primary._id } });
  repointed += r1.modifiedCount + r2.modifiedCount;
  await cu.updateMany({ _id: { $in: ids } }, { $set: { deletedAt: now, mergedInto: primary._id, updatedAt: now } });
}
console.log("done. contracts repointed:", repointed);
await client.close();
