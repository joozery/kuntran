import type { Filter, ObjectId } from "mongodb";
import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { addressFilter, flexRe, stripTitle } from "./search";
import type { ContractStatus } from "./contracts";

export const CUSTOMER_PAGE_SIZE = 20;
export type CustomerFilter = "all" | "buyer" | "guarantor" | "none";

type Address = { line: string | null; moo: string | null; road: string | null; subdistrict: string | null; district: string | null; province: string | null };
export type CustomerDoc = {
  _id: ObjectId; legacyId: number; code: string | null; title: string | null; name: string | null; surname: string | null; fullName: string;
  nickname: string | null; age: number | null; idCard: string | null; phones: string[]; email: string | null; address: Address | null;
  status: string; createdAt: Date; deletedAt?: Date | null;
};

export type RoleStat = { n: number; active: number; outstanding: number };
export type CustomerRow = {
  id: number; code: string | null; title: string | null; fullName: string; nickname: string | null; age: number | null;
  idCard: string | null; phones: string[]; email: string | null; address: string; status: string;
  buyer: RoleStat; guarantor: RoleStat;
};


/** ที่อยู่เป็นข้อความเดียว: เลขที่ หมู่ ถนน ตำบล อำเภอ จังหวัด */
export function formatAddress(a: Address | null | undefined): string {
  if (!a) return "";
  const parts = [
    a.line,
    a.moo ? `หมู่ ${a.moo}` : null,
    a.road ? `ถนน${a.road}` : null,
    a.subdistrict ? `ต.${a.subdistrict}` : null,
    a.district ? `อ.${a.district}` : null,
    a.province ? `จ.${a.province}` : null,
  ];
  return parts.filter(Boolean).join(" ");
}

/** ค้นหา: ชื่อ/ชื่อเล่น/รหัส/เลขบัตร/เบอร์โทร (เบอร์พิมพ์ติดหรือมีขีดก็เจอ) */
function searchFilter(q: string): Filter<CustomerDoc> | null {
  const term = q.trim().replace(/\s+/g, " ");
  if (!term) return null;
  const re = flexRe(term);
  const noTitle = flexRe(stripTitle(term));
  const or: Filter<CustomerDoc>[] = [
    { fullName: re }, { fullName: noTitle }, { nickname: noTitle }, { surname: noTitle }, { name: noTitle }, { nickname: re }, { code: re },
    // พิมพ์ "นายสมชาย ใจดี" หรือ "นาย สมชาย ใจดี" ตามที่เห็นในรายการ (คำนำหน้า+ชื่อ)
    { $expr: { $regexMatch: { input: { $concat: [{ $ifNull: ["$title", ""] }, { $ifNull: ["$fullName", ""] }] }, regex: re } } },
  ];
  const addr = addressFilter(term);
  if (addr) or.push(addr as Filter<CustomerDoc>);
  const digits = term.replace(/[\s-]/g, "");
  if (/^\d{2,}$/.test(digits)) {
    or.push({ idCard: new RegExp("^" + digits) });
    or.push({ phones: new RegExp(digits.split("").join("-?")) });
  }
  return { $or: or };
}

