import type { Db, ObjectId } from "mongodb";
import { bangkokDate } from "./ledger";

export type DashboardData = {
  totalCollected: number;
  monthCollected: number;
  /** เทียบช่วงเวลาเดียวกันของเดือนก่อน (เช่น วันที่ 1–11 กับวันที่ 1–11) */
  collectedDelta: number | null;
  newContracts: number;
  newContractsDelta: number | null;
  overdueContracts: number;
  activeContracts: number;
  score: { rate: number | null; due: number; paid: number };
  cashflow: { months: string[]; collected: number[]; overdue: number[]; yearCollected: number; year: number };
  branches: { name: string; value: number }[];
  recent: { id: number; contractNumber: string; customer: string; product: string; branch: string; installment: number; status: "overdue" | "active" | "completed" | "closed" }[];
  statusBreakdown: { key: "normal" | "overdue" | "completed" | "closed"; count: number }[];
  totalContracts: number;
  monthLabel: string;
};

const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const pctDelta = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);

/** สรุปตัวเลขหน้า dashboard จากข้อมูลจริง (เวลาไทย) — ไม่นับสัญญาที่ถูกลบ */
export async function computeDashboard(db: Db, now = new Date()): Promise<DashboardData> {
  const bkk = new Date(now.getTime() + 7 * 3600_000);
  const y = bkk.getUTCFullYear(), m = bkk.getUTCMonth(), d = bkk.getUTCDate();
  const today = bangkokDate(y, m, d);                // 00:00 วันนี้
  const monthStart = bangkokDate(y, m, 1), nextMonth = bangkokDate(y, m + 1, 1);
  const prevStart = bangkokDate(y, m - 1, 1);
  const prevSameDayEnd = new Date(Math.min(prevStart.getTime() + (today.getTime() - monthStart.getTime()) + 86_400_000, monthStart.getTime())); // รวมวันนี้ของเดือนก่อน
  const nowEnd = new Date(today.getTime() + 86_400_000); // สิ้นวันนี้
  const yearStart = bangkokDate(y, 0, 1), nextYear = bangkokDate(y + 1, 0, 1);
  const ninetyAgo = new Date(today.getTime() - 90 * 86_400_000);

  const contracts = db.collection("contracts"), payments = db.collection("payments");
  const live = { deletedAt: null };

  // ไม่ใช้ $lookup (ช้ามากกับรายการชำระหลายหมื่นแถว) — ดึง id สัญญาที่กำลังผ่อน/ที่ถูกลบมาเป็นตัวกรองแทน
  const [activeIds, deletedIds, branchDocs] = await Promise.all([
    // (ชื่อสาขาดึงมาพร้อมกันเลย ไม่ต้องรอรอบใหม่ตอนท้าย)
    contracts.distinct("_id", { ...live, status: "active" }),
    contracts.distinct("_id", { deletedAt: { $ne: null } }),
    db.collection("branches").find({}, { projection: { name: 1 } }).toArray(),
  ]);
  const notDeleted = deletedIds.length ? { contractId: { $nin: deletedIds } } : {};
  const paidSum = async (from: Date, to: Date) =>
    (await payments.aggregate<{ s: number }>([{ $match: { status: "paid", paidAt: { $gte: from, $lt: to }, ...notDeleted } }, { $group: { _id: null, s: { $sum: "$amount" } } }]).toArray())[0]?.s ?? 0;

  const [totalAgg, monthCollected, prevCollected, newC, prevNewC, byStatus, overdueC, scoreAgg, paidByMonth, overdueByMonth, branchAgg, recentDocs] = await Promise.all([
    // ยอดเก็บรวมทั้งหมด = ผลรวม ledger.paidTotal ของทุกสัญญา (คำนวณไว้แล้วจากรายการชำระ)
    contracts.aggregate<{ s: number }>([{ $match: live }, { $group: { _id: null, s: { $sum: "$ledger.paidTotal" } } }]).toArray(),
    paidSum(monthStart, nextMonth),
    paidSum(prevStart, prevSameDayEnd),
    contracts.countDocuments({ ...live, contractDate: { $gte: monthStart, $lt: nextMonth } }),
    contracts.countDocuments({ ...live, contractDate: { $gte: prevStart, $lt: prevSameDayEnd } }),
    contracts.aggregate<{ _id: string; n: number }>([{ $match: live }, { $group: { _id: "$status", n: { $sum: 1 } } }]).toArray(),
    contracts.countDocuments({ ...live, status: "active", "ledger.nextDueAt": { $lt: today } }),
    // คะแนนเก็บเงิน: งวดที่ครบกำหนดใน 90 วันที่ผ่านมา (ถึงวันนี้) ของสัญญาที่กำลังผ่อน ชำระแล้วกี่ %
    payments.aggregate<{ due: number; paid: number }>([
      { $match: { status: { $in: ["paid", "pending"] }, dueDate: { $gte: ninetyAgo, $lt: nowEnd }, contractId: { $in: activeIds } } },
      { $group: { _id: null, due: { $sum: 1 }, paid: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] } } } },
    ]).toArray(),
    payments.aggregate<{ _id: number; s: number }>([
      { $match: { status: "paid", paidAt: { $gte: yearStart, $lt: nextYear }, ...notDeleted } },
      { $group: { _id: { $month: { date: "$paidAt", timezone: "Asia/Bangkok" } }, s: { $sum: "$amount" } } },
    ]).toArray(),
    // ค้างชำระรายเดือน: งวดที่ครบกำหนดแล้วแต่ยังไม่ชำระ (เฉพาะสัญญาที่กำลังผ่อน)
    payments.aggregate<{ _id: number; s: number }>([
      { $match: { status: "pending", dueDate: { $gte: yearStart, $lt: today }, contractId: { $in: activeIds } } },
      { $group: { _id: { $month: { date: "$dueDate", timezone: "Asia/Bangkok" } }, s: { $sum: "$amount" } } },
    ]).toArray(),
    contracts.aggregate<{ _id: ObjectId | null; s: number }>([
      { $match: { ...live, contractDate: { $gte: yearStart, $lt: nextYear } } }, { $group: { _id: "$branchId", s: { $sum: "$plan.total" } } }, { $sort: { s: -1 } }, { $limit: 5 },
    ]).toArray(),
    contracts.find(live, { projection: { legacyId: 1, contractNumber: 1, "customer.fullName": 1, "product.name": 1, branchId: 1, status: 1, "plan.installmentAmount": 1, "ledger.nextDueAt": 1 } })
      .sort({ contractDate: -1, _id: -1 }).limit(5).toArray(),
  ]);

  const branchNames = new Map(branchDocs.map((b) => [String(b._id), b.name as string]));
  const cnt = (k: string) => byStatus.find((s) => s._id === k)?.n ?? 0;
  const active = cnt("active");
  const totalContracts = byStatus.reduce((s, x) => s + x.n, 0);
  const sc = scoreAgg[0] ?? { due: 0, paid: 0 };

  const collected = Array.from({ length: 12 }, (_, i) => paidByMonth.find((x) => x._id === i + 1)?.s ?? 0);
  const overdue = Array.from({ length: 12 }, (_, i) => overdueByMonth.find((x) => x._id === i + 1)?.s ?? 0);

  return {
    totalCollected: totalAgg[0]?.s ?? 0,
    monthCollected, collectedDelta: pctDelta(monthCollected, prevCollected),
    newContracts: newC, newContractsDelta: pctDelta(newC, prevNewC),
    overdueContracts: overdueC, activeContracts: active,
    score: { rate: sc.due > 0 ? Math.round((sc.paid / sc.due) * 100) : null, due: sc.due, paid: sc.paid },
    cashflow: { months: TH_MONTHS, collected, overdue, yearCollected: collected.reduce((a, b) => a + b, 0), year: y },
    branches: branchAgg.map((b) => ({ name: branchNames.get(String(b._id)) ?? "ไม่ระบุสาขา", value: b.s })),
    recent: recentDocs.map((r) => ({
      id: r.legacyId, contractNumber: r.contractNumber, customer: r.customer?.fullName ?? "-", product: r.product?.name ?? "-",
      branch: branchNames.get(String(r.branchId)) ?? "-", installment: r.plan?.installmentAmount ?? 0,
      status: r.status === "active" ? (r.ledger?.nextDueAt && r.ledger.nextDueAt < today ? "overdue" : "active") : r.status,
    })),
    statusBreakdown: [
      { key: "normal", count: active - overdueC }, { key: "overdue", count: overdueC }, { key: "completed", count: cnt("completed") }, { key: "closed", count: cnt("closed") },
    ],
    totalContracts,
    monthLabel: `${TH_MONTHS[m]} ${String((y + 543) % 100).padStart(2, "0")}`,
  };
}
