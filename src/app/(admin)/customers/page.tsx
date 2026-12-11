import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { CustomerList } from "@/components/customers/customer-list";
import type { CustomerFilter } from "@/lib/customers";

export const metadata = { title: "ลูกค้า | Kuntran Admin" };

async function Content({ searchParams }: { searchParams: PageProps<"/customers">["searchParams"] }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const filter = (["buyer", "guarantor", "none"] as const).find((f) => f === one(sp.filter)) ?? "all";
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  return <CustomerList q={one(sp.q).trim().slice(0, 80)} filter={filter as CustomerFilter} page={page} />;
}

export default function CustomersPage({ searchParams }: PageProps<"/customers">) {
  return (
    <div className="space-y-5">
      <Card className="hidden md:block">
        <h2 className="text-xl font-bold">ลูกค้า</h2>
        <p className="text-sm text-muted">ผู้ซื้อและผู้ค้ำประกันทั้งหมดจากสัญญา พร้อมเลขบัตร เบอร์โทร และที่อยู่</p>
      </Card>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
