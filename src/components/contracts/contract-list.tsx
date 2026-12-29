import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight, Search, SearchX } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ContractRowActions } from "./contract-row-actions";
import { contractStatusText, listContracts, STATUS_LABEL, type ContractRow, type ContractStatus } from "@/lib/contracts";
import { FilterForm } from "@/components/ui/filter-form";

const statusLabel = STATUS_LABEL;
const statusStyle: Record<ContractStatus, string> = {
  active: "bg-brand-soft text-emerald-800",
  completed: "bg-sky-50 text-sky-700",
  closed: "bg-canvas text-muted",
};

const baht = new Intl.NumberFormat("th-TH");
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("th-TH", { day: "2-digit", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }) : "-";

function href(q: string, status: string | undefined, page: number) {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (status) p.set("status", status);
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `/contracts?${s}` : "/contracts";
}

type Tab = { key: ContractStatus | undefined; label: string; n: number };

function StatusTabs({ tabs, q, status, className, segmented }: { tabs: Tab[]; q: string; status?: ContractStatus; className?: string; segmented?: boolean }) {
  if (segmented) {
    // มือถือ: แบ่งช่องเท่ากันให้พอดีจอ (ไม่ต้องเลื่อนข้าง) ชื่อบนจำนวนล่าง
    return (
      <nav className={cn("grid grid-cols-4 gap-1 rounded-2xl bg-white p-1 shadow-sm", className)} aria-label="กรองตามสถานะ">
        {tabs.map((t) => (
          <Link
            key={t.label}
            href={href(q, t.key, 1)}
            aria-current={t.key === status ? "page" : undefined}
            className={cn("flex min-w-0 flex-col items-center rounded-xl px-1 py-1.5 text-center leading-tight transition-colors", t.key === status ? "bg-ink text-white" : "text-muted active:bg-canvas")}
          >
            <span className="w-full truncate text-[13px] font-medium">{t.label}</span>
            <span className="text-xs opacity-70">{baht.format(t.n)}</span>
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav className={cn("flex gap-2", className)} aria-label="กรองตามสถานะ">
      {tabs.map((t) => (
        <Link
          key={t.label}
          href={href(q, t.key, 1)}
          className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm", t.key === status ? "bg-ink text-white" : "bg-canvas text-muted hover:text-ink")}
        >
          {t.label} <span className="opacity-70">{baht.format(t.n)}</span>
        </Link>
      ))}
    </nav>
  );
}

function SearchForm({ q, status, className, inputClass }: { q: string; status?: ContractStatus; className?: string; inputClass: string }) {
  return (
    <FilterForm action="/contracts" role="search" className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input name="q" defaultValue={q} placeholder="เลขสัญญา / ชื่อลูกค้า / เบอร์โทร" enterKeyHint="search" className={inputClass} />
      {status && <input type="hidden" name="status" value={status} />}
    </FilterForm>
  );
}

/** การ์ดสัญญาสำหรับมือถือ: แตะทั้งใบเพื่อเปิดรายละเอียด, เมนู ⋯ มุมขวาบน */
function MobileCard({ r }: { r: ContractRow }) {
  const pct = r.installmentCount > 0 ? Math.round((r.paidCount / r.installmentCount) * 100) : 0;
  return (
    <article className="relative rounded-2xl bg-white shadow-sm transition-transform active:scale-[0.99]">
      <Link href={`/contracts/${r.id}`} className="block rounded-2xl p-4 pr-12 outline-none focus-visible:ring-2 focus-visible:ring-brand">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-bold">{r.contractNumber}</span>
          {r.hasIssues && <AlertTriangle className="size-3.5 text-amber-500" aria-label="ข้อมูลต้องตรวจสอบ" />}
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", statusStyle[r.status])}>{contractStatusText(r.status, r.collectionStatus)}</span>
        </div>

        <p className="mt-2.5 font-semibold leading-snug">{r.customerName}</p>
        <p className="text-xs text-muted">{[r.phone, fmtDate(r.contractDate)].filter(Boolean).join(" · ")}</p>
        <p className="mt-1 line-clamp-1 text-sm text-muted">{r.productName}</p>

        <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-canvas px-3 py-2.5">
          <div>
            <p className="text-xs text-muted">ผ่อน/เดือน</p>
            <p className="font-semibold">฿{baht.format(r.installmentAmount)} <span className="text-xs font-normal text-muted">× {r.periods}</span></p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted">คงเหลือ</p>
            <p className="font-semibold">฿{baht.format(r.remaining)}</p>
          </div>
        </div>

        {r.installmentCount > 0 && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-xs text-muted">
              <span>ชำระแล้ว {r.paidCount}/{r.installmentCount} งวด</span>
              <span>{pct}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}

        <p className="mt-3 truncate text-xs text-muted">
          ขาย {r.salesperson ?? "-"} · ตรวจ {r.inspector ?? "-"} · สาย {r.line ?? "-"}
        </p>
      </Link>
      <div className="absolute right-1.5 top-2"><ContractRowActions id={r.id} contractNumber={r.contractNumber} customerName={r.customerName} /></div>
    </article>
  );
}

export async function ContractList({ q, status, page }: { q: string; status?: ContractStatus; page: number }) {
  const { rows, total, counts, pages } = await listContracts({ q, status, page });
  const all = counts.active + counts.completed + counts.closed;
  const tabs: Tab[] = [
    { key: undefined, label: "ทั้งหมด", n: all },
    { key: "active", label: statusLabel.active, n: counts.active },
    { key: "completed", label: statusLabel.completed, n: counts.completed },
    { key: "closed", label: statusLabel.closed, n: counts.closed },
  ];
  const summary = `${baht.format(total)} รายการ · หน้า ${page}/${pages}`;

  return (
    <>
      {/* ---------- มือถือ: ดูเหมือนแอป (การ์ด + แถบกรองลอยด้านบน) ---------- */}
      <div className="md:hidden">
        <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 space-y-3 bg-canvas/95 px-4 pb-3 pt-1 backdrop-blur">
          <SearchForm
            q={q}
            status={status}
            inputClass="h-11 w-full rounded-2xl bg-white pl-10 pr-4 text-base shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-brand"
          />
          <StatusTabs tabs={tabs} q={q} status={status} segmented />
        </div>

        {rows.length === 0 ? (
          <div className="grid place-items-center py-20 text-center text-muted">
            <SearchX className="size-10 opacity-50" />
            <p className="mt-3">ไม่พบสัญญาที่ตรงกับเงื่อนไข</p>
          </div>
        ) : (
          <div className="space-y-3 pb-16">
            <p className="px-1 text-xs text-muted">{summary}</p>
            {rows.map((r) => <MobileCard key={r.id} r={r} />)}
            <div className="grid grid-cols-2 gap-3 pt-1">
              {page > 1 ? (
                <Link href={href(q, status, page - 1)} className="inline-flex h-11 items-center justify-center gap-1 rounded-full bg-white text-sm font-medium shadow-sm active:bg-canvas"><ChevronLeft className="size-4" />ก่อนหน้า</Link>
              ) : <span />}
              {page < pages && (
                <Link href={href(q, status, page + 1)} className="inline-flex h-11 items-center justify-center gap-1 rounded-full bg-ink text-sm font-medium text-white active:opacity-90">ถัดไป<ChevronRight className="size-4" /></Link>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ---------- เดสก์ท็อป: ตาราง ---------- */}
      <Card className="hidden space-y-4 md:block">
        <div className="flex items-center justify-between gap-3">
          <StatusTabs tabs={tabs} q={q} status={status} className="flex-wrap" />
          <SearchForm
            q={q}
            status={status}
            className="w-72"
            inputClass="w-full rounded-full bg-canvas py-2 pl-9 pr-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand"
          />
        </div>

        {rows.length === 0 ? (
          <p className="py-16 text-center text-muted">ไม่พบสัญญาที่ตรงกับเงื่อนไข</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  {["เลขสัญญา", "วันที่", "ลูกค้า", "สินค้า", "ยอดรวม", "ผ่อน/เดือน", "คงเหลือ", "พนักงานขาย / ผู้ตรวจสอบ / สาย", "สถานะ", ""].map((c, i) => (
                    <th key={c || "actions"} className={cn("px-3 py-2 font-medium", i >= 4 && i <= 6 && "text-right")}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-canvas/50">
                    <td className="whitespace-nowrap px-3 py-3 font-medium">
                      {r.contractNumber}
                      {r.hasIssues && <AlertTriangle className="ml-1.5 inline size-3.5 text-amber-500" aria-label="ข้อมูลต้องตรวจสอบ" />}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{fmtDate(r.contractDate)}</td>
                    <td className="px-3 py-3">
                      <div>{r.customerName}</div>
                      {r.phone && <div className="text-xs text-muted">{r.phone}</div>}
                    </td>
                    <td className="max-w-64 truncate px-3 py-3 text-muted" title={r.productName}>{r.productName}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">฿{baht.format(r.total)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      ฿{baht.format(r.installmentAmount)}
                      <div className="text-xs text-muted">× {r.periods} งวด</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-medium">฿{baht.format(r.remaining)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs leading-5 text-muted">
                      <div><span className="inline-block w-14">ขาย</span>{r.salesperson ?? "-"}</div>
                      <div><span className="inline-block w-14">ตรวจสอบ</span>{r.inspector ?? "-"}</div>
                      <div><span className="inline-block w-14">สาย</span>{r.line ?? "-"}</div>
                    </td>
                    <td className="px-3 py-3">
                      <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", statusStyle[r.status])}>{contractStatusText(r.status, r.collectionStatus)}</span>
                    </td>
                    <td className="px-1 py-3"><ContractRowActions id={r.id} contractNumber={r.contractNumber} customerName={r.customerName} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between text-sm text-muted">
          <span>{summary}</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={href(q, status, page - 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink"><ChevronLeft className="size-4" />ก่อนหน้า</Link>}
            {page < pages && <Link href={href(q, status, page + 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink">ถัดไป<ChevronRight className="size-4" /></Link>}
          </div>
        </div>
      </Card>
    </>
  );
}
