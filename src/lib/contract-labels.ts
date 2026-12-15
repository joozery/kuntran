import type { ContractStatus } from "./contracts";

/** สถานะการติดตาม (แยกจากสถานะสัญญา) — ข้อมูลเดิมไม่มี จึงถือว่า "ปกติ" */
export type CollectionStatus = "normal" | "urgent" | "returned";
export const COLLECTION_LABEL: Record<CollectionStatus, string> = { normal: "ปกติ", urgent: "เร่งรัด", returned: "รับคืนสินค้า" };
/** ชื่อสถานะสัญญาตามหน้าจัดการสถานะ (ค่าในระบบคือ active / completed / closed) */
export const STATUS_PANEL_LABEL: Record<ContractStatus, string> = { active: "กำลังผ่อนชำระ", completed: "เสร็จสิ้น", closed: "เสร็จสิ้นครบ" };
