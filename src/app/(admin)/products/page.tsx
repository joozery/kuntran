import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { ProductList } from "@/components/products/product-list";
import { AddProductButton } from "@/components/products/product-actions";
import type { ProductFilter } from "@/lib/products";

export const metadata = { title: "จัดการสินค้า | Kuntran Admin" };

async function Content({ searchParams }: { searchParams: PageProps<"/products">["searchParams"] }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const filter = (["available", "sold"] as const).find((f) => f === one(sp.filter)) ?? "all";
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  return <ProductList q={one(sp.q).trim().slice(0, 80)} filter={filter as ProductFilter} page={page} />;
}

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <div className="space-y-5">
      <Card className="hidden items-center justify-between md:flex">
        <div>
          <h2 className="text-xl font-bold">จัดการสินค้า</h2>
          <p className="text-sm text-muted">รายการสินค้าและสต็อก</p>
        </div>
        <AddProductButton />
      </Card>
      <div className="md:hidden"><AddProductButton /></div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
