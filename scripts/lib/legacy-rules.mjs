// กติกาแปลงข้อมูลระบบเดิม → ระบบนี้ (ฟังก์ชันล้วนๆ ไม่แตะฐานข้อมูล) ใช้โดย scripts/sync-legacy.mjs
export const clean = (v) => { if (v === null || v === undefined) return null; const s = String(v).trim(); return s === "" || s === "-" || s === "--" ? null : s; };
export const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
export const round2 = (n) => Math.round(n * 100) / 100;
export const date = (v) => {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  if (d.getUTCFullYear() > 2400) d.setUTCFullYear(d.getUTCFullYear() - 543); // บางแถวเก็บเป็น พ.ศ.
  return d;
};
export const sane = (d) => !!d && d.getUTCFullYear() >= 2015 && d.getUTCFullYear() <= 2035;
export const sameTime = (a, b) => (a?.getTime() ?? null) === (b?.getTime() ?? null);
const dayN = (d) => Math.round(d.getTime() / 864e5);

/** แถวชำระของระบบเดิมทั้งสัญญา → แถวของเรา (เลขงวดแบบเดิม ยังไม่แยกเงินดาวน์) */
export function toRows(list) {
  return [...list].sort((a, b) => (new Date(a.dueDate ?? 0) - new Date(b.dueDate ?? 0)) || a.id - b.id).map((p, idx) => {
    const issues = [], amount = num(p.amount) ?? 0, status = p.status === "paid" ? "paid" : "pending", dueDate = date(p.dueDate);
    let paidAt = status === "paid" ? date(p.paymentDate) : null;
    if (status === "paid" && !sane(paidAt)) { issues.push("paid_date_invalid"); paidAt = null; }
    if (status === "paid" && amount <= 0) issues.push("paid_amount_zero");
    if (!sane(dueDate)) issues.push("due_date_invalid");
    const m = (p.notes ?? "").match(/งวดที่\s*(\d+)/);
    return {
      legacyId: p.id, seq: m ? Number(m[1]) : (p.notes ?? "").includes("งวดแรก") ? 1 : idx + 1, amount, status, dueDate, paidAt,
      notes: clean(p.notes), receiptNumber: clean(p.receiptNumber), checker: p.checkerId ? { legacyId: p.checkerId, name: clean(p.checkerFullName) } : null,
      dataIssues: issues, createdAt: date(p.createdAt) ?? new Date(),
    };
  });
}

/**
 * แยกเงินดาวน์เป็นงวดที่ 0 (กติกาเดียวกับ scripts/fix-down-payment{,-2,-3}.mjs) — แก้ rows ในที่ คืนแถวงวดสุดท้ายที่ต้องเติม หรือ null
 * 1) มีแถวเกินจำนวนงวด 1 แถวและแถวแรก = ดาวน์   2) แถวแรกจ่ายวันทำสัญญาแทนดาวน์ → ยอดเป็นดาวน์ แล้วเติมงวดท้าย   3) แถวแรกเขียนกำกับว่าเงินดาวน์และยอดตรง
 */
export function splitDownPayment(c, rows) {
  const down = c.plan.downPayment ?? 0, p1 = rows[0];
  if (down <= 0 || !p1 || p1.status !== "paid" || rows.some((p) => p.seq === 0) || !rows.every((p, i) => p.seq === i + 1)) return null;
  const shift = () => { for (const p of rows) p.seq -= 1; p1.notes = "เงินดาวน์ (งวดที่ 0)"; };
  if (p1.amount === down && (rows.length === (c.plan.periods ?? -1) + 1)) { shift(); return null; }
  const near = (d) => d && c.contractDate && Math.abs(dayN(d) - dayN(c.contractDate)) <= 3;
  const sum = rows.reduce((t, p) => t + p.amount, 0), last = rows.at(-1).dueDate;
  if (c.status === "active" && rows.length === c.plan.periods && Math.abs(sum - ((c.plan.total ?? 0) - down)) < 1 && p1.dueDate && last && (near(p1.dueDate) || near(p1.paidAt))) {
    const t = new Date(last.getTime() + 7 * 3600_000), m = t.getUTCMonth() + 1, y = t.getUTCFullYear() + Math.floor(m / 12), mo = m % 12;
    const dueDate = new Date(Date.UTC(y, mo, Math.min(t.getUTCDate(), new Date(Date.UTC(y, mo + 1, 0)).getUTCDate()), -7));
    shift();
    p1.amount = down;
    const extra = { legacyId: null, seq: rows.length, amount: c.plan.installmentAmount ?? 0, status: "pending", dueDate, paidAt: null, notes: `งวดที่ ${rows.length}`, receiptNumber: null, checker: null, dataIssues: [], createdAt: new Date() };
    rows.push(extra);
    return extra;
  }
  if (p1.amount === down && /เงินดาวน์|งวดแรก/.test(p1.notes ?? "")) shift();
  return null;
}

/** ระบบเดิมบันทึกการรับคืนเป็นแถวชำระ 0 บาท หมายเหตุ "สถานะ: รับคืนสินค้า" */
export const isReturned = (rows) => rows.some((p) => /สถานะ:\s*รับคืนสินค้า/.test(p.notes ?? ""));

