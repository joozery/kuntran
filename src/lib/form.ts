import { bangkokDate, daysInMonth } from "./ledger";

/** ผลลัพธ์มาตรฐานของ Server Action */
export type ActionResult<T = unknown> = ({ ok: true } & T) | { ok: false; error: string };
export const actionError = (e: unknown, fallback = "เกิดข้อผิดพลาด"): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : fallback });

/** ข้อความจากฟอร์ม: ตัดช่องว่างหัวท้าย จำกัดความยาว ว่าง = null */
export const text = (v: FormDataEntryValue | null, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "") || null;

/** จำนวนเงินจากฟอร์ม (ทศนิยม 2 ตำแหน่ง ไม่ติดลบ) — ใช้ไม่ได้ = null */
export const money = (v: FormDataEntryValue | null) => {
  const n = Number(typeof v === "string" ? v.replace(/,/g, "") : NaN);
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? Math.round(n * 100) / 100 : null;
};

/** วันที่จากช่อง type=date (เวลาไทย) — ว่าง = null, ผิดรูปแบบ = throw */
export function formDate(v: FormDataEntryValue | null, label: string) {
  const ds = text(v, 10);
  if (!ds) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ds);
  const [y, mo, d] = m ? [Number(m[1]), Number(m[2]) - 1, Number(m[3])] : [0, 0, 0];
  if (!m || y < 2000 || y > 2100 || mo < 0 || mo > 11 || d < 1 || d > daysInMonth(y, mo)) throw new Error(`${label}ไม่ถูกต้อง`);
  return bangkokDate(y, mo, d);
}
