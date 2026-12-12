import Link from "next/link";
import { ChevronLeft, ChevronRight, Phone, Search, SearchX } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { CUSTOMER_PAGE_SIZE, listCustomers, type CustomerFilter, type CustomerRow, type RoleStat } from "@/lib/customers";
import { FilterForm } from "@/components/ui/filter-form";

const num = new Intl.NumberFormat("th-TH");
const baht = (n: number) => `฿${num.format(n)}`;

/** 1-2345-67890-12-3 */
export const fmtIdCard = (v: string | null) => (v && /^\d{13}$/.test(v) ? `${v[0]}-${v.slice(1, 5)}-${v.slice(5, 10)}-${v.slice(10, 12)}-${v[12]}` : v || "-");

function href(q: string, filter: CustomerFilter, page: number) {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (filter !== "all") p.set("filter", filter);
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `/customers?${s}` : "/customers";
}

type Tab = { key: CustomerFilter; label: string; n: number };

function Tabs({ tabs, q, filter, segmented }: { tabs: Tab[]; q: string; filter: CustomerFilter; segmented?: boolean }) {
  return (
    <nav className={cn(segmented ? "grid grid-cols-4 gap-1 rounded-2xl bg-white p-1 shadow-sm" : "flex flex-wrap gap-2")} aria-label="กรองลูกค้า">
      {tabs.map((t) =>
        segmented ? (
          <Link key={t.key} href={href(q, t.key, 1)} aria-current={t.key === filter ? "page" : undefined}
            className={cn("flex min-w-0 flex-col items-center rounded-xl px-1 py-1.5 text-center leading-tight", t.key === filter ? "bg-ink text-white" : "text-muted active:bg-canvas")}>
            <span className="w-full truncate text-[13px] font-medium">{t.label}</span>
            <span className="text-xs opacity-70">{num.format(t.n)}</span>
          </Link>
        ) : (
          <Link key={t.key} href={href(q, t.key, 1)} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm", t.key === filter ? "bg-ink text-white" : "bg-canvas text-muted hover:text-ink")}>
            {t.label} <span className="opacity-70">{num.format(t.n)}</span>
          </Link>
        ))}
    </nav>
  );
}

