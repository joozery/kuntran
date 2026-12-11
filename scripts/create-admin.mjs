// สร้างบัญชีผู้ดูแลระบบคนแรก (หรือรีเซ็ตรหัสผ่านของ username ที่มีอยู่)
//   [ADMIN_PASSWORD=รหัส] node --env-file=.env.local scripts/create-admin.mjs [username] [ชื่อ-สกุล]
// รหัสผ่านสุ่มจะแสดงครั้งเดียวตอนท้าย — เปลี่ยนทันทีหลังล็อกอิน
import { MongoClient } from "mongodb";
import { randomBytes } from "node:crypto";
import { hashPassword } from "../src/lib/password.ts";

const username = (process.argv[2] ?? "admin").toLowerCase();
const name = process.argv[3] ?? "ผู้ดูแลระบบ";
// ตั้งรหัสเองด้วย ADMIN_PASSWORD=... ถ้าไม่ระบุจะสุ่มให้
const password = process.env.ADMIN_PASSWORD ?? randomBytes(12).toString("base64url");

const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const users = client.db(process.env.MONGODB_DB).collection("users");
await users.createIndex({ username: 1 }, { unique: true });
await users.createIndex({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: "string" } } });
const now = new Date();
const r = await users.updateOne(
  { username },
  { $set: { passwordHash: await hashPassword(password), active: true, role: "ผู้ดูแลระบบ", failedLogins: 0, lockedUntil: null, updatedAt: now },
    $setOnInsert: { username, name, email: null, phone: null, lastLoginAt: null, createdAt: now } },
  { upsert: true },
);
console.log(r.upsertedCount ? "สร้างผู้ดูแลระบบใหม่แล้ว" : "รีเซ็ตรหัสผ่านผู้ใช้เดิมแล้ว");
console.log(`username: ${username}\npassword: ${password}`);
await client.close();
