import { getDb } from "./mongodb";
import { formatAddress, type CustomerDoc } from "./customers";
import type { ContractDoc } from "./contracts";

export type Party = {
  id: number | null; name: string; nickname: string | null; idCard: string | null; age: number | null;
  phones: string[]; address: string; email: string | null;
};

/** ข้อมูลผู้ซื้อ/ผู้ค้ำเต็มๆ จากตารางลูกค้า (ถ้าผูกไว้) ไม่งั้นใช้ข้อมูลที่ติดมากับสัญญา */
export async function getParties(c: Pick<ContractDoc, "customer" | "guarantor"> & { customerId?: unknown; guarantorId?: unknown }) {
  const db = await getDb();
  const ids = [c.customerId, c.guarantorId].filter(Boolean) as never[];
  const docs = ids.length ? await db.collection<CustomerDoc>("customers").find({ _id: { $in: ids } }).toArray() : [];
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  const build = (cid: unknown, snap: { fullName?: string | null; phone?: string | null; nickname?: string | null } | null | undefined): Party | null => {
    const d = cid ? byId.get(String(cid)) : null;
    if (d) return { id: d.legacyId, name: `${d.title ?? ""}${d.fullName}`, nickname: d.nickname ?? null, idCard: d.idCard ?? null, age: d.age ?? null, phones: d.phones ?? [], address: formatAddress(d.address), email: d.email ?? null };
    if (!snap?.fullName) return null;
    return { id: null, name: snap.fullName, nickname: snap.nickname ?? null, idCard: null, age: null, phones: snap.phone ? [snap.phone] : [], address: "", email: null };
  };
  return { buyer: build(c.customerId, c.customer), guarantor: build(c.guarantorId, c.guarantor) };
}
