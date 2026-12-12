import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { CheckerCustomerList } from "@/components/customers/checker-customer-list";
import type { ContractStatus } from "@/lib/contracts";

export const metadata = { title: "ลูกค้าทุกเช็คเกอร์ | Kuntran Admin" };

async function Content({ searchParams }: { searchParams: PageProps<"/checker-customers">["searchParams"] }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const status = (["active", "completed", "closed"] as const).find((s) => s === one(sp.status)) ?? null;
  const c = one(sp.checker);
  const checker = /^\d{1,9}$/.test(c) ? Number(c) : null;
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  return <CheckerCustomerList q={one(sp.q).trim().slice(0, 80)} checker={checker} status={status as ContractStatus | null} page={page} />;
}

export default function Page({ searchParams }: PageProps<"/checker-customers">) {
  return (
    <div className="space-y-5">
      <Card className="hidden md:block">
        <h2 className="text-xl font-bold">ลูกค้าทุกเช็คเกอร์</h2>
        <p className="text-sm text-muted">ผู้ซื้อและผู้ค้ำประกันของแต่ละสัญญา แยกตามผู้ตรวจสอบ</p>
      </Card>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
