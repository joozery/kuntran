import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser, ADMIN_ONLY } from "./auth";
import { redirect } from "next/navigation";
import type { Role, User } from "@/data/users";

export type UserDoc = {
  username: string; name: string; email: string | null; phone: string | null; role: Role; active: boolean;
  passwordHash: string; lastLoginAt: Date | null; failedLogins: number; lockedUntil: Date | null; createdAt: Date; updatedAt: Date;
};

const fmt = (d: Date | null | undefined) =>
  d ? d.toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }) : "ยังไม่เคยเข้าสู่ระบบ";

/** รายชื่อผู้ใช้ (เฉพาะผู้ดูแลระบบ) — ไม่ส่ง passwordHash ออกไป */
export async function listUsers(): Promise<{ users: User[]; meId: string }> {
  await connection();
  const me = await requirePageUser();
  if (!(ADMIN_ONLY as readonly string[]).includes(me.role)) redirect("/dashboard");
  const docs = await (await getDb()).collection<UserDoc>("users").find({}, { projection: { passwordHash: 0 } }).sort({ createdAt: 1 }).toArray();
  return {
    meId: me.id,
    users: docs.map((d) => ({
      id: String(d._id), name: d.name, username: d.username, email: d.email ?? "", phone: d.phone ?? "", role: d.role, active: d.active, lastLogin: fmt(d.lastLoginAt),
    })),
  };
}
