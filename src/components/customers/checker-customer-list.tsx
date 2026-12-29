import Link from "next/link";
import { ChevronLeft, ChevronRight, CalendarClock, Search, SearchX } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { contractStatusText, STATUS_LABEL, type CollectionStatus, type ContractStatus } from "@/lib/contracts";
import { CC_PAGE_SIZE, listCheckerContracts, type CheckerContractRow, type Person } from "@/lib/checker-customers";
import { fmtIdCard } from "./customer-list";
import { FilterForm } from "@/components/ui/filter-form";

const num = new Intl.NumberFormat("th-TH");
type Params = { q: string; checker: number | null; status: ContractStatus | null; page: number };

function href(p: Params, over: Partial<Params> = {}) {
  const m = { ...p, ...over };
  const sp = new URLSearchParams();
  if (m.q) sp.set("q", m.q);
  if (m.checker !== null) sp.set("checker", String(m.checker));
  if (m.status) sp.set("status", m.status);
  if (m.page > 1) sp.set("page", String(m.page));
  const s = sp.toString();
  return s ? `/checker-customers?${s}` : "/checker-customers";
}

const statusClass: Record<ContractStatus, string> = { active: "bg-brand/10 text-brand", completed: "bg-emerald-100 text-emerald-700", closed: "bg-canvas text-muted" };
const Badge = ({ s, t }: { s: ContractStatus; t: CollectionStatus | null }) => <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", statusClass[s])}>{contractStatusText(s, t)}</span>;

function PersonCells({ p }: { p: Person | null }) {
  if (!p) return <td colSpan={5} className="border border-ink/25 bg-canvas/60 px-3 py-3 text-center text-muted">ไม่มีผู้ค้ำประกัน</td>;
  const name = p.id ? <Link href={`/customers/${p.id}`} className="font-medium hover:underline">{p.name}</Link> : <span className="font-medium">{p.name}</span>;
  return (
    <>
      <td className="border border-ink/25 px-3 py-3">{name}</td>
      <td className="border border-ink/25 whitespace-nowrap px-3 py-3 tabular-nums">{fmtIdCard(p.idCard)}</td>
      <td className="border border-ink/25 px-3 py-3">{p.nickname ?? "-"}</td>
      <td className="border border-ink/25 max-w-[220px] px-3 py-3 text-muted">{p.address || "-"}</td>
      <td className="border border-ink/25 whitespace-nowrap px-3 py-3">{p.phones.length ? p.phones.map((x) => <div key={x}>{x}</div>) : "-"}</td>
    </>
  );
}

function PersonBlock({ title, p }: { title: string; p: Person | null }) {
  return (
    <div className="rounded-xl bg-canvas p-3 text-sm">
      <p className="mb-1 text-[11px] font-medium text-muted">{title}</p>
      {!p ? <p className="text-muted">ไม่มี</p> : (
        <>
          <p className="font-medium">{p.name}{p.nickname && <span className="font-normal text-muted"> ({p.nickname})</span>}</p>
          <p className="tabular-nums text-muted">บัตร {fmtIdCard(p.idCard)}</p>
          <p className="text-muted">โทร {p.phones.length ? p.phones.join(", ") : "-"}</p>
          <p className="text-muted">{p.address || "ไม่มีที่อยู่"}</p>
        </>
      )}
    </div>
  );
}

function Filters({ p, checkers, className, input, mobile }: { p: Params; checkers: { value: number; label: string }[]; className?: string; input: string; mobile?: boolean }) {
  return (
    <FilterForm action="/checker-customers" role="search" className={cn("flex flex-wrap gap-2", className)}>
      <div className="relative min-w-[12rem] flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input name="q" defaultValue={p.q} placeholder="ค้นหาสัญญา / ชื่อ / ชื่อเล่น / เลขบัตร / เบอร์ / ที่อยู่" enterKeyHint="search" className={cn("w-full pl-10", input)} />
      </div>
      <Select name="checker" aria-label="ผู้ตรวจสอบ" variant={mobile ? "pill-lg" : "pill"} className="w-full sm:w-56 sm:flex-none" autoSubmit
        defaultValue={p.checker !== null ? String(p.checker) : ""} emptyLabel="ทุกเช็คเกอร์" options={checkers.map((c) => ({ value: String(c.value), label: c.label }))} />
      {p.status && <input type="hidden" name="status" value={p.status} />}
      <button className="h-11 shrink-0 rounded-full bg-ink px-5 text-sm font-medium text-white md:h-10">ค้นหา</button>
    </FilterForm>
  );
}

function MobileCard({ r }: { r: CheckerContractRow }) {
  return (
    <div className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between"><p className="font-semibold">{r.contractNumber ?? `#${r.id}`}</p><Badge s={r.status} t={r.collectionStatus} /></div>
      {r.checker && <p className="text-xs text-muted">ผู้ตรวจสอบ: {r.checker}</p>}
      <PersonBlock title="ผู้ซื้อ" p={r.buyer} />
      <PersonBlock title="ผู้ค้ำประกัน" p={r.guarantor} />
      <Link href={`/contracts/${r.id}/schedule`} className="flex h-10 items-center justify-center gap-1 rounded-full bg-canvas text-sm font-medium"><CalendarClock className="size-4" />ตารางผ่อนชำระ</Link>
    </div>
  );
}

