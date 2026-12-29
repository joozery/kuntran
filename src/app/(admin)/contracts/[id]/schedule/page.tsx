import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Printer, ArrowLeft, FileText, Phone, MapPin, IdCard, User, ShieldCheck, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { bangkokISO } from "@/lib/format";
import { contractStatusText, getContract } from "@/lib/contracts";
import { getParties, type Party } from "@/lib/contract-parties";
import { StatusPanel } from "@/components/contracts/status-panel";
import { getStaffOptions } from "@/lib/staff";
import { RecordPaymentButton } from "@/components/contracts/record-payment-button";

export const metadata = { title: "ตารางผ่อนชำระ | Kuntran Admin" };

const baht = (n: number | null | undefined) => `฿${new Intl.NumberFormat("th-TH").format(n ?? 0)}`;
const fmt = (d: Date | null | undefined) => (d ? d.toLocaleDateString("th-TH", { day: "2-digit", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }) : "-");
const cell = "border border-ink/25 px-3 py-2";

const fmtId = (v: string | null) => (v && /^\d{13}$/.test(v) ? `${v[0]}-${v.slice(1, 5)}-${v.slice(5, 10)}-${v.slice(10, 12)}-${v[12]}` : v || "-");

function Line({ icon: Icon, children }: { icon: typeof Phone; children: React.ReactNode }) {
  return <li className="flex gap-2"><Icon className="mt-0.5 size-4 shrink-0 text-muted" /><span className="min-w-0 break-words">{children}</span></li>;
}

function PartyCard({ title, icon: Icon, tone, p, href }: { title: string; icon: typeof User; tone: string; p: Party | null; href?: string }) {
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <span className={cn("grid size-8 place-items-center rounded-full", tone)}><Icon className="size-4" /></span>
        <h3 className="font-semibold">{title}</h3>
      </div>
      {!p ? <p className="text-sm text-muted">ไม่มีข้อมูล</p> : (
        <>
          <div>
            {href ? <Link href={href} className="text-lg font-bold hover:underline">{p.name}</Link> : <p className="text-lg font-bold">{p.name}</p>}
            <p className="text-sm text-muted">ชื่อเล่น: {p.nickname || "-"}{p.age ? ` · อายุ ${p.age} ปี` : ""}</p>
          </div>
          <ul className="space-y-1.5 text-sm">
            <Line icon={IdCard}>{fmtId(p.idCard)}</Line>
            <Line icon={Phone}>{p.phones.length ? p.phones.join(" · ") : "-"}</Line>
            <Line icon={MapPin}>{p.address || "-"}</Line>
          </ul>
        </>
      )}
    </Card>
  );
}

