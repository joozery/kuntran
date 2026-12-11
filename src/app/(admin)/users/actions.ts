"use server";

import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/mongodb";
import { ADMIN_ONLY, requireUser } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { roles, type Role } from "@/data/users";
import type { UserDoc } from "@/lib/users";

export type UserInput = { name: string; username: string; email: string; phone: string; role: string; active: boolean; password?: string };
type Result = { ok: true } | { ok: false; error: string };

const fail = (e: unknown): Result => ({ ok: false, error: e instanceof Error ? e.message : "เกิดข้อผิดพลาด" });
const col = async () => (await getDb()).collection<UserDoc>("users");
const oid = (id: string) => { if (!ObjectId.isValid(id)) throw new Error("ไม่พบผู้ใช้"); return new ObjectId(id); };

function validate(d: UserInput, creating: boolean) {
  const name = d.name.trim().slice(0, 100), username = d.username.trim().toLowerCase();
  if (!name) throw new Error("กรุณากรอกชื่อ-สกุล");
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new Error("ชื่อผู้ใช้ต้องเป็น a-z 0-9 . _ - ความยาว 3–30 ตัวอักษร");
  if (!(roles as readonly string[]).includes(d.role)) throw new Error("บทบาทไม่ถูกต้อง");
  const email = d.email.trim().toLowerCase() || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("อีเมลไม่ถูกต้อง");
  if ((creating || d.password) && (d.password ?? "").length < 8) throw new Error("รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร");
  if ((d.password ?? "").length > 200) throw new Error("รหัสผ่านยาวเกินไป");
  return { name, username, email, phone: d.phone.trim().slice(0, 30) || null, role: d.role as Role, active: !!d.active };
}

/** กันไม่ให้ระบบเหลือผู้ดูแลที่ใช้งานได้ 0 คน */
async function assertAnotherAdmin(excludeId: ObjectId) {
  const n = await (await col()).countDocuments({ _id: { $ne: excludeId }, role: "ผู้ดูแลระบบ", active: true });
  if (n === 0) throw new Error("ต้องมีผู้ดูแลระบบที่เปิดใช้งานอย่างน้อย 1 คน");
}

export async function createUser(input: UserInput): Promise<Result> {
  try {
    await requireUser(ADMIN_ONLY);
    const v = validate(input, true);
    const now = new Date();
    await (await col()).insertOne({ ...v, passwordHash: await hashPassword(input.password!), lastLoginAt: null, failedLogins: 0, lockedUntil: null, createdAt: now, updatedAt: now } as UserDoc);
    revalidatePath("/users");
    return { ok: true };
  } catch (e) {
    return (e as { code?: number })?.code === 11000 ? { ok: false, error: "ชื่อผู้ใช้หรืออีเมลนี้มีอยู่แล้ว" } : fail(e);
  }
}

export async function updateUser(id: string, input: UserInput): Promise<Result> {
  try {
    const me = await requireUser(ADMIN_ONLY);
    const _id = oid(id), v = validate(input, false);
    if (me.id === id && (!v.active || v.role !== "ผู้ดูแลระบบ")) throw new Error("ไม่สามารถปิดบัญชีหรือลดสิทธิ์ของตัวเองได้");
    const cur = await (await col()).findOne({ _id });
    if (!cur) throw new Error("ไม่พบผู้ใช้");
    if (cur.role === "ผู้ดูแลระบบ" && (!v.active || v.role !== "ผู้ดูแลระบบ")) await assertAnotherAdmin(_id);
    const set: Partial<UserDoc> = { ...v, updatedAt: new Date() };
    if (input.password) { set.passwordHash = await hashPassword(input.password); set.failedLogins = 0; set.lockedUntil = null; }
    await (await col()).updateOne({ _id }, { $set: set });
    revalidatePath("/users");
    return { ok: true };
  } catch (e) {
    return (e as { code?: number })?.code === 11000 ? { ok: false, error: "ชื่อผู้ใช้หรืออีเมลนี้มีอยู่แล้ว" } : fail(e);
  }
}

export async function setUserActive(id: string, active: boolean): Promise<Result> {
  try {
    const me = await requireUser(ADMIN_ONLY);
    const _id = oid(id);
    if (me.id === id && !active) throw new Error("ไม่สามารถปิดบัญชีของตัวเองได้");
    const cur = await (await col()).findOne({ _id }, { projection: { role: 1 } });
    if (!cur) throw new Error("ไม่พบผู้ใช้");
    if (!active && cur.role === "ผู้ดูแลระบบ") await assertAnotherAdmin(_id);
    await (await col()).updateOne({ _id }, { $set: { active, updatedAt: new Date() } });
    revalidatePath("/users");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function deleteUser(id: string): Promise<Result> {
  try {
    const me = await requireUser(ADMIN_ONLY);
    const _id = oid(id);
    if (me.id === id) throw new Error("ไม่สามารถลบบัญชีของตัวเองได้");
    const cur = await (await col()).findOne({ _id }, { projection: { role: 1 } });
    if (!cur) throw new Error("ไม่พบผู้ใช้");
    if (cur.role === "ผู้ดูแลระบบ") await assertAnotherAdmin(_id);
    await (await col()).deleteOne({ _id });
    revalidatePath("/users");
    return { ok: true };
  } catch (e) { return fail(e); }
}
