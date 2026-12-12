const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** ค้นหาแบบ "มีคำนี้อยู่" ไม่สนตัวพิมพ์ และช่องว่างจะตรงกับกี่ตัวก็ได้ (รวมไม่มีช่องว่าง/ช่องว่างซ้อน) */
export const flexRe = (s: string) => new RegExp(escapeRe(s.trim()).replace(/\s+/g, "\\s*"), "i");

const TITLE = /^(นางสาว|นาย|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|คุณ)\s*/;
/** ตัดคำนำหน้าชื่อหน้าคำค้น (ชื่อในสัญญาไม่มีคำนำหน้า) — คืนค่าเดิมถ้าตัดแล้วว่าง */
export const stripTitle = (s: string) => s.replace(TITLE, "").trim() || s;

const ADDR_PREFIX = /^(ตำบล|อำเภอ|จังหวัด|หมู่ที่|หมู่|ถนน|ต\.|อ\.|จ\.|ม\.|ถ\.)\s*/;
const piece = (path: string) => ({ $ifNull: [`$${path}`, ""] });
/** ที่อยู่ของลูกค้าต่อเป็นข้อความเดียว (ใช้กับ $expr) */
const addressText = {
  $concat: ["line", "moo", "road", "subdistrict", "district", "province"].flatMap((k, i) => (i ? [" ", piece(`address.${k}`)] : [piece(`address.${k}`)])),
};

/**
 * ค้นหาที่อยู่: แยกคำค้นเป็นหลายคำ (ตัด ต./อ./จ./หมู่/ถนน ออก) ทุกคำต้องอยู่ในที่อยู่ ลำดับอะไรก็ได้
 * เช่น "เขาล้าน ทับสะแก", "ต.เขาล้าน อ.ทับสะแก", "26 หมู่ 8 ประจวบ"
 * คืน filter สำหรับ collection customers หรือ null ถ้าไม่มีคำที่ใช้ค้นได้
 */
export function addressFilter(q: string): Record<string, unknown> | null {
  const tokens = q.trim().split(/\s+/).map((t) => t.replace(ADDR_PREFIX, "")).filter(Boolean).slice(0, 6);
  if (!tokens.length) return null;
  return { $and: tokens.map((t) => ({ $expr: { $regexMatch: { input: addressText, regex: escapeRe(t) } } })) };
}
