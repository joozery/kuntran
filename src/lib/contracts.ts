import type { Filter, ObjectId } from "mongodb";
import { connection } from "next/server";
import { requirePageUser } from "./auth";
import { getDb } from "./mongodb";
import { escapeRe } from "./search";

export type ContractStatus = "active" | "completed" | "closed";
export const STATUSES: ContractStatus[] = ["active", "completed", "closed"];
export const PAGE_SIZE = 20;
/** completed = จบโดยยังผ่อนไม่ครบ (ส่วนใหญ่คือรับคืนสินค้า), closed = จ่ายครบแล้ว — ใช้คำเดียวกับหน้าจัดการสถานะ */
export const STATUS_LABEL: Record<ContractStatus, string> = { active: "กำลังผ่อน", completed: "เสร็จสิ้น", closed: "เสร็จสิ้นครบ" };
/** ชื่อสถานะที่แสดงต่อสัญญา: สัญญาที่จบเพราะรับคืน ให้บอกว่ารับคืนสินค้า */
export const contractStatusText = (status: ContractStatus, tracking?: CollectionStatus | null) =>
  status === "completed" && tracking === "returned" ? COLLECTION_LABEL.returned : (STATUS_LABEL[status] ?? status);

export { COLLECTION_LABEL, STATUS_PANEL_LABEL, type CollectionStatus } from "./contract-labels";
import { COLLECTION_LABEL, type CollectionStatus } from "./contract-labels";

type Staff = { legacyId: number; name: string | null } | null;

export type ContractDoc = {
  legacyId: number;
  productId?: import("mongodb").ObjectId | null;
  customerId?: import("mongodb").ObjectId | null;
  guarantorId?: import("mongodb").ObjectId | null;
  contractNumber: string;
  contractDate: Date | null;
  status: ContractStatus;
  line: string | null;
  notes: string | null;
  customer: { fullName: string | null; phone: string | null; nickname: string | null };
  guarantor: { fullName: string | null; phone: string | null } | null;
  product: { name: string | null; category: string | null; model: string | null; serialNumber: string | null; price?: number | null };
  plan: {
    total: number | null; downPayment: number | null; remaining: number | null; installmentAmount: number | null; periods: number | null;
    startDate: Date | null; endDate: Date | null; collectionDate?: Date | null; dueDate?: Date | null; collectDay?: number | null;
  };
  staff: { salesperson: Staff; inspector: Staff; collector: Staff };
  ledger?: { paidTotal: number; paidCount: number; pendingCount: number; installmentCount: number; balanceCalc: number; lastPaidAt: Date | null; nextDueAt: Date | null };
  dataIssues: string[];
  collectionStatus?: CollectionStatus;
  /** ส่วนลด — หักจากยอดคงเหลือ (at = วันที่ให้ส่วนลด) */
  discount?: { enabled: boolean; amount: number | null; at?: Date | null } | null;
  /** วันที่ปิดสัญญาในระบบนี้ (สัญญาที่ปิดจากระบบเดิมไม่มี ใช้วันที่รับเงินล่าสุดแทน) */
  closedAt?: Date | null;
  /** วันที่ไปรับของคืน (กรอกจากหน้าจัดการสถานะ) */
  returnedAt?: Date | null;
  deletedAt?: Date | null;
};

export type ContractRow = {
  id: number;
  contractNumber: string;
  contractDate: string | null;
  status: ContractStatus; collectionStatus: CollectionStatus | null;
  customerName: string;
  phone: string | null;
  productName: string;
  total: number;
  remaining: number;
  installmentAmount: number;
  periods: number;
  line: string | null;
  paidCount: number;
  installmentCount: number;
  salesperson: string | null;
  inspector: string | null;
  hasIssues: boolean;
};


/** ซ่อนสัญญาที่ถูกลบ (soft delete) */
const notDeleted: Filter<ContractDoc> = { deletedAt: null };

/** ค้นหาแบบ "ขึ้นต้นด้วย" เพื่อให้ใช้ index ได้ (เลขสัญญา / ชื่อลูกค้า / เบอร์โทร) */
function searchFilter(q: string): Filter<ContractDoc> {
  if (!q) return notDeleted;
  const re = new RegExp("^" + escapeRe(q));
  return {
    ...notDeleted,
    $or: [
      { contractNumber: new RegExp("^" + escapeRe(q.toUpperCase())) },
      { "customer.fullName": re },
      { "customer.phone": re },
    ],
  };
}

export async function listContracts(opts: { q: string; status?: ContractStatus; page: number }) {
  await connection(); // อ่าน DB ตอน request เท่านั้น (ไม่ให้ prerender เรียก new Date() ของ driver)
  await requirePageUser();
  const db = await getDb();
  const col = db.collection<ContractDoc>("contracts");
  const base = searchFilter(opts.q);
  const filter: Filter<ContractDoc> = opts.status ? { ...base, status: opts.status } : base;

  const [docs, total, byStatus] = await Promise.all([
    col
      .find(filter, {
        projection: { customer: 1, "product.name": 1, plan: 1, contractNumber: 1, contractDate: 1, status: 1, legacyId: 1, dataIssues: 1, line: 1, staff: 1, "ledger.paidCount": 1, "ledger.installmentCount": 1 },
      })
      .sort({ contractDate: -1, _id: -1 })
      .skip((opts.page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .toArray(),
    col.countDocuments(filter),
    col.aggregate<{ _id: ContractStatus; n: number }>([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]).toArray(),
  ]);

  const rows: ContractRow[] = docs.map((d) => ({
    id: d.legacyId,
    contractNumber: d.contractNumber,
    contractDate: d.contractDate ? d.contractDate.toISOString() : null,
    status: d.status,
    collectionStatus: d.collectionStatus ?? null,
    customerName: d.customer?.fullName ?? "-",
    phone: d.customer?.phone ?? null,
    productName: d.product?.name ?? "-",
    total: d.plan?.total ?? 0,
    remaining: d.plan?.remaining ?? 0,
    installmentAmount: d.plan?.installmentAmount ?? 0,
    periods: d.plan?.periods ?? 0,
    line: d.line ?? null,
    paidCount: d.ledger?.paidCount ?? 0,
    installmentCount: d.ledger?.installmentCount ?? 0,
    salesperson: d.staff?.salesperson?.name ?? null,
    inspector: d.staff?.inspector?.name ?? null,
    hasIssues: (d.dataIssues?.length ?? 0) > 0,
  }));

  const counts = { active: 0, completed: 0, closed: 0 } as Record<ContractStatus, number>;
  for (const s of byStatus) counts[s._id] = s.n;
  return { rows, total, counts, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getContract(id: number) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const found = await db.collection<ContractDoc>("contracts").findOne({ legacyId: id, ...notDeleted }, { projection: {} });
  if (!found) return null;
  const { _id, ...doc } = found;
  const payments = await db
    .collection<{ contractId: ObjectId; legacyId: number; seq: number; amount: number; status: "paid" | "pending"; dueDate: Date | null; paidAt: Date | null; receiptNumber: string | null; slipId?: string | null; notes?: string | null }>("payments")
    .find({ contractId: _id }, { projection: { _id: 0, legacyId: 1, seq: 1, amount: 1, status: 1, dueDate: 1, paidAt: 1, receiptNumber: 1, slipId: 1, notes: 1 } })
    .sort({ seq: 1 })
    .toArray();
  return { doc, payments };
}
