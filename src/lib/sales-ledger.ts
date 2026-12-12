import type { ObjectId } from "mongodb";
import { connection } from "next/server";
import { getDb } from "./mongodb";
import { requirePageUser } from "./auth";
import { addressFilter, flexRe, stripTitle } from "./search";
import { bangkokDate } from "./ledger";
import { bangkokISO } from "./format";
import { formatAddress, type CustomerDoc } from "./customers";

export const SL_PAGE_SIZE = 30;

export type SalesLedgerRow = {
  id: number; contractNumber: string | null; contractDate: string | null; name: string; address: string; phones: string[];
  product: string; price: number; down: number; installment: number; periods: number; collectionDate: string | null; collectionDay: number | null;
  checker: string | null; salesperson: string | null;
  // คีย์% / ค่าคอม: ระบบเดิมไม่มีข้อมูล (ยังไม่กำหนดสูตร)
  keyPercent: number | null; commission: number | null;
};
export type SalesLedgerQuery = { q: string; sales: number | null; checker: number | null; from: string; to: string; page: number };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "YYYY-MM-DD" ที่เป็นวันที่จริงเท่านั้น (กัน 2026-13-45) → เที่ยงคืนเวลาไทย */
function parseDay(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return null;
  return bangkokDate(y, mo - 1, d);
}

export async function listSalesLedger(opts: SalesLedgerQuery) {
  await connection();
  await requirePageUser();
  const db = await getDb();
  const col = db.collection("contracts");
  const cust = db.collection<CustomerDoc>("customers");

  const and: Record<string, unknown>[] = [{ deletedAt: null }];
  if (opts.sales !== null) and.push({ "staff.salesperson.legacyId": opts.sales });
  if (opts.checker !== null) and.push({ "staff.inspector.legacyId": opts.checker });
  const from = parseDay(opts.from), to = parseDay(opts.to);
  if (from || to) and.push({ contractDate: { ...(from ? { $gte: from } : {}), ...(to ? { $lt: new Date(to.getTime() + 86400_000) } : {}) } });
  const q = opts.q.trim().replace(/\s+/g, " ");
  if (q) {
    const or: Record<string, unknown>[] = [
      { contractNumber: new RegExp("^" + escapeRe(q.toUpperCase())) },
      { "customer.fullName": flexRe(stripTitle(q)) },
      { "product.name": flexRe(q) },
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
      if (ids.length) or.push({ customerId: { $in: ids } });
    }
    and.push({ $or: or });
  }
  const filter = { $and: and } as never;

  const [docs, total, sums] = await Promise.all([
    col.find(filter, { projection: { legacyId: 1, contractNumber: 1, contractDate: 1, customerId: 1, customer: 1, product: 1, plan: 1, staff: 1, commission: 1 } })
      .sort({ contractDate: -1, _id: -1 }).skip((opts.page - 1) * SL_PAGE_SIZE).limit(SL_PAGE_SIZE).toArray(),
    col.countDocuments(filter),
    col.aggregate<{ price: number; down: number; installment: number }>([
      { $match: filter },
      { $group: { _id: null, price: { $sum: { $ifNull: ["$plan.total", 0] } }, down: { $sum: { $ifNull: ["$plan.downPayment", 0] } }, installment: { $sum: { $ifNull: ["$plan.installmentAmount", 0] } } } },
    ]).toArray(),
  ]);

  const ids = docs.map((d) => d.customerId).filter(Boolean) as ObjectId[];
  const people = new Map((ids.length ? await cust.find({ _id: { $in: ids } }).toArray() : []).map((c) => [String(c._id), c]));

  const rows: SalesLedgerRow[] = docs.map((d) => {
    const c = d.customerId ? people.get(String(d.customerId)) : undefined;
    const coll: Date | null = d.plan?.collectionDate ?? d.plan?.dueDate ?? null;
    const iso = bangkokISO(coll);
    return {
      id: d.legacyId, contractNumber: d.contractNumber ?? null, contractDate: bangkokISO(d.contractDate),
      name: c ? `${c.title ?? ""}${c.fullName}` : d.customer?.fullName ?? "-",
      address: c ? formatAddress(c.address) : "", phones: c?.phones ?? (d.customer?.phone ? [d.customer.phone] : []),
      product: d.product?.name ?? "-", price: d.plan?.total ?? 0, down: d.plan?.downPayment ?? 0, installment: d.plan?.installmentAmount ?? 0, periods: d.plan?.periods ?? 0,
      collectionDate: iso, collectionDay: iso ? Number(iso.slice(8, 10)) : null,
      checker: d.staff?.inspector?.name ?? null, salesperson: d.staff?.salesperson?.name ?? null,
      keyPercent: d.commission?.keyPercent ?? null, commission: d.commission?.amount ?? null,
    };
  });
  const s = sums[0] ?? { price: 0, down: 0, installment: 0 };
  return { rows, total, totals: { price: s.price, down: s.down }, pages: Math.max(1, Math.ceil(total / SL_PAGE_SIZE)), validFrom: !opts.from || !!from, validTo: !opts.to || !!to };
}
