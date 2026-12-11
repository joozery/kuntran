"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/mongodb";
import { verifyPassword } from "@/lib/password";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "@/lib/session-token";

const MAX_FAILS = 5;
const LOCK_MINUTES = 10;
const GENERIC = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";

export type LoginState = { error?: string } | undefined;

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase().slice(0, 50);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  const next = String(formData.get("next") ?? "");
  if (!username || !password) return { error: "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน" };

  const users = (await getDb()).collection("users");
  const u = await users.findOne({ username });

  if (u?.lockedUntil && u.lockedUntil > new Date()) {
    return { error: `ลองผิดหลายครั้งเกินไป บัญชีถูกล็อกชั่วคราว ลองใหม่ภายหลัง ${LOCK_MINUTES} นาที` };
  }
  const ok = await verifyPassword(password, u?.passwordHash); // ทำงานเสมอแม้ไม่พบผู้ใช้ เพื่อเวลาตอบใกล้เคียงกัน
  if (!u || !ok || !u.active) {
    if (u) {
      const fails = (u.failedLogins ?? 0) + 1;
      await users.updateOne({ _id: u._id }, fails >= MAX_FAILS ? { $set: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } } : { $set: { failedLogins: fails } });
    }
    return { error: u && ok && !u.active ? "บัญชีนี้ถูกปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ" : GENERIC };
  }

  await users.updateOne({ _id: u._id }, { $set: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  (await cookies()).set(SESSION_COOKIE, signSession(String(u._id)), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_TTL_SECONDS,
  });
  // อนุญาตเฉพาะ path ภายในเว็บเรา กัน open redirect
  redirect(next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : "/dashboard");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
