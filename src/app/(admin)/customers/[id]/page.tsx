import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { fmtIdCard } from "@/components/customers/customer-list";
import { getCustomer } from "@/lib/customers";
import { contractStatusText } from "@/lib/contracts";

const baht = (n: number | null | undefined) => `฿${new Intl.NumberFormat("th-TH").format(n ?? 0)}`;
const fmt = (d: Date | null | undefined) => (d ? d.toLocaleDateString("th-TH", { day: "2-digit", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }) : "-");

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt className="text-xs text-muted">{label}</dt><dd className="mt-0.5 text-sm font-medium">{children || "-"}</dd></div>;
}

async function Detail({ params }: { params: PageProps<"/customers/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const data = await getCustomer(id);
  if (!data) notFound();
  const { customer: c, contracts } = data;
  const a = c.address;
  return (
    <div className="space-y-4">
      <Link href="/customers" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />ลูกค้าทั้งหมด</Link>
      <Card>
        <h2 className="text-xl font-bold">{c.title ?? ""}{c.fullName}{c.nickname && <span className="font-normal text-muted"> ({c.nickname})</span>}</h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
          <Item label="รหัสลูกค้า">{c.code}</Item>
          <Item label="อายุ">{c.age ? `${c.age} ปี` : null}</Item>
          <Item label="เลขบัตรประชาชน"><span className="tabular-nums">{fmtIdCard(c.idCard)}</span></Item>
          <Item label="อีเมล">{c.email}</Item>
          <Item label="เบอร์โทร">{c.phones?.length ? c.phones.join(", ") : null}</Item>
          <Item label="บ้านเลขที่">{a?.line}</Item>
          <Item label="หมู่ / ถนน">{[a?.moo && `หมู่ ${a.moo}`, a?.road].filter(Boolean).join(" ")}</Item>
          <Item label="ตำบล / อำเภอ / จังหวัด">{[a?.subdistrict, a?.district, a?.province].filter(Boolean).join(" / ")}</Item>
        </dl>
      </Card>
      <Card className="space-y-3">
        <h3 className="font-semibold">สัญญาที่เกี่ยวข้อง ({contracts.length})</h3>
        {contracts.length === 0 ? <p className="py-6 text-center text-sm text-muted">ยังไม่มีสัญญา</p> : (
          <ul className="divide-y divide-line">
            {contracts.map((k) => (
              <li key={`${k.id}-${k.role}`}>
                <Link href={`/contracts/${k.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-canvas/50">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{k.contractNumber ?? `#${k.id}`} <span className={k.role === "buyer" ? "ml-1 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] text-brand" : "ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-700"}>{k.role === "buyer" ? "ผู้ซื้อ" : "ผู้ค้ำ"}</span></p>
                    <p className="truncate text-xs text-muted">{k.product ?? "-"} · {fmt(k.contractDate)}{k.other ? ` · ${k.role === "buyer" ? "ผู้ค้ำ" : "ผู้ซื้อ"}: ${k.other}` : ""}</p>
                  </div>
                  <div className="text-right text-xs"><p>{contractStatusText(k.status, k.collectionStatus)}</p><p className="text-muted">{baht(k.total)}{k.outstanding !== null && ` · คงเหลือ ${baht(k.outstanding)}`}</p></div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function Page({ params }: PageProps<"/customers/[id]">) {
  return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><Detail params={params} /></Suspense>;
}
