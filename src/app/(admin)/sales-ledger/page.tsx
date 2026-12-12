import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { SalesLedgerList } from "@/components/sales-ledger/sales-ledger-list";

export const metadata = { title: "สารบัญการขาย | Kuntran Admin" };

async function Content({ searchParams }: { searchParams: PageProps<"/sales-ledger">["searchParams"] }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const id = (v: string) => (/^\d{1,9}$/.test(v) ? Number(v) : null);
  return (
    <SalesLedgerList
      q={one(sp.q).trim().slice(0, 80)} sales={id(one(sp.sales))} checker={id(one(sp.checker))}
      from={one(sp.from).slice(0, 10)} to={one(sp.to).slice(0, 10)} page={Math.max(1, Math.floor(Number(one(sp.page))) || 1)}
    />
  );
}

export default function Page({ searchParams }: PageProps<"/sales-ledger">) {
  return (
    <div className="space-y-5">
      <Card className="hidden md:block">
        <h2 className="text-xl font-bold">สารบัญการขาย</h2>
        <p className="text-sm text-muted">ทะเบียนการขายทั้งหมด จากสัญญา พร้อมข้อมูลผู้ซื้อ สินค้า และพนักงาน</p>
      </Card>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