export async function listCustomers(opts: { q: string; filter: CustomerFilter; page: number }) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const customers = db.collection<CustomerDoc>("customers");
  const contracts = db.collection("contracts");

  const live = { deletedAt: null };
  const [buyerIds, guarantorIds] = (await Promise.all([
    contracts.distinct("customerId", { ...live, customerId: { $ne: null } }),
    contracts.distinct("guarantorId", { ...live, guarantorId: { $ne: null } }),
  ])) as [ObjectId[], ObjectId[]];

  const and: Filter<CustomerDoc>[] = [{ deletedAt: null }];
  const s = searchFilter(opts.q);
  if (s) and.push(s);
  const base: Filter<CustomerDoc> = { $and: and };
  const withRole = (f: CustomerFilter): Filter<CustomerDoc> =>
    f === "buyer" ? { $and: [...and, { _id: { $in: buyerIds } }] }
    : f === "guarantor" ? { $and: [...and, { _id: { $in: guarantorIds } }] }
    : f === "none" ? { $and: [...and, { _id: { $nin: [...buyerIds, ...guarantorIds] } }] }
    : base;
  const filter = withRole(opts.filter);

  const [docs, total, nAll, nBuyer, nGuarantor, nNone] = await Promise.all([
    customers.find(filter).sort({ legacyId: -1 }).skip((opts.page - 1) * CUSTOMER_PAGE_SIZE).limit(CUSTOMER_PAGE_SIZE).toArray(),
    customers.countDocuments(filter),
    customers.countDocuments(base),
    customers.countDocuments(withRole("buyer")),
    customers.countDocuments(withRole("guarantor")),
    customers.countDocuments(withRole("none")),
  ]);

  const ids = docs.map((d) => d._id);
  const empty = (): RoleStat => ({ n: 0, active: 0, outstanding: 0 });
  const buyer = new Map<string, RoleStat>();
  const guar = new Map<string, RoleStat>();
  if (ids.length) {
    const grp = (field: string) => [
      { $match: { ...live, [field]: { $in: ids } } },
      { $group: {
        _id: `$${field}`, n: { $sum: 1 },
        active: { $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] } },
        outstanding: { $sum: { $cond: [{ $eq: ["$status", "active"] }, { $ifNull: ["$ledger.balanceCalc", 0] }, 0] } },
      } },
    ];
    const [b, g] = await Promise.all([
      contracts.aggregate<RoleStat & { _id: ObjectId }>(grp("customerId")).toArray(),
      contracts.aggregate<RoleStat & { _id: ObjectId }>(grp("guarantorId")).toArray(),
    ]);
    for (const x of b) buyer.set(String(x._id), x);
    for (const x of g) guar.set(String(x._id), x);
  }

  const rows: CustomerRow[] = docs.map((d) => ({
    id: d.legacyId, code: d.code ?? null, title: d.title ?? null, fullName: d.fullName, nickname: d.nickname ?? null, age: d.age ?? null,
    idCard: d.idCard ?? null, phones: d.phones ?? [], email: d.email ?? null, address: formatAddress(d.address), status: d.status ?? "active",
    buyer: buyer.get(String(d._id)) ?? empty(), guarantor: guar.get(String(d._id)) ?? empty(),
  }));
  return {
    rows, total, pages: Math.max(1, Math.ceil(total / CUSTOMER_PAGE_SIZE)),
    tabs: { all: nAll, buyer: nBuyer, guarantor: nGuarantor, none: nNone },
  };
}

export type CustomerContract = {
  id: number; contractNumber: string | null; status: ContractStatus; contractDate: Date | null; product: string | null;
  total: number | null; outstanding: number | null; role: "buyer" | "guarantor"; other: string | null;
};

export async function getCustomer(legacyId: number) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const c = await db.collection<CustomerDoc>("customers").findOne({ legacyId, deletedAt: null });
  if (!c) return null;
  const docs = await db.collection("contracts")
    .find({ deletedAt: null, $or: [{ customerId: c._id }, { guarantorId: c._id }] }, {
      projection: { legacyId: 1, contractNumber: 1, status: 1, contractDate: 1, "product.name": 1, "plan.total": 1, "ledger.balanceCalc": 1, customerId: 1, "customer.fullName": 1, "guarantor.fullName": 1 },
    })
    .sort({ contractDate: -1 }).limit(200).toArray();
  const contracts: CustomerContract[] = docs.map((d) => {
    const isBuyer = String(d.customerId) === String(c._id);
    return {
      id: d.legacyId, contractNumber: d.contractNumber ?? null, status: d.status, contractDate: d.contractDate ?? null, product: d.product?.name ?? null,
      total: d.plan?.total ?? null, outstanding: d.status === "active" ? (d.ledger?.balanceCalc ?? null) : null,
      role: isBuyer ? "buyer" : "guarantor", other: (isBuyer ? d.guarantor?.fullName : d.customer?.fullName) ?? null,
    };
  });
  return { customer: { ...c, addressText: formatAddress(c.address) }, contracts };
}