/** ยอดของสัญญาจากแถวงวด (สูตรเดียวกับ recomputeLedger ใน src/lib/ledger.ts — ไม่นับงวด 0) */
export function ledgerOf(plan, rows, discount) {
  const inst = rows.filter((p) => p.seq !== 0), paid = inst.filter((p) => p.status === "paid"), pending = inst.filter((p) => p.status !== "paid");
  const sum = (l) => round2(l.reduce((t, p) => t + p.amount, 0));
  const edge = (l, f) => l.reduce((x, d) => (d && (!x || f(d, x)) ? d : x), null);
  const paidTotal = sum(paid);
  return {
    paidTotal, paidCount: paid.length, pendingCount: pending.length, installmentCount: inst.length, scheduledTotal: sum(inst),
    lastPaidAt: edge(paid.map((p) => p.paidAt), (a, b) => a > b), nextDueAt: edge(pending.map((p) => p.dueDate).filter(sane), (a, b) => a < b),
    balanceCalc: Math.max(0, round2((plan.total ?? 0) - (plan.downPayment ?? 0) - (discount?.enabled ? discount.amount ?? 0 : 0) - paidTotal)),
  };
}

/** ช่องในสัญญาที่ตามระบบเดิม: [ชื่อในระบบเรา, ค่าจากระบบเดิม] */
export const FIELDS = [
  ["contractDate", (r) => date(r.contractDate)], ["plan.total", (r) => num(r.totalAmount)], ["plan.downPayment", (r) => num(r.downPayment) ?? 0],
  ["plan.installmentAmount", (r) => num(r.installmentAmount)], ["plan.periods", (r) => num(r.installmentPeriod ?? r.months)],
  ["plan.startDate", (r) => date(r.startDate)], ["plan.endDate", (r) => date(r.endDate)], ["plan.collectionDate", (r) => date(r.collectionDate)], ["plan.dueDate", (r) => date(r.dueDate)],
  ["staff.salesperson", (r) => (r.salespersonId ? { legacyId: r.salespersonId, name: clean(r.salespersonFullName) } : null)],
  ["staff.inspector", (r) => (r.inspectorId ? { legacyId: r.inspectorId, name: clean(r.inspectorFullName) } : null)],
  ["staff.collector", (r) => (r.collectorId ? { legacyId: r.collectorId, name: clean(r.collectorFullName) } : null)],
];
export const valueKey = (v) => (v instanceof Date ? v.toISOString() : v && typeof v === "object" ? String(v.legacyId) : v ?? null);
export const pathGet = (o, path) => path.split(".").reduce((x, k) => x?.[k], o);

/**
 * เทียบสัญญาที่มีอยู่กับระบบเดิม
 * base = ค่าของระบบเดิมตอนซิงก์ครั้งก่อน: เอาเฉพาะช่องที่ระบบเดิม "เปลี่ยนจากครั้งก่อน" จึงไม่ทับสิ่งที่แก้ในระบบนี้ (ครั้งแรกไม่มี base = เอาทุกช่องที่ต่าง)
 */
export function diffContract(mine, r, base) {
  const set = {}, conflicts = [];
  for (const [path, get] of FIELDS) {
    const theirs = get(r), ours = pathGet(mine, path);
    if (valueKey(theirs) === valueKey(ours) || (base && valueKey(theirs) === base[path.replace(".", "_")])) continue;
    if (theirs === null) continue; // ระบบเดิมลบค่า → เก็บของเราไว้
    if (base && valueKey(ours) !== base[path.replace(".", "_")]) { conflicts.push(path); continue; } // แก้ทั้งสองฝั่ง → ของเราชนะ แต่รายงาน
    set[path] = theirs;
  }
  return { set, conflicts };
}
export const baseline = (r) => Object.fromEntries(FIELDS.map(([p, get]) => [p.replace(".", "_"), valueKey(get(r))]));

/** เทียบแถวงวดของสัญญาที่มีอยู่ → สิ่งที่ต้องเพิ่ม/แก้/ลบ และแถวหลังแก้ */
export function diffPayments(mineRows, legacyList, oldContractDate) {
  const theirs = toRows(legacyList), ids = new Set(theirs.map((p) => p.legacyId)), mine = new Map(mineRows.map((p) => [p.legacyId, p]));
  const shift = mineRows.some((p) => p.seq === 0) ? 1 : 0;
  const insert = [], update = [];
  for (const t of theirs) {
    const o = mine.get(t.legacyId);
    if (!o) { insert.push({ ...t, seq: Math.max(shift ? 1 : 0, t.seq - shift) }); continue; }
    if (o.recordedAt) continue; // รับชำระในระบบนี้แล้ว → ไม่ทับ
    if (t.status === "paid" && o.status !== "paid") {
      update.push({ row: o, kind: "paid", set: { status: "paid", paidAt: t.paidAt, amount: t.amount, receiptNumber: t.receiptNumber, notes: t.notes, checker: t.checker, dataIssues: t.dataIssues } });
    } else if (t.status === "paid") {
      const set = {};
      if (t.paidAt && !sameTime(t.paidAt, o.paidAt)) set.paidAt = t.paidAt;
      if (t.receiptNumber && t.receiptNumber !== o.receiptNumber) set.receiptNumber = t.receiptNumber;
      if (t.dueDate && !sameTime(t.dueDate, o.dueDate) && sameTime(o.dueDate, oldContractDate)) set.dueDate = t.dueDate;
      if (Object.keys(set).length) update.push({ row: o, kind: "detail", set });
    }
  }
  // แถวที่ระบบเดิมลบไปแล้ว (มักถูกแทนด้วยแถวที่จ่ายจริง) — ลบเฉพาะที่ยังไม่จ่าย และไม่ใช่แถวที่ระบบนี้สร้างเอง
  const remove = mineRows.filter((p) => p.status !== "paid" && p.legacyId < 900000000 && !ids.has(p.legacyId));
  const gone = new Set(remove), patch = new Map(update.map((u) => [u.row, u.set]));
  return { insert, update, remove, rows: [...mineRows.filter((p) => !gone.has(p)).map((p) => ({ ...p, ...patch.get(p) })), ...insert] };
}
