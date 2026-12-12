const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** ค้นหาแบบ "มีคำนี้อยู่" ไม่สนตัวพิมพ์ และช่องว่างจะตรงกับกี่ตัวก็ได้ (รวมไม่มีช่องว่าง/ช่องว่างซ้อน) */
export const flexRe = (s: string) => new RegExp(escapeRe(s.trim()).replace(/\s+/g, "\\s*"), "i");

const TITLE = /^(นางสาว|นาย|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|คุณ)\s*/;
/** ตัดคำนำหน้าชื่อหน้าคำค้น (ชื่อในสัญญาไม่มีคำนำหน้า) — คืนค่าเดิมถ้าตัดแล้วว่าง */
export const stripTitle = (s: string) => s.replace(TITLE, "").trim() || s;
