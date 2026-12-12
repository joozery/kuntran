import type { Filter, ObjectId } from "mongodb";
import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { addressFilter, flexRe, stripTitle } from "./search";
import type { ContractStatus } from "./contracts";
import { formatAddress, type CustomerDoc } from "./customers";

export const CC_PAGE_SIZE = 20;

export type Person = { id: number | null; name: string; idCard: string | null; nickname: string | null; address: string; phones: string[] };
export type CheckerContractRow = {
  id: number; contractNumber: string | null; status: ContractStatus; checker: string | null; buyer: Person; guarantor: Person | null;
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function listCheckerContracts(opts: { q: string; checker: number | null; status: ContractStatus | null; page: number }) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const col = db.collection("contracts");
  const cust = db.collection<CustomerDoc>("customers");

  const and: Filter<Document>[] = [{ deletedAt: null } as never];
  if (opts.checker !== null) and.push({ "staff.inspector.legacyId": opts.checker } as never);
  const q = opts.q.trim().replace(/\s+/g, " ");
  if (q) {
    const or: Record<string, unknown>[] = [
      { contractNumber: new RegExp("^" + escapeRe(q.toUpperCase())) },
      { "customer.fullName": flexRe(stripTitle(q)) },
      { "guarantor.fullName": flexRe(stripTitle(q)) },
    ];
    // ลูกค้าที่ตรงกับเลขบัตร / เบอร์โทร / ที่อยู่ → สัญญาที่เขาเกี่ยวข้อง
    const digits = q.replace(/[\s-]/g, "");
    // ชื่อเล่น / นามสกุล / ชื่อ ของผู้ซื้อและผู้ค้ำ (ข้อมูลอยู่ในลูกค้า ไม่ได้อยู่ในสัญญา)
    const nameRe = flexRe(stripTitle(q));
    const byCustomer: Record<string, unknown>[] = [{ nickname: nameRe }, { surname: nameRe }, { name: nameRe }];
    if (/^\d{3,}$/.test(digits)) byCustomer.push({ idCard: new RegExp("^" + digits) }, { phones: new RegExp(digits.split("").join("-?")) });
    const addr = addressFilter(q);
    if (addr) byCustomer.push(addr);
    if (byCustomer.length) {
      const ids = await cust.distinct("_id", { deletedAt: null, $or: byCustomer } as never);
      if (ids.length) or.push({ customerId: { $in: ids } }, { guarantorId: { $in: ids } });
    }
    and.push({ $or: or } as never);
  }
  const base = { $and: and } as never;
  const filter = opts.status ? ({ $and: [...and, { status: opts.status }] } as never) : base;

  const [docs, total, byStatus] = await Promise.all([
    col.find(filter, { projection: { legacyId: 1, contractNumber: 1, status: 1, customerId: 1, guarantorId: 1, customer: 1, guarantor: 1, "staff.inspector": 1 } })
      .sort({ contractDate: -1, _id: -1 }).skip((opts.page - 1) * CC_PAGE_SIZE).limit(CC_PAGE_SIZE).toArray(),
    col.countDocuments(filter),
    col.aggregate<{ _id: ContractStatus; n: number }>([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]).toArray(),
  ]);

  const ids = docs.flatMap((d) => [d.customerId, d.guarantorId]).filter(Boolean) as ObjectId[];
  const people = new Map((ids.length ? await cust.find({ _id: { $in: ids } }).toArray() : []).map((c) => [String(c._id), c]));
  const person = (cid: ObjectId | null | undefined, snap: { fullName?: string | null; phone?: string | null; nickname?: string | null } | null | undefined): Person | null => {
    const c = cid ? people.get(String(cid)) : null;
    if (c) return { id: c.legacyId, name: `${c.title ?? ""}${c.fullName}`, idCard: c.idCard ?? null, nickname: c.nickname ?? null, address: formatAddress(c.address), phones: c.phones ?? [] };
    if (!snap?.fullName) return null;
    return { id: null, name: snap.fullName, idCard: null, nickname: snap.nickname ?? null, address: "", phones: snap.phone ? [snap.phone] : [] };
  };

  const rows: CheckerContractRow[] = docs.map((d) => ({
    id: d.legacyId, contractNumber: d.contractNumber ?? null, status: d.status, checker: d.staff?.inspector?.name ?? null,
    buyer: person(d.customerId, d.customer) ?? { id: null, name: "-", idCard: null, nickname: null, address: "", phones: [] },
    guarantor: person(d.guarantorId, d.guarantor),
  }));
  const counts = { active: 0, completed: 0, closed: 0 } as Record<ContractStatus, number>;
  for (const s of byStatus) counts[s._id] = s.n;

  const checkers = (await db.collection("staff").find({ source: "checker", deletedAt: null }, { projection: { legacyId: 1, fullName: 1 } }).sort({ fullName: 1 }).toArray())
    .map((s) => ({ value: s.legacyId as number, label: s.fullName as string }));
  return { rows, total, counts, checkers, pages: Math.max(1, Math.ceil(total / CC_PAGE_SIZE)) };
}
