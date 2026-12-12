import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, SearchX } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { thDate } from "@/lib/format";
import { getStaffOptions } from "@/lib/staff";
import { listSalesLedger, SL_PAGE_SIZE, type SalesLedgerQuery, type SalesLedgerRow } from "@/lib/sales-ledger";
import { FilterForm } from "@/components/ui/filter-form";

const num = new Intl.NumberFormat("th-TH");
const money = (n: number) => num.format(n);

function href(p: SalesLedgerQuery, page: number) {
  const sp = new URLSearchParams();
  if (p.q) sp.set("q", p.q);
  if (p.sales !== null) sp.set("sales", String(p.sales));
  if (p.checker !== null) sp.set("checker", String(p.checker));
  if (p.from) sp.set("from", p.from);
  if (p.to) sp.set("to", p.to);
  if (page > 1) sp.set("page", String(page));
  const s = sp.toString();
  return s ? `/sales-ledger?${s}` : "/sales-ledger";
}

const B = "border border-ink/25";
const th = cn(B, "bg-canvas px-3 py-2 text-xs font-medium text-ink/70");
const td = cn(B, "px-3 py-2.5 align-top");

function Filters({ p, sales, checkers, mobile }: { p: SalesLedgerQuery; sales: { value: string; label: string }[]; checkers: { value: string; label: string }[]; mobile?: boolean }) {
  const input = cn("rounded-full bg-canvas px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand", mobile ? "h-11 rounded-2xl bg-white text-base shadow-sm" : "h-10");
  return (
    <FilterForm action="/sales-ledger" role="search" className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[12rem] flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input name="q" defaultValue={p.q} placeholder="ค้นหาสัญญา / ชื่อ / ชื่อเล่น / เบอร์ / ที่อยู่ / สินค้า" enterKeyHint="search" className={cn("w-full pl-10", input)} />
      </div>
      <Select name="sales" aria-label="พนักงานขาย" variant={mobile ? "pill-lg" : "pill"} className="w-full sm:w-48" autoSubmit
        defaultValue={p.sales !== null ? String(p.sales) : ""} emptyLabel="พนักงานขายทุกคน" options={sales} />
      <Select name="checker" aria-label="ผู้ตรวจสอบ" variant={mobile ? "pill-lg" : "pill"} className="w-full sm:w-48" autoSubmit
        defaultValue={p.checker !== null ? String(p.checker) : ""} emptyLabel="ผู้ตรวจสอบทุกคน" options={checkers} />
      <label className="flex items-center gap-1.5 text-xs text-muted">ตั้งแต่<input type="date" name="from" defaultValue={p.from} className={input} /></label>
      <label className="flex items-center gap-1.5 text-xs text-muted">ถึง<input type="date" name="to" defaultValue={p.to} className={input} /></label>
      <button className={cn("shrink-0 rounded-full bg-ink px-5 text-sm font-medium text-white", mobile ? "h-11" : "h-10")}>ค้นหา</button>
      {(p.q || p.sales !== null || p.checker !== null || p.from || p.to) && <Link href="/sales-ledger" className="text-sm text-muted underline">ล้าง</Link>}
    </FilterForm>
  );
}

function MobileCard({ r, n }: { r: SalesLedgerRow; n: number }) {
  return (
    <Link href={`/contracts/${r.id}`} className="block space-y-2 rounded-2xl bg-white p-4 shadow-sm active:bg-canvas">
      <div className="flex items-center justify-between"><p className="font-semibold">{r.contractNumber ?? `#${r.id}`}</p><p className="text-xs text-muted">#{n} · {thDate(r.contractDate)}</p></div>
      <div><p className="font-medium">{r.name}</p><p className="text-xs text-muted">{r.phones.length ? r.phones.join(", ") : "ไม่มีเบอร์"} · {r.address || "ไม่มีที่อยู่"}</p></div>
      <p className="text-sm">{r.product}</p>
      <dl className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-xl bg-canvas p-2"><dt className="text-muted">ราคา</dt><dd className="font-semibold">{money(r.price)}</dd></div>
        <div className="rounded-xl bg-canvas p-2"><dt className="text-muted">เงินดาวน์</dt><dd className="font-semibold">{money(r.down)}</dd></div>
        <div className="rounded-xl bg-canvas p-2"><dt className="text-muted">งวดละ × จำนวน</dt><dd className="font-semibold">{money(r.installment)} × {r.periods}</dd></div>
      </dl>
      <p className="text-xs text-muted">นัดเก็บ {r.collectionDay ? `ทุกวันที่ ${r.collectionDay}` : "-"} · ตรวจสอบ {r.checker ?? "-"} · ขาย {r.salesperson ?? "-"}</p>
    </Link>
  );
}