function SearchForm({ q, filter, className, inputClass }: { q: string; filter: CustomerFilter; className?: string; inputClass: string }) {
  return (
    <FilterForm action="/customers" role="search" className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input name="q" defaultValue={q} placeholder="ค้นหาชื่อ / ชื่อเล่น / เลขบัตร / เบอร์ / ที่อยู่" enterKeyHint="search" className={inputClass} />
      {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
    </FilterForm>
  );
}

function Roles({ r }: { r: CustomerRow }) {
  const chips: React.ReactNode[] = [];
  if (r.buyer.n) chips.push(<span key="b" className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand">ผู้ซื้อ {r.buyer.n}</span>);
  if (r.guarantor.n) chips.push(<span key="g" className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">ผู้ค้ำ {r.guarantor.n}</span>);
  return <div className="flex flex-wrap gap-1">{chips.length ? chips : <span className="text-xs text-muted">ยังไม่มีสัญญา</span>}</div>;
}

const outstanding = (b: RoleStat) => b.outstanding;
const name = (r: CustomerRow) => `${r.title ?? ""}${r.fullName}`;

function MobileCard({ r }: { r: CustomerRow }) {
  return (
    <Link href={`/customers/${r.id}`} className="block rounded-2xl bg-white p-4 shadow-sm active:bg-canvas">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{name(r)}{r.nickname && <span className="font-normal text-muted"> ({r.nickname})</span>}</p>
          <p className="text-xs text-muted">{r.code ? `รหัส ${r.code} · ` : ""}{r.age ? `อายุ ${r.age} ปี` : ""}</p>
        </div>
        <Roles r={r} />
      </div>
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex gap-2"><dt className="w-16 shrink-0 text-muted">เลขบัตร</dt><dd className="tabular-nums">{fmtIdCard(r.idCard)}</dd></div>
        <div className="flex gap-2"><dt className="w-16 shrink-0 text-muted">เบอร์โทร</dt><dd>{r.phones.length ? r.phones.join(", ") : "-"}</dd></div>
        <div className="flex gap-2"><dt className="w-16 shrink-0 text-muted">ที่อยู่</dt><dd className="min-w-0">{r.address || "-"}</dd></div>
      </dl>
      {outstanding(r.buyer) > 0 && <p className="mt-2 text-xs text-muted">ยอดคงเหลือที่ต้องผ่อน <span className="font-medium text-ink">{baht(r.buyer.outstanding)}</span></p>}
    </Link>
  );
}

export async function CustomerList({ q, filter, page }: { q: string; filter: CustomerFilter; page: number }) {
  const { rows, total, pages, tabs: c } = await listCustomers({ q, filter, page });
  const tabs: Tab[] = [
    { key: "all", label: "ทั้งหมด", n: c.all },
    { key: "buyer", label: "ผู้ซื้อ", n: c.buyer },
    { key: "guarantor", label: "ผู้ค้ำ", n: c.guarantor },
    { key: "none", label: "ไม่มีสัญญา", n: c.none },
  ];
  const summary = `${num.format(total)} ราย · หน้า ${page}/${pages}`;
  const pager = (cls: string) => (
    <div className={cn("flex gap-2", cls)}>
      {page > 1 && <Link href={href(q, filter, page - 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink"><ChevronLeft className="size-4" />ก่อนหน้า</Link>}
      {page < pages && <Link href={href(q, filter, page + 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink">ถัดไป<ChevronRight className="size-4" /></Link>}
    </div>
  );

  return (
    <>
      <div className="md:hidden">
        <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 space-y-3 bg-canvas/95 px-4 pb-3 pt-1 backdrop-blur">
          <SearchForm q={q} filter={filter} inputClass="h-11 w-full rounded-2xl bg-white pl-10 pr-4 text-base shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-brand" />
          <Tabs tabs={tabs} q={q} filter={filter} segmented />
        </div>
        {rows.length === 0 ? (
          <div className="grid place-items-center py-20 text-center text-muted"><SearchX className="size-10 opacity-50" /><p className="mt-3">ไม่พบลูกค้าที่ตรงกับเงื่อนไข</p></div>
        ) : (
          <div className="space-y-3 pb-16">
            <p className="px-1 text-xs text-muted">{summary}</p>
            {rows.map((r) => <MobileCard key={r.id} r={r} />)}
            {pager("justify-between text-sm text-muted")}
          </div>
        )}
      </div>

      <Card className="hidden space-y-4 md:block">
        <div className="flex items-center justify-between gap-3">
          <Tabs tabs={tabs} q={q} filter={filter} />
          <SearchForm q={q} filter={filter} className="w-80" inputClass="w-full rounded-full bg-canvas py-2 pl-9 pr-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand" />
        </div>
        {rows.length === 0 ? (
          <p className="py-16 text-center text-muted">ไม่พบลูกค้าที่ตรงกับเงื่อนไข</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  {["ลำดับ", "รหัส", "ชื่อ-นามสกุล", "อายุ", "เลขบัตรประชาชน", "เบอร์โทร", "ที่อยู่", "สถานะ", "คงเหลือ"].map((h, i) => (
                    <th key={h} className={cn("px-3 py-2 font-medium", i === 8 && "text-right")}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} className="border-t border-line align-top hover:bg-canvas/50">
                    <td className="px-3 py-3 text-muted">{(page - 1) * CUSTOMER_PAGE_SIZE + i + 1}</td>
                    <td className="px-3 py-3 text-muted">{r.code ?? "-"}</td>
                    <td className="px-3 py-3">
                      <Link href={`/customers/${r.id}`} className="font-medium hover:underline">{name(r)}</Link>
                      {r.nickname && <span className="text-muted"> ({r.nickname})</span>}
                    </td>
                    <td className="px-3 py-3">{r.age ?? "-"}</td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums">{fmtIdCard(r.idCard)}</td>
                    <td className="px-3 py-3">
                      {r.phones.length ? r.phones.map((p) => <div key={p} className="flex items-center gap-1 whitespace-nowrap"><Phone className="size-3 text-muted" />{p}</div>) : "-"}
                    </td>
                    <td className="max-w-[260px] px-3 py-3 text-muted">{r.address || "-"}</td>
                    <td className="px-3 py-3"><Roles r={r} /></td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">{r.buyer.outstanding > 0 ? baht(r.buyer.outstanding) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between text-sm text-muted"><span>{summary}</span>{pager("")}</div>
      </Card>
    </>
  );
}
