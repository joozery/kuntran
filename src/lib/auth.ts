import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import { SESSION_COOKIE, verifySession } from "./session-token";
import type { Role } from "@/data/users";

export type SessionUser = { id: string; name: string; username: string; role: Role };

/** ผู้ใช้ปัจจุบันจาก cookie + ตรวจใน DB ว่ายังเปิดใช้งานอยู่ (cache ต่อ 1 request) */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  await connection(); // ตรวจ session (ใช้เวลาปัจจุบัน) ตอน request จริงเท่านั้น ไม่ให้ prerender เรียก Date.now()
  const s = verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s || !ObjectId.isValid(s.uid)) return null;
  const u = await (await getDb()).collection("users").findOne({ _id: new ObjectId(s.uid), active: true }, { projection: { name: 1, username: 1, role: 1 } });
  return u ? { id: String(u._id), name: u.name, username: u.username, role: u.role } : null;
});

/** สำหรับหน้า/Server Component: ไม่ล็อกอินให้เด้งไป /login */
export async function requirePageUser() {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

/** สำหรับ Server Action: โยน error ธรรมดา (ไม่ใช้ redirect เพื่อไม่ถูก try/catch กลืน) */
export async function requireUser(roles?: readonly Role[]) {
  const u = await getCurrentUser();
  if (!u) throw new Error("กรุณาเข้าสู่ระบบใหม่");
  if (roles && !roles.includes(u.role)) throw new Error("คุณไม่มีสิทธิ์ทำรายการนี้");
  return u;
}

export const ADMIN_ONLY = ["ผู้ดูแลระบบ"] as const satisfies readonly Role[];
export const MANAGERS = ["ผู้ดูแลระบบ", "ผู้จัดการสาขา"] as const satisfies readonly Role[];