export async function CheckerCustomerList(p: Params) {
  const { rows, total, counts, checkers, pages } = await listCheckerContracts(p);
  const all = counts.active + counts.completed + counts.closed;
  const tabs: { key: ContractStatus | null; label: string; n: number }[] = [
    { key: null, label: "ทั้งหมด", n: all }, { key: "active", label: STATUS_LABEL.active, n: counts.active },
    { key: "completed", label: STATUS_LABEL.completed, n: counts.completed }, { key: "closed", label: STATUS_LABEL.closed, n: counts.closed },
  ];
  const summary = `${num.format(total)} สัญญา · หน้า ${p.page}/${pages}`;
  const pager = (
    <div className="flex gap-2">
      {p.page > 1 && <Link href={href(p, { page: p.page - 1 })} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink"><ChevronLeft className="size-4" />ก่อนหน้า</Link>}
      {p.page < pages && <Link href={href(p, { page: p.page + 1 })} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink">ถัดไป<ChevronRight className="size-4" /></Link>}
    </div>
  );
  const tabNav = (
    <nav className="flex flex-wrap gap-2" aria-label="กรองสถานะ">
      {tabs.map((t) => (
        <Link key={t.label} href={href(p, { status: t.key, page: 1 })} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm", t.key === p.status ? "bg-ink text-white" : "bg-canvas text-muted hover:text-ink")}>
          {t.label} <span className="opacity-70">{num.format(t.n)}</span>
        </Link>
      ))}
    </nav>
  );
  const th = "border border-ink/25 bg-canvas px-3 py-2 font-medium text-ink/70";
  return (
    <>
      <div className="md:hidden">
        <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 space-y-3 bg-canvas/95 px-4 pb-3 pt-1 backdrop-blur">
          <Filters p={p} checkers={checkers} input="h-11 rounded-2xl bg-white px-3 text-base shadow-sm outline-none" mobile />
          {tabNav}
        </div>
        {rows.length === 0 ? <div className="grid place-items-center py-20 text-center text-muted"><SearchX className="size-10 opacity-50" /><p className="mt-3">ไม่พบสัญญา</p></div> : (
          <div className="space-y-3 pb-16"><p className="px-1 text-xs text-muted">{summary}</p>{rows.map((r) => <MobileCard key={r.id} r={r} />)}<div className="flex justify-between text-sm text-muted">{pager}</div></div>
        )}
      </div>

      <Card className="hidden space-y-4 md:block">
        <Filters p={p} checkers={checkers} className="w-full" input="h-10 rounded-full bg-canvas px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand" />
        {tabNav}
        {rows.length === 0 ? <p className="py-16 text-center text-muted">ไม่พบสัญญา</p> : (
          <div className="overflow-x-auto rounded-xl border border-ink/25">
            <table className="w-full min-w-[1500px] border-collapse text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th rowSpan={2} className={th}>เลขที่สัญญา</th>
                  <th colSpan={5} className="border border-ink/25 bg-brand/10 px-3 py-2 text-center font-semibold text-ink">ข้อมูลผู้ซื้อ</th>
                  <th colSpan={5} className="border border-ink/25 bg-amber-100 px-3 py-2 text-center font-semibold text-ink">ข้อมูลคนค้ำประกัน</th>
                  <th rowSpan={2} className={th}>สถานะ</th>
                  <th rowSpan={2} className={cn(th, "text-center")}>Action</th>
                </tr>
                <tr>
                  {["ชื่อ-สกุล", "เลขบัตร", "ชื่อเล่น", "ที่อยู่", "เบอร์โทร"].map((h) => <th key={"b" + h} className={th}>{h}</th>)}
                  {["ชื่อ-สกุล", "เลขบัตร", "ชื่อเล่น", "ที่อยู่", "เบอร์โทร"].map((h) => <th key={"g" + h} className={th}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} className="align-top odd:bg-white even:bg-canvas/40 hover:bg-brand/5">
                    <td className="border border-ink/25 whitespace-nowrap px-3 py-3 font-medium"><span className="mr-2 text-xs text-muted">{(p.page - 1) * CC_PAGE_SIZE + i + 1}</span>{r.contractNumber ?? `#${r.id}`}{r.checker && <div className="text-xs font-normal text-muted">{r.checker}</div>}</td>
                    <PersonCells p={r.buyer} />
                    <PersonCells p={r.guarantor} />
                    <td className="border border-ink/25 px-3 py-3 text-center"><Badge s={r.status} t={r.collectionStatus} /></td>
                    <td className="border border-ink/25 px-3 py-3 text-center"><Link href={`/contracts/${r.id}/schedule`} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-canvas px-3 py-1.5 text-xs font-medium hover:text-brand"><CalendarClock className="size-3.5" />ตารางผ่อนชำระ</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between text-sm text-muted"><span>{summary}</span>{pager}</div>
      </Card>
    </>
  );
}
