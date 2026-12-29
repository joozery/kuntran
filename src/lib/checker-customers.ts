import type { Filter, ObjectId } from "mongodb";
import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { escapeRe, findCustomerIds, flexRe, stripTitle } from "./search";
import type { CollectionStatus, ContractStatus } from "./contracts";
import { formatAddress, type CustomerDoc } from "./customers";

export const CC_PAGE_SIZE = 20;

export type Person = { id: number | null; name: string; idCard: string | null; nickname: string | null; address: string; phones: string[] };
export type CheckerContractRow = {
  id: number; contractNumber: string | null; status: ContractStatus; collectionStatus: CollectionStatus | null; checker: string | null; buyer: Person; guarantor: Person | null;
};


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
    const ids = await findCustomerIds(db, q);
    if (ids.length) or.push({ customerId: { $in: ids } }, { guarantorId: { $in: ids } });
    and.push({ $or: or } as never);
  }
  const base = { $and: and } as never;
  const filter = opts.status ? ({ $and: [...and, { status: opts.status }] } as never) : base;

  const [docs, total, byStatus, staff] = await Promise.all([
    col.find(filter, { projection: { legacyId: 1, contractNumber: 1, status: 1, collectionStatus: 1, customerId: 1, guarantorId: 1, customer: 1, guarantor: 1, "staff.inspector": 1 } })
      .sort({ contractDate: -1, _id: -1 }).skip((opts.page - 1) * CC_PAGE_SIZE).limit(CC_PAGE_SIZE).toArray(),
    col.countDocuments(filter),
    col.aggregate<{ _id: ContractStatus; n: number }>([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]).toArray(),
    db.collection("staff").find({ source: "checker", deletedAt: null }, { projection: { legacyId: 1, fullName: 1 } }).sort({ fullName: 1 }).toArray(),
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
    id: d.legacyId, contractNumber: d.contractNumber ?? null, status: d.status, collectionStatus: d.collectionStatus ?? null, checker: d.staff?.inspector?.name ?? null,
    buyer: person(d.customerId, d.customer) ?? { id: null, name: "-", idCard: null, nickname: null, address: "", phones: [] },
    guarantor: person(d.guarantorId, d.guarantor),
  }));
  const counts = { active: 0, completed: 0, closed: 0 } as Record<ContractStatus, number>;
  for (const s of byStatus) counts[s._id] = s.n;

  const checkers = staff.map((s) => ({ value: s.legacyId as number, label: s.fullName as string }));
  return { rows, total, counts, checkers, pages: Math.max(1, Math.ceil(total / CC_PAGE_SIZE)) };
}
