import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ContractList } from "@/components/contracts/contract-list";
import type { ContractStatus } from "@/lib/contracts";

const statuses = ["active", "completed", "closed"];

async function Content({ searchParams }: { searchParams: PageProps<"/contracts">["searchParams"] }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const status = statuses.includes(one(sp.status)) ? (one(sp.status) as ContractStatus) : undefined;
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  return <ContractList q={one(sp.q).trim().slice(0, 60)} status={status} page={page} />;
}

export default function ContractsPage({ searchParams }: PageProps<"/contracts">) {
  return (
    <div className="space-y-5">
      <Card className="hidden items-center justify-between md:flex">
        <div>
          <h2 className="text-xl font-bold">รายการสัญญา</h2>
          <p className="text-sm text-muted">สัญญาผ่อนชำระทั้งหมด</p>
        </div>
        <Button asChild>
          <Link href="/contracts/new"><Plus className="size-4" />สร้างสัญญา</Link>
        </Button>
      </Card>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
        <Content searchParams={searchParams} />
      </Suspense>

      {/* มือถือ: ปุ่มลอยสร้างสัญญา (เหนือแถบเมนูด้านล่าง) */}
      <Link
        href="/contracts/new"
        aria-label="สร้างสัญญา"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-30 grid size-14 place-items-center rounded-full bg-brand text-ink shadow-lg shadow-ink/20 transition-transform active:scale-95 md:hidden"
      >
        <Plus className="size-6" />
      </Link>
    </div>
  );
}
