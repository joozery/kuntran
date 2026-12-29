import type { ReportStatus } from "@/lib/checker-cards";
import type { CollectionStatus } from "@/lib/contract-labels";
import type { ContractStatus } from "@/lib/contracts";

export const num = (n: number) => n.toLocaleString("en-US");
/** วัน/เดือน/ปี พ.ศ. เช่น 3/12/2569 (เวลาไทย) */
export const dmy = (d: Date | null) => { if (!d) return "-"; const t = new Date(d.getTime() + 7 * 3600_000); return `${t.getUTCDate()}/${t.getUTCMonth() + 1}/${t.getUTCFullYear() + 543}`; };
export const STATUS_LABEL: Record<ReportStatus, string> = { paid: "ชำระแล้ว", pending: "รอชำระ", overdue: "เกินกำหนด", upcoming: "ยังไม่ถึงนัด", returned: "รับคืน" };
export const STATUS_TONE: Record<ReportStatus, string> = { paid: "bg-brand-soft text-emerald-800", pending: "bg-canvas text-muted", overdue: "bg-red-100 text-red-700", upcoming: "bg-blue-50 text-blue-700", returned: "bg-orange-100 text-orange-800" };
export const CONTRACT_TONE: Record<ContractStatus, string> = { active: "bg-canvas text-ink/70", completed: "bg-sky-50 text-sky-700", closed: "bg-yellow-200 text-ink" };
export const TRACKING_TONE: Record<CollectionStatus, string> = { normal: "bg-canvas text-muted", urgent: "bg-red-100 text-red-700", returned: "bg-orange-100 text-orange-800" };