export async function SalesLedgerList(p: SalesLedgerQuery) {
  const [{ rows, total, totals, pages, validFrom, validTo }, staff] = await Promise.all([listSalesLedger(p), getStaffOptions()]);
  const summary = `${num.format(total)} สัญญา · หน้า ${p.page}/${pages}`;
  const warn = (!validFrom || !validTo) && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">วันที่ไม่ถูกต้อง จึงไม่ได้ใช้เป็นเงื่อนไข</p>;
  const pager = (
    <div className="flex gap-2">
      {p.page > 1 && <Link href={href(p, p.page - 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink"><ChevronLeft className="size-4" />ก่อนหน้า</Link>}
      {p.page < pages && <Link href={href(p, p.page + 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink">ถัดไป<ChevronRight className="size-4" /></Link>}
    </div>
  );
  const start = (p.page - 1) * SL_PAGE_SIZE;
  const heads = ["ลำดับ", "ว.ด.ป.", "สัญญา", "ชื่อ - นามสกุล", "ที่อยู่", "เบอร์โทรศัพท์", "สินค้า", "ราคา", "เงินดาวน์", "งวดละ", "จำนวน", "วันนัดเก็บ", "ตรวจสอบ", "พนักงานขาย", "คีย์%", "ค่าคอม"];
  const right = new Set(["ราคา", "เงินดาวน์", "งวดละ", "จำนวน", "คีย์%", "ค่าคอม"]);

  return (
    <>
      <div className="md:hidden">
        <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 space-y-2 bg-canvas/95 px-4 pb-3 pt-1 backdrop-blur"><Filters p={p} sales={staff.sales} checkers={staff.checkers} mobile /></div>
        {warn}
        {rows.length === 0 ? <div className="grid place-items-center py-20 text-center text-muted"><SearchX className="size-10 opacity-50" /><p className="mt-3">ไม่พบรายการขาย</p></div> : (
          <div className="space-y-3 pb-16">
            <p className="px-1 text-xs text-muted">{summary} · ราคารวม {money(totals.price)}</p>
            {rows.map((r, i) => <MobileCard key={r.id} r={r} n={start + i + 1} />)}
            <div className="flex justify-between text-sm text-muted">{pager}</div>
          </div>
        )}
      </div>

      <Card className="hidden space-y-4 md:block">
        <Filters p={p} sales={staff.sales} checkers={staff.checkers} />
        {warn}
        {rows.length === 0 ? <p className="py-16 text-center text-muted">ไม่พบรายการขาย</p> : (
          <div className="overflow-x-auto rounded-xl border border-ink/25">
            <table className="w-full min-w-[1800px] border-collapse text-left text-sm">
              <thead><tr>{heads.map((h) => <th key={h} className={cn(th, right.has(h) && "text-right", h === "ลำดับ" && "text-center")}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} className="odd:bg-white even:bg-canvas/40 hover:bg-brand/5">
                    <td className={cn(td, "text-center text-muted")}>{start + i + 1}</td>
                    <td className={cn(td, "whitespace-nowrap")}>{thDate(r.contractDate)}</td>
                    <td className={cn(td, "whitespace-nowrap font-medium")}><Link href={`/contracts/${r.id}`} className="hover:underline">{r.contractNumber ?? `#${r.id}`}</Link></td>
                    <td className={cn(td, "min-w-[160px]")}>{r.name}</td>
                    <td className={cn(td, "min-w-[200px] max-w-[260px] text-muted")}>{r.address || "-"}</td>
                    <td className={cn(td, "whitespace-nowrap")}>{r.phones.length ? r.phones.map((x) => <div key={x}>{x}</div>) : "-"}</td>
                    <td className={cn(td, "min-w-[200px] max-w-[280px]")}>{r.product}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{money(r.price)}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{money(r.down)}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{money(r.installment)}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{r.periods}</td>
                    <td className={cn(td, "whitespace-nowrap")}>{r.collectionDay ? <>{thDate(r.collectionDate)}<div className="text-xs text-muted">ทุกวันที่ {r.collectionDay}</div></> : "-"}</td>
                    <td className={cn(td, "whitespace-nowrap")}>{r.checker ?? "-"}</td>
                    <td className={cn(td, "whitespace-nowrap")}>{r.salesperson ?? "-"}</td>
                    <td className={cn(td, "text-right text-muted")}>{r.keyPercent === null ? "-" : `${r.keyPercent}%`}</td>
                    <td className={cn(td, "text-right text-muted")}>{r.commission === null ? "-" : money(r.commission)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-canvas font-medium">
                <tr>
                  <td className={cn(td, "text-center")} colSpan={7}>รวมทั้งหมด {num.format(total)} สัญญา (ทุกหน้าตามเงื่อนไขที่ค้นหา)</td>
                  <td className={cn(td, "text-right tabular-nums")}>{money(totals.price)}</td>
                  <td className={cn(td, "text-right tabular-nums")}>{money(totals.down)}</td>
                  <td className={td} colSpan={7} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between text-sm text-muted"><span>{summary}</span>{pager}</div>
      </Card>
    </>
  );
}
