import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "kt_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 ชั่วโมง

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET ต้องตั้งค่าและยาวอย่างน้อย 32 ตัวอักษร");
  return s;
}
const mac = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

/** token = base64url(payload).HMAC — ลงลายเซ็นกันแก้ไข (ไม่ได้เข้ารหัส จึงเก็บแค่ id กับเวลาหมดอายุ) */
export function signSession(uid: string) {
  const data = Buffer.from(JSON.stringify({ uid, exp: Date.now() + SESSION_TTL_SECONDS * 1000 })).toString("base64url");
  return `${data}.${mac(data)}`;
}

export function verifySession(token: string | undefined | null): { uid: string } | null {
  if (!token) return null;
  const [data, sig, extra] = token.split(".");
  if (!data || !sig || extra !== undefined) return null;
  const a = Buffer.from(sig), b = Buffer.from(mac(data));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(data, "base64url").toString());
    return typeof p.uid === "string" && typeof p.exp === "number" && p.exp > Date.now() ? { uid: p.uid } : null;
  } catch {
    return null;
  }
}
