import type { ObjectId } from "mongodb";
import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { bangkokDate } from "./ledger";
import type { Branch } from "@/data/branches";

export type BranchDoc = {
  _id: ObjectId; legacyId: number; code?: string | null; name: string; manager: string | null; phone: string | null; address: string | null;
  isActive: boolean; createdAt: Date; updatedAt: Date; deletedAt?: Date | null;
};

type Grouped<T> = { _id: ObjectId | null } & T;
const key = (id: ObjectId | null | undefined) => String(id ?? "");

/** สาขาทั้งหมดพร้อมตัวเลขสรุป (สัญญา/ลูกค้า/สินค้า/ยอดเก็บเดือนนี้/งวดครบกำหนดเดือนนี้) */
export async function listBranches(): Promise<Branch[]> {
  await connection();
  await requirePageUser();
  const db = await getDb();

  const bkk = new Date(Date.now() + 7 * 3600_000);
  const from = bangkokDate(bkk.getUTCFullYear(), bkk.getUTCMonth(), 1);
  const to = bangkokDate(bkk.getUTCFullYear(), bkk.getUTCMonth() + 1, 1);
  const withBranch = [
    { $lookup: { from: "contracts", localField: "contractId", foreignField: "_id", as: "c", pipeline: [{ $project: { branchId: 1, status: 1, deletedAt: 1 } }] } },
    { $unwind: "$c" },
  ];

  const [docs, contracts, customers, products, collected, due] = await Promise.all([
    db.collection<BranchDoc>("branches").find({ deletedAt: null }).sort({ legacyId: 1 }).toArray(),
    db.collection("contracts").aggregate<Grouped<{ n: number }>>([{ $match: { deletedAt: null } }, { $group: { _id: "$branchId", n: { $sum: 1 } } }]).toArray(),
    db.collection("customers").aggregate<Grouped<{ n: number }>>([{ $group: { _id: "$branchId", n: { $sum: 1 } } }]).toArray(),
    db.collection("products").aggregate<Grouped<{ n: number }>>([{ $match: { deletedAt: null } }, { $group: { _id: "$branchId", n: { $sum: 1 } } }]).toArray(),
    db.collection("payments").aggregate<Grouped<{ sum: number }>>([
      { $match: { status: "paid", paidAt: { $gte: from, $lt: to } } }, ...withBranch,
      { $match: { "c.deletedAt": null } }, { $group: { _id: "$c.branchId", sum: { $sum: "$amount" } } },
    ]).toArray(),
    db.collection("payments").aggregate<Grouped<{ due: number; paid: number }>>([
      { $match: { status: { $in: ["paid", "pending"] }, dueDate: { $gte: from, $lt: to } } }, ...withBranch,
      { $match: { "c.deletedAt": null, "c.status": "active" } },
      { $group: { _id: "$c.branchId", due: { $sum: 1 }, paid: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] } } } },
    ]).toArray(),
  ]);

  const m = <T,>(rows: Grouped<T>[]) => new Map(rows.map((r) => [key(r._id), r]));
  const mc = m(contracts), mu = m(customers), mp = m(products), mcol = m(collected), md = m(due);
  return docs.map((d) => {
    const k = key(d._id);
    return {
      id: d.legacyId, code: d.code ?? "", name: d.name, manager: d.manager ?? "", phone: d.phone ?? "", address: d.address ?? "", active: d.isActive !== false,
      contracts: mc.get(k)?.n ?? 0, customers: mu.get(k)?.n ?? 0, products: mp.get(k)?.n ?? 0,
      collected: mcol.get(k)?.sum ?? 0, dueCount: md.get(k)?.due ?? 0, paidDueCount: md.get(k)?.paid ?? 0,
    };
  });
}
