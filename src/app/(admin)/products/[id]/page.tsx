import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { contractStatusText } from "@/lib/contracts";
import { getProduct, PRODUCT_STATUS_LABEL } from "@/lib/products";

const baht = (n: number | null | undefined) => `฿${new Intl.NumberFormat("th-TH").format(n ?? 0)}`;
const fmt = (d: Date | null | undefined) => (d ? d.toLocaleDateString("th-TH", { day: "2-digit", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }) : "-");

async function Detail({ params }: { params: PageProps<"/products/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const data = await getProduct(id);
  if (!data) notFound();
  const { product: p, contracts, contractCount } = data;

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center gap-3">
        <Button asChild variant="outline" size="sm"><Link href="/products"><ArrowLeft className="size-4" />กลับ</Link></Button>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-snug">{p.name}</h2>
          <p className="text-sm text-muted">#{p.legacyId} · {p.category ?? "ไม่ระบุหมวดหมู่"} · {PRODUCT_STATUS_LABEL[p.status ?? "active"]}</p>
        </div>
        <p className="text-2xl font-bold">{baht(p.price)}</p>
      </Card>
      {p.description && <Card className="text-sm text-muted">{p.description}</Card>}

      <Card>
        <h3 className="mb-4 font-semibold">สัญญาที่ผูกกับสินค้านี้ ({contractCount})</h3>
        {contracts.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">ยังไม่มีสัญญา — สินค้าพร้อมขาย</p>
        ) : (
          <ul className="divide-y divide-line/60">
            {contracts.map((c) => (
              <li key={c.legacyId}>
                <Link href={`/contracts/${c.legacyId}`} className="flex items-center justify-between gap-3 py-3 hover:bg-canvas/50">
                  <div className="min-w-0">
                    <p className="font-medium">{c.contractNumber} <span className="font-normal text-muted">· {c.customer?.fullName ?? "-"}</span></p>
                    <p className="text-xs text-muted">{fmt(c.contractDate)} · ยอดรวม {baht(c.plan?.total)} · คงเหลือ {baht(c.plan?.remaining)}</p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", c.status === "active" ? "bg-brand-soft text-emerald-800" : c.status === "completed" ? "bg-sky-50 text-sky-700" : "bg-canvas text-muted")}>{contractStatusText(c.status, c.collectionStatus)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {contractCount > contracts.length && <p className="mt-3 text-xs text-muted">แสดง {contracts.length} จาก {contractCount} สัญญาล่าสุด</p>}
      </Card>
    </div>
  );
}

export default function Page({ params }: PageProps<"/products/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
      <Detail params={params} />
    </Suspense>
  );
}
