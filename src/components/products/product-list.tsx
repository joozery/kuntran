import Link from "next/link";
import { ChevronLeft, ChevronRight, FileText, Search, SearchX } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { thDate } from "@/lib/format";
import { listProducts, PRODUCT_PAGE_SIZE, PRODUCT_STATUS_LABEL, type ProductFilter, type ProductRow } from "@/lib/products";
import { ProductRowActions } from "./product-actions";
import { FilterForm } from "@/components/ui/filter-form";

const baht = new Intl.NumberFormat("th-TH");
const money = (n: number | null) => (n === null ? "-" : baht.format(n));

function href(q: string, filter: ProductFilter, page: number) {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (filter !== "all") p.set("filter", filter);
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `/products?${s}` : "/products";
}

type Tab = { key: ProductFilter; label: string; n: number };

function Tabs({ tabs, q, filter, className, segmented }: { tabs: Tab[]; q: string; filter: ProductFilter; className?: string; segmented?: boolean }) {
  if (segmented) {
    return (
      <nav className={cn("grid grid-cols-3 gap-1 rounded-2xl bg-white p-1 shadow-sm", className)} aria-label="กรองสินค้า">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={href(q, t.key, 1)}
            aria-current={t.key === filter ? "page" : undefined}
            className={cn("flex min-w-0 flex-col items-center rounded-xl px-1 py-1.5 text-center leading-tight transition-colors", t.key === filter ? "bg-ink text-white" : "text-muted active:bg-canvas")}
          >
            <span className="w-full truncate text-[13px] font-medium">{t.label}</span>
            <span className="text-xs opacity-70">{baht.format(t.n)}</span>
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav className={cn("flex gap-2", className)} aria-label="กรองสินค้า">
      {tabs.map((t) => (
        <Link key={t.key} href={href(q, t.key, 1)} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm", t.key === filter ? "bg-ink text-white" : "bg-canvas text-muted hover:text-ink")}>
          {t.label} <span className="opacity-70">{baht.format(t.n)}</span>
        </Link>
      ))}
    </nav>
  );
}

function SearchForm({ q, filter, className, inputClass }: { q: string; filter: ProductFilter; className?: string; inputClass: string }) {
  return (
    <FilterForm action="/products" role="search" className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input name="q" defaultValue={q} placeholder="ค้นหาชื่อ / รุ่น / S/N" enterKeyHint="search" className={inputClass} />
      {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
    </FilterForm>
  );
}

function Badge({ r }: { r: ProductRow }) {
  return r.contractCount > 0 ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-700"><FileText className="size-3" />{r.contractCount} สัญญา</span>
  ) : (
    <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-emerald-800">ยังไม่มีสัญญา</span>
  );
}

function MobileCard({ r }: { r: ProductRow }) {
  return (
    <article className="relative rounded-2xl bg-white shadow-sm transition-transform active:scale-[0.99]">
      <Link href={`/products/${r.id}`} className="block rounded-2xl p-4 pr-12 outline-none focus-visible:ring-2 focus-visible:ring-brand">
        <p className="line-clamp-2 font-semibold leading-snug">{r.name}</p>
        <p className="mt-1 text-xs text-muted">{r.category ?? "-"}</p>
        <p className="mt-1 text-xs text-muted">
          {r.shop ? `ร้าน ${r.shop} · ` : ""}{r.costPrice !== null ? `ทุน ฿${baht.format(r.costPrice)} · ` : ""}รับ 1 · ขาย {r.contractCount > 0 ? 1 : 0} · คงเหลือ {r.contractCount > 0 ? 0 : 1}
          {r.contractNumber ? ` · สัญญา ${r.contractNumber}` : ""}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-lg font-bold">฿{baht.format(r.price)}</span>
          <div className="flex items-center gap-1.5">
            {r.status === "inactive" && <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-medium text-muted">{PRODUCT_STATUS_LABEL.inactive}</span>}
            <Badge r={r} />
          </div>
        </div>
      </Link>
      <div className="absolute right-1.5 top-2"><ProductRowActions product={r} /></div>
    </article>
  );
}

export async function ProductList({ q, filter, page }: { q: string; filter: ProductFilter; page: number }) {
  const { rows, stock, total, pages, tabs: c } = await listProducts({ q, filter, page });
  const tabs: Tab[] = [
    { key: "all", label: "ทั้งหมด", n: c.all },
    { key: "available", label: "ยังไม่มีสัญญา", n: c.available },
    { key: "sold", label: "มีสัญญาแล้ว", n: c.sold },
  ];
  const summary = `${baht.format(total)} รายการ · รับ ${baht.format(stock.received)} · ขาย ${baht.format(stock.sold)} · คงเหลือ ${baht.format(stock.remaining)} · หน้า ${page}/${pages}`;

  return (
    <>
      {/* มือถือ */}
      <div className="md:hidden">
        <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 space-y-3 bg-canvas/95 px-4 pb-3 pt-1 backdrop-blur">
          <SearchForm q={q} filter={filter} inputClass="h-11 w-full rounded-2xl bg-white pl-10 pr-4 text-base shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-brand" />
          <Tabs tabs={tabs} q={q} filter={filter} segmented />
        </div>
        {rows.length === 0 ? (
          <div className="grid place-items-center py-20 text-center text-muted"><SearchX className="size-10 opacity-50" /><p className="mt-3">ไม่พบสินค้าที่ตรงกับเงื่อนไข</p></div>
        ) : (
          <div className="space-y-3 pb-16">
            <p className="px-1 text-xs text-muted">{summary}</p>
            {rows.map((r) => <MobileCard key={r.id} r={r} />)}
            <div className="grid grid-cols-2 gap-3 pt-1">
              {page > 1 ? <Link href={href(q, filter, page - 1)} className="inline-flex h-11 items-center justify-center gap-1 rounded-full bg-white text-sm font-medium shadow-sm active:bg-canvas"><ChevronLeft className="size-4" />ก่อนหน้า</Link> : <span />}
              {page < pages && <Link href={href(q, filter, page + 1)} className="inline-flex h-11 items-center justify-center gap-1 rounded-full bg-ink text-sm font-medium text-white active:opacity-90">ถัดไป<ChevronRight className="size-4" /></Link>}
            </div>
          </div>
        )}
      </div>

      {/* เดสก์ท็อป */}
      <Card className="hidden space-y-4 md:block">
        <div className="flex items-center justify-between gap-3">
          <Tabs tabs={tabs} q={q} filter={filter} className="flex-wrap" />
          <SearchForm q={q} filter={filter} className="w-72" inputClass="w-full rounded-full bg-canvas py-2 pl-9 pr-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand" />
        </div>
        {rows.length === 0 ? (
          <p className="py-16 text-center text-muted">ไม่พบสินค้าที่ตรงกับเงื่อนไข</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1280px] text-left text-sm">
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  {[
                    ["ลำดับ", ""], ["ว.ด.ป./รับ", ""], ["รหัสสินค้า", ""], ["สินค้า", ""], ["ร้านค้า", ""], ["สัญญา", ""], ["ราคาต้นทุน", "text-right"],
                    ["ว.ด.ป./ขาย", ""], ["ต้นทุนขาย", "text-right"], ["คงเหลือ", "text-right"], ["รับ", "text-center"], ["ขาย", "text-center"], ["คงเหลือ", "text-center"], ["หมายเหตุ", ""], ["จัดการ", "text-center"],
                  ].map(([h, align], i) => <th key={i} className={cn("whitespace-nowrap px-3 py-2 font-medium", align)}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const sold = r.contractCount > 0;
                  const costSold = sold ? r.costPrice ?? 0 : 0;
                  return (
                    <tr key={r.id} className="border-b border-line/60 hover:bg-canvas/50">
                      <td className="px-3 py-3 text-muted">{(page - 1) * PRODUCT_PAGE_SIZE + i + 1}</td>
                      <td className="whitespace-nowrap px-3 py-3">{thDate(r.receivedDate)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-muted">{r.code ?? "-"}</td>
                      <td className="max-w-xs px-3 py-3"><Link href={`/products/${r.id}`} className="line-clamp-2 font-medium hover:underline">{r.name}</Link></td>
                      <td className="whitespace-nowrap px-3 py-3">{r.shop ?? "-"}</td>
                      <td className="whitespace-nowrap px-3 py-3">
                        {r.contractNumber ? <>{r.contractNumber}{r.contractCount > 1 && <span className="ml-1 text-xs text-muted">(+{r.contractCount - 1})</span>}</> : "-"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right">{money(r.costPrice)}</td>
                      <td className="whitespace-nowrap px-3 py-3">{sold ? thDate(r.soldDate) : "-"}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right">{sold ? money(costSold) : "-"}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right">{money(sold ? 0 : r.costPrice ?? 0)}</td>
                      <td className="px-3 py-3 text-center">1</td>
                      <td className={cn("px-3 py-3 text-center font-medium", sold && "text-emerald-700")}>{sold ? 1 : 0}</td>
                      <td className={cn("px-3 py-3 text-center font-medium", !sold && "text-emerald-700")}>{sold ? 0 : 1}</td>
                      <td className="max-w-40 truncate px-3 py-3 text-muted" title={r.remarks ?? undefined}>{r.remarks ?? ""}</td>
                      <td className="px-1 py-3 text-center"><ProductRowActions product={r} /></td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-line bg-canvas/60 font-semibold">
                  <td colSpan={6} className="px-3 py-3 text-right">รวมทั้งหมด {baht.format(total)} รายการ</td>
                  <td className="px-3 py-3 text-right">{money(stock.costTotal)}</td>
                  <td />
                  <td className="px-3 py-3 text-right">{money(stock.costSold)}</td>
                  <td className="px-3 py-3 text-right">{money(stock.costRemaining)}</td>
                  <td className="px-3 py-3 text-center">{baht.format(stock.received)}</td>
                  <td className="px-3 py-3 text-center">{baht.format(stock.sold)}</td>
                  <td className="px-3 py-3 text-center">{baht.format(stock.remaining)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between text-sm text-muted">
          <span>{summary}</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={href(q, filter, page - 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink"><ChevronLeft className="size-4" />ก่อนหน้า</Link>}
            {page < pages && <Link href={href(q, filter, page + 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink">ถัดไป<ChevronRight className="size-4" /></Link>}
          </div>
        </div>
      </Card>
    </>
  );
}
