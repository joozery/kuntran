import type { Filter, ObjectId } from "mongodb";
import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { addressFilter, flexRe, stripTitle } from "./search";
import type { CollectionStatus, ContractStatus } from "./contracts";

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

/** ข้อมูลลูกค้าสำหรับเติมฟอร์มสัญญา (ส่งให้ client ได้) */
export type CustomerOption = {
  id: number; title: string | null; name: string; nickname: string | null; age: number | null; idCard: string | null; phones: string[];
  line: string | null; moo: string | null; road: string | null; subdistrict: string | null; district: string | null; province: string | null;
};
const toOption = (d: CustomerDoc): CustomerOption => ({
  id: d.legacyId, title: d.title ?? null, name: d.fullName ?? "", nickname: d.nickname ?? null, age: d.age ?? null, idCard: d.idCard ?? null, phones: d.phones ?? [],
  line: d.address?.line ?? null, moo: d.address?.moo ?? null, road: d.address?.road ?? null, subdistrict: d.address?.subdistrict ?? null, district: d.address?.district ?? null, province: d.address?.province ?? null,
});

/** ค้นหาลูกค้าให้ตัวเลือกในฟอร์มสัญญา (ผู้เรียกต้องตรวจสิทธิ์ก่อน) */
export async function findCustomerOptions(q: string, limit = 15): Promise<CustomerOption[]> {
  const s = q.trim().length >= 2 ? searchFilter(q) : null;
  if (!s) return [];
  const docs = await (await getDb()).collection<CustomerDoc>("customers").find({ $and: [{ deletedAt: null }, s] }).sort({ legacyId: -1 }).limit(limit).toArray();
  return docs.map(toOption);
}

/** ลูกค้า/ผู้ค้ำที่ผูกกับสัญญา สำหรับหน้าแก้ไข (ผู้เรียกต้องตรวจสิทธิ์ก่อน) */
export async function getCustomerOption(id: ObjectId | null | undefined): Promise<CustomerOption | null> {
  if (!id) return null;
  const d = await (await getDb()).collection<CustomerDoc>("customers").findOne({ _id: id });
  return d ? toOption(d) : null;
}

export async function listCustomers(opts: { q: string; filter: CustomerFilter; page: number }) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const customers = db.collection<CustomerDoc>("customers");
  const contracts = db.collection("contracts");

  const live = { deletedAt: null };
  const s = searchFilter(opts.q);
  // ดึงแค่ _id มานับแท็บ/แบ่งหน้าในหน่วยความจำ — ฐานข้อมูลอยู่คนละเครื่อง การส่งรายการ id หลายพันตัวกลับไปนับทีละแท็บช้ากว่ามาก
  const [buyerIds, guarantorIds, matched] = await Promise.all([
    contracts.distinct("customerId", { ...live, customerId: { $ne: null } }),
    contracts.distinct("guarantorId", { ...live, guarantorId: { $ne: null } }),
    customers.find({ $and: [live, ...(s ? [s] : [])] }, { projection: { _id: 1 }, batchSize: 20_000 }).sort({ legacyId: -1 }).toArray(),
  ]);
  const isBuyer = new Set(buyerIds.map(String)), isGuarantor = new Set(guarantorIds.map(String));
  const all = matched.map((d) => ({ _id: d._id, b: isBuyer.has(String(d._id)), g: isGuarantor.has(String(d._id)) }));
  const byRole = { all, buyer: all.filter((x) => x.b), guarantor: all.filter((x) => x.g), none: all.filter((x) => !x.b && !x.g) };
  const total = byRole[opts.filter].length;
  const ids = byRole[opts.filter].slice((opts.page - 1) * CUSTOMER_PAGE_SIZE, opts.page * CUSTOMER_PAGE_SIZE).map((x) => x._id);

  const empty = (): RoleStat => ({ n: 0, active: 0, outstanding: 0 });
  const buyer = new Map<string, RoleStat>();
  const guar = new Map<string, RoleStat>();
  let docs: CustomerDoc[] = [];
  if (ids.length) {
    const grp = (field: string) => [
      { $match: { ...live, [field]: { $in: ids } } },
      { $group: {
        _id: `$${field}`, n: { $sum: 1 },
        active: { $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] } },
        outstanding: { $sum: { $cond: [{ $eq: ["$status", "active"] }, { $ifNull: ["$ledger.balanceCalc", 0] }, 0] } },
      } },
    ];
    const [found, b, g] = await Promise.all([
      customers.find({ _id: { $in: ids } }).sort({ legacyId: -1 }).toArray(),
      contracts.aggregate<RoleStat & { _id: ObjectId }>(grp("customerId")).toArray(),
      contracts.aggregate<RoleStat & { _id: ObjectId }>(grp("guarantorId")).toArray(),
    ]);
    docs = found;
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
    tabs: { all: byRole.all.length, buyer: byRole.buyer.length, guarantor: byRole.guarantor.length, none: byRole.none.length },
  };
}

export type CustomerContract = {
  id: number; contractNumber: string | null; status: ContractStatus; collectionStatus: CollectionStatus | null; contractDate: Date | null; product: string | null;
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
      projection: { legacyId: 1, contractNumber: 1, status: 1, collectionStatus: 1, contractDate: 1, "product.name": 1, "plan.total": 1, "ledger.balanceCalc": 1, customerId: 1, "customer.fullName": 1, "guarantor.fullName": 1 },
    })
    .sort({ contractDate: -1 }).limit(200).toArray();
  const contracts: CustomerContract[] = docs.map((d) => {
    const isBuyer = String(d.customerId) === String(c._id);
    return {
      id: d.legacyId, contractNumber: d.contractNumber ?? null, status: d.status, collectionStatus: d.collectionStatus ?? null, contractDate: d.contractDate ?? null, product: d.product?.name ?? null,
      total: d.plan?.total ?? null, outstanding: d.status === "active" ? (d.ledger?.balanceCalc ?? null) : null,
      role: isBuyer ? "buyer" : "guarantor", other: (isBuyer ? d.guarantor?.fullName : d.customer?.fullName) ?? null,
    };
  });
  return { customer: { ...c, addressText: formatAddress(c.address) }, contracts };
}