async function Schedule({ params }: { params: PageProps<"/contracts/[id]/schedule">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [data, staff] = await Promise.all([getContract(id), getStaffOptions()]);
  if (!data) notFound();
  await connection();
  const { doc: c, payments: all } = data;
  const payments = all.filter((p) => p.seq !== 0); // งวด 0 = เงินดาวน์ แยกแสดง ไม่นับเป็นงวดผ่อน
  const l = c.ledger;
  // วันที่รับคืน: ที่กรอกไว้ → ที่ระบบเดิมบันทึก → วันที่กดปิดสัญญา
  const returnedDate = c.collectionStatus === "returned" ? bangkokISO(c.returnedAt ?? all.find((p) => /รับคืนสินค้า/.test(p.notes ?? ""))?.paidAt ?? c.closedAt) : null;
  const today = new Date();
  const { buyer, guarantor } = await getParties(c);
  const collectionDate = c.plan?.collectionDate ?? c.plan?.dueDate ?? null;

  const paid = payments.filter((p) => p.status === "paid");
  const pending = payments.filter((p) => p.status !== "paid");
  const sum = (a: typeof payments) => a.reduce((s, p) => s + (p.amount ?? 0), 0);
  const overdue = (p: (typeof payments)[number]) => p.status !== "paid" && !!p.dueDate && p.dueDate < today;
  const nOverdue = payments.filter(overdue).length;

  const stats = [
    { label: "ยอดรวมสัญญา", value: baht(c.plan?.total) },
    { label: "เงินดาวน์", value: baht(c.plan?.downPayment) },
    { label: "ผ่อน/งวด", value: `${baht(c.plan?.installmentAmount)} × ${c.plan?.periods ?? 0}` },
    { label: "ชำระแล้ว", value: `${baht(sum(paid))} (${paid.length} งวด)` },
    { label: "คงเหลือ", value: `${baht(l?.balanceCalc ?? sum(pending))} (${pending.length} งวด)` },
    { label: "ค้างชำระ", value: nOverdue ? `${nOverdue} งวด` : "ไม่มี", warn: nOverdue > 0 },
  ];

  return (
    <div className="space-y-5">
      {/* มือถือ: หัวแบบแอป */}
      <div className="md:hidden">
        <div className="flex items-center gap-3">
          <Link href="/checker-customers" aria-label="กลับ" className="grid size-10 shrink-0 place-items-center rounded-full bg-white shadow-sm active:bg-canvas"><ArrowLeft className="size-5" /></Link>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold">ตารางผ่อนชำระ</h2>
            <p className="truncate text-xs text-muted">สัญญา {c.contractNumber} · {contractStatusText(c.status, c.collectionStatus)} · {fmt(c.contractDate)}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2">
          {l && l.pendingCount > 0 && <RecordPaymentButton id={id} contractNumber={c.contractNumber} amount={c.plan?.installmentAmount ?? 0} collectors={staff.collectors} defaultCollector={c.staff?.collector?.legacyId != null ? String(c.staff.collector.legacyId) : undefined} />}
          <Button asChild variant="outline"><a href={`/print/contracts/${id}`} target="_blank" rel="noreferrer"><Printer className="size-4" />พิมพ์ใบสัญญา</a></Button>
          <Button asChild variant="outline"><Link href={`/contracts/${id}`}><FileText className="size-4" />รายละเอียดสัญญา</Link></Button>
        </div>
      </div>

      {/* จอใหญ่ */}
      <Card className="hidden flex-wrap items-center justify-between gap-3 md:flex">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm"><Link href="/checker-customers"><ArrowLeft className="size-4" />กลับ</Link></Button>
          <div>
            <h2 className="text-xl font-bold">ตารางผ่อนชำระ · สัญญา {c.contractNumber}</h2>
            <p className="text-sm text-muted">{contractStatusText(c.status, c.collectionStatus)} · ทำสัญญา {fmt(c.contractDate)}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {l && l.pendingCount > 0 && <RecordPaymentButton id={id} contractNumber={c.contractNumber} amount={c.plan?.installmentAmount ?? 0} collectors={staff.collectors} defaultCollector={c.staff?.collector?.legacyId != null ? String(c.staff.collector.legacyId) : undefined} />}
          <Button asChild variant="outline"><a href={`/print/contracts/${id}`} target="_blank" rel="noreferrer"><Printer className="size-4" />พิมพ์ใบสัญญา</a></Button>
          <Button asChild variant="outline"><Link href={`/contracts/${id}`}><FileText className="size-4" />รายละเอียดสัญญา</Link></Button>
        </div>
      </Card>

      {/* มือถือ: ความคืบหน้า */}
      <Card className="space-y-3 md:hidden">
        <div className="flex items-end justify-between">
          <div><p className="text-xs text-muted">คงเหลือ</p><p className="text-2xl font-bold">{baht(l?.balanceCalc ?? sum(pending))}</p></div>
          <p className="text-right text-xs text-muted">ชำระแล้ว {paid.length}/{payments.length} งวด<br />{baht(sum(paid))}</p>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuemin={0} aria-valuemax={payments.length} aria-valuenow={paid.length}>
          <div className="h-full rounded-full bg-brand" style={{ width: `${payments.length ? Math.round((paid.length / payments.length) * 100) : 0}%` }} />
        </div>
        {nOverdue > 0 && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-600">ค้างชำระ {nOverdue} งวด</p>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <PartyCard title="ข้อมูลผู้ซื้อ" icon={User} tone="bg-sky-100 text-sky-700" p={buyer} href={buyer?.id ? `/customers/${buyer.id}` : undefined} />
        <PartyCard title="ข้อมูลผู้ค้ำประกัน" icon={ShieldCheck} tone="bg-amber-100 text-amber-700" p={guarantor} href={guarantor?.id ? `/customers/${guarantor.id}` : undefined} />
        <Card className="space-y-3 lg:col-span-2 xl:col-span-1">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-full bg-brand-soft text-emerald-700"><Package className="size-4" /></span>
            <h3 className="font-semibold">รายละเอียดสัญญา</h3>
          </div>
          <p className="font-medium">{c.product?.name ?? "-"}{c.product?.model ? <span className="font-normal text-muted"> · รุ่น {c.product.model}</span> : null}</p>
          {c.product?.serialNumber && <p className="text-xs text-muted">S/N {c.product.serialNumber}</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted">ราคารวม</dt><dd className="text-right font-medium">{baht(c.plan?.total)}</dd>
            <dt className="text-muted">ดาวน์</dt><dd className="text-right font-medium">{baht(c.plan?.downPayment)}</dd>
            <dt className="text-muted">ผ่อน</dt><dd className="text-right font-medium">{baht(c.plan?.installmentAmount)} × {c.plan?.periods ?? 0} เดือน</dd>
            <dt className="text-muted">คนขาย</dt><dd className="text-right">{c.staff?.salesperson?.name ?? "-"}</dd>
            <dt className="text-muted">เช็คเกอร์</dt><dd className="text-right">{c.staff?.inspector?.name ?? "-"}</dd>
            <dt className="text-muted">พนักงานเก็บเงิน</dt><dd className="text-right">{c.staff?.collector?.name ?? c.line ?? "-"}</dd>
            <dt className="text-muted">วันที่นัดเก็บ</dt><dd className="text-right">{fmt(collectionDate)}</dd>
          </dl>
        </Card>
      </div>

      <Card>
        <h3 className="mb-3 font-semibold">จัดการสถานะ</h3>
        <div className="max-w-xl"><StatusPanel id={id} status={c.status} collectionStatus={c.collectionStatus ?? "normal"} discount={c.discount ?? null} returnedDate={returnedDate} /></div>
      </Card>

      <div className="grid grid-cols-3 gap-2 md:grid-cols-3 md:gap-3 xl:grid-cols-6">
        {stats.map((s, i) => (
          <Card key={s.label} className={cn("p-4", i >= 3 && "hidden md:block")}>
            <p className="text-xs text-muted">{s.label}</p>
            <p className={cn("mt-1 break-words text-sm font-bold md:text-base", s.warn && "text-red-600")}>{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <h3 className="mb-3 font-semibold md:mb-4">งวดทั้งหมด ({payments.length})</h3>
        {all.length === 0 ? <p className="py-10 text-center text-sm text-muted">ไม่มีตารางงวดของสัญญานี้</p> : (
          <>
          <ul className="space-y-2 md:hidden">
            {all.map((p) => {
              const late = overdue(p);
              const done = p.status === "paid";
              return (
                <li key={p.legacyId} className={cn("flex items-center gap-3 rounded-2xl border p-3", late ? "border-red-200 bg-red-50" : done ? "border-line bg-white" : "border-line bg-canvas/50")}>
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold", done ? "bg-brand text-white" : late ? "bg-red-100 text-red-700" : "bg-white text-ink shadow-sm")}>{p.seq === 0 ? "ดาวน์" : p.seq}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold tabular-nums">{baht(p.amount)}</p>
                    <p className={cn("text-xs", late ? "font-medium text-red-600" : "text-muted")}>{p.seq === 0 ? "เงินดาวน์ (งวดที่ 0)" : `ครบกำหนด ${fmt(p.dueDate)}`}</p>
                    {done && <p className="truncate text-xs text-muted">จ่ายเมื่อ {fmt(p.paidAt)}{p.receiptNumber ? ` · ใบเสร็จ ${p.receiptNumber}` : ""}{p.slipId && <> · <a href={`/api/slips/${p.slipId}`} target="_blank" rel="noreferrer" className="font-medium text-sky-700 underline">ดูสลีป</a></>}</p>}
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", done ? "bg-brand-soft text-emerald-800" : late ? "bg-red-100 text-red-700" : "bg-white text-muted")}>
                    {done ? "ชำระแล้ว" : late ? "เกินกำหนด" : "รอชำระ"}
                  </span>
                </li>
              );
            })}
            <li className="flex justify-between rounded-2xl bg-canvas px-4 py-3 text-sm font-medium"><span>รวม {payments.length} งวด</span><span>{baht(sum(payments))}</span></li>
          </ul>
          <div className="hidden overflow-x-auto rounded-xl border border-ink/25 md:block">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="bg-canvas text-xs text-ink/70">
                <tr>{["งวดที่", "ครบกำหนด", "จำนวนเงิน", "สถานะ", "วันที่ชำระ", "เลขที่ใบเสร็จ", "สลีป"].map((h) => <th key={h} className={cn(cell, "font-medium")}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {all.map((p) => {
                  const late = overdue(p);
                  return (
                    <tr key={p.legacyId} className={cn("odd:bg-white even:bg-canvas/40", late && "!bg-red-50")}>
                      <td className={cn(cell, "text-center")}>{p.seq === 0 ? "0 (ดาวน์)" : p.seq}</td>
                      <td className={cn(cell, late && "font-medium text-red-600")}>{fmt(p.dueDate)}</td>
                      <td className={cn(cell, "text-right tabular-nums")}>{baht(p.amount)}</td>
                      <td className={cn(cell, "text-center")}>
                        <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", p.status === "paid" ? "bg-brand-soft text-emerald-800" : late ? "bg-red-100 text-red-700" : "bg-canvas text-muted")}>
                          {p.status === "paid" ? "ชำระแล้ว" : late ? "เกินกำหนด" : "รอชำระ"}
                        </span>
                      </td>
                      <td className={cn(cell, "text-muted")}>{fmt(p.paidAt)}</td>
                      <td className={cn(cell, "text-muted")}>{p.receiptNumber ?? "-"}</td>
                      <td className={cn(cell, "text-center")}>{p.slipId ? <a href={`/api/slips/${p.slipId}`} target="_blank" rel="noreferrer" className="font-medium text-sky-700 underline">ดูสลีป</a> : <span className="text-muted">-</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-canvas font-medium">
                <tr>
                  <td className={cn(cell, "text-center")} colSpan={2}>รวม</td>
                  <td className={cn(cell, "text-right tabular-nums")}>{baht(sum(payments))}</td>
                  <td className={cell} colSpan={4}>ชำระแล้ว {baht(sum(paid))} · คงเหลือ {baht(sum(pending))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          </>
        )}
      </Card>
    </div>
  );
}

export default function Page({ params }: PageProps<"/contracts/[id]/schedule">) {
  return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><Schedule params={params} /></Suspense>;
}
