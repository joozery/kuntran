import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { baht } from "@/lib/format";
import type { ReportRow } from "@/lib/checker-cards";
import { COLLECTION_LABEL, STATUS_PANEL_LABEL } from "@/lib/contract-labels";
import { CONTRACT_TONE, dmy, num, STATUS_LABEL, STATUS_TONE, TRACKING_TONE } from "./format";

const th = "border-b border-line px-2 py-3 text-xs font-medium text-ink/70";
const TD = "px-2 py-3";
const Dash = () => <span className="text-muted">-</span>;

const Pill = ({ tone, children }: { tone: string; children: React.ReactNode }) => <span className={cn("whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium", tone)}>{children}</span>;
const Discount = ({ r }: { r: ReportRow }) => (r.discount === null ? <Dash /> : r.discount === true ? <>มี</> : <>{baht(r.discount)}</>);

const Remaining = ({ r }: { r: ReportRow }) => (r.status === "returned" ? <span className="text-orange-700">{baht(r.returnedAmount)}<span className="block text-[11px] font-normal">รับคืน</span></span> : <>{baht(r.balance)}</>);

function Badge({ s }: { s: ReportRow["status"] }) {
  return <span className={cn("whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium", STATUS_TONE[s])}>{STATUS_LABEL[s]}</span>;
}

function MobileRow({ r }: { r: ReportRow }) {
  return (
    <li className="rounded-2xl border border-line p-3">
      <div className="flex items-center justify-between gap-2"><Link href={`/contracts/${r.contractId}/schedule`} className="font-semibold text-blue-700 hover:underline">{r.contractNumber}</Link><Badge s={r.status} /></div>
      <p className="truncate text-sm">{r.customer}</p>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-xl bg-canvas p-2"><dt className="text-muted">ต้องเก็บ</dt><dd className="font-semibold text-orange-600">{baht(r.amount)}</dd></div>
        <div className="rounded-xl bg-canvas p-2"><dt className="text-muted">เก็บได้</dt><dd className="font-semibold text-emerald-600">{baht(r.collected)}</dd></div>
        <div className="rounded-xl bg-canvas p-2"><dt className="text-muted">คงเหลือ</dt><dd className="font-semibold text-red-600"><Remaining r={r} /></dd></div>
      </dl>
      <p className="mt-1 text-xs text-muted">นัดเก็บ {dmy(r.collectDate)} · {STATUS_PANEL_LABEL[r.contractStatus]}{r.tracking !== "normal" && ` · ${COLLECTION_LABEL[r.tracking]}`}{r.discount !== null && <> · ส่วนลด <Discount r={r} /></>}</p>
    </li>
  );
}

function TableRow({ r, n }: { r: ReportRow; n: number }) {
  return (
    <tr className="border-b border-line last:border-0">
      <td className={TD}>{n}</td>
      <td className={TD}><Link href={`/contracts/${r.contractId}/schedule`} className="font-medium text-blue-700 hover:underline">{r.contractNumber}</Link></td>
      <td className={TD}>{r.customer}</td>
      <td className={TD}>{dmy(r.collectDate)}</td>
      <td className={cn(TD, "text-center font-bold text-blue-700")}>{r.counted ? 1 : <Dash />}</td>
      <td className={cn(TD, "text-center")}><Dash /></td>
      <td className={cn(TD, "text-center font-bold")}>{r.isDue ? "P" : <Dash />}</td>
      <td className={cn(TD, "text-center")}><Dash /></td>
      <td className={cn(TD, "text-center font-bold text-blue-700")}>{r.isDue ? 1 : <Dash />}</td>
      <td className={cn(TD, "font-medium text-orange-600")}>{r.amount ? baht(r.amount) : <Dash />}</td>
      <td className={cn(TD, "font-medium text-emerald-600")}>{r.collected ? baht(r.collected) : <Dash />}</td>
      <td className={cn(TD, "font-medium")}><Discount r={r} /></td>
      <td className={TD}><Badge s={r.status} /></td>
      <td className={TD}><Pill tone={CONTRACT_TONE[r.contractStatus]}>{STATUS_PANEL_LABEL[r.contractStatus]}</Pill></td>
      <td className={TD}><Pill tone={TRACKING_TONE[r.tracking]}>{COLLECTION_LABEL[r.tracking]}</Pill></td>
      <td className={cn(TD, "font-medium text-red-600")}><Remaining r={r} /></td>
    </tr>
  );
}

const HEADS: { a: string; b?: string; tone?: string }[] = [
  { a: "เงินต้อง", b: "เก็บ" }, { a: "เงินเก็บ", b: "ได้" }, { a: "ส่วนลด" }, { a: "สถานะ", b: "ชำระ" }, { a: "สถานะ", b: "สัญญา" }, { a: "สถานะ", b: "ติดตาม" }, { a: "เงินคง", b: "เหลือ" },
];

export function MonthTable({ rows, offset, page, pages, empty, hrefOf }: { rows: ReportRow[]; offset: number; page: number; pages: number; empty: string; hrefOf: (p: number) => string }) {
  if (rows.length === 0) return <p className="py-14 text-center text-sm text-muted">{empty}</p>;
  const colour = (a: string, b: string, tone: string, bold = true) => <th className={cn(th, "text-center", bold && "font-bold", tone)}>{a}<br /><span className="font-normal">{b}</span></th>;
  return (
    <>
      <ul className="space-y-2 p-3 md:hidden">{rows.map((r) => <MobileRow key={r.contractId} r={r} />)}</ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[1080px] text-left text-sm">
          <thead>
            <tr>
              <th className={th}>ลำดับ</th><th className={th}>เลขที่<br />สัญญา</th><th className={th}>ชื่อ-สกุล</th><th className={th}>วันนัดเก็บ</th>
              {colour("นับเพียว", "น้ำเงิน", "text-blue-700")}{colour("นับเพียว", "แดง", "text-red-600")}{colour("P", "ดำ", "")}{colour("P", "แดง", "text-red-600")}{colour("P", "น้ำเงิน", "text-blue-700")}
              {HEADS.map((h) => <th key={h.a} className={th}>{h.a}{h.b && <><br />{h.b}</>}</th>)}
            </tr>
          </thead>
          <tbody>{rows.map((r, i) => <TableRow key={r.contractId} r={r} n={offset + i + 1} />)}</tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-muted">
          <span>หน้า {num(page)}/{num(pages)}</span>
          <div className="flex items-center gap-2">
            {page > 1 && <Link href={hrefOf(page - 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink"><ChevronLeft className="size-4" />ก่อนหน้า</Link>}
            {page < pages && <Link href={hrefOf(page + 1)} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 hover:text-ink">ถัดไป<ChevronRight className="size-4" /></Link>}
          </div>
        </div>
      )}
    </>
  );
}
