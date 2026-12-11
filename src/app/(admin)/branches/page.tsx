import { Suspense } from "react";
import { BranchManagement } from "@/components/branches/branch-management";
import { listBranches } from "@/lib/branches";

export const metadata = { title: "จัดการสาขา | Kuntran Admin" };

async function Content() {
  return <BranchManagement branches={await listBranches()} />;
}

export default function BranchesPage() {
  return (
    <Suspense fallback={<div className="space-y-5"><div className="h-20 animate-pulse rounded-2xl bg-white" /><div className="h-72 animate-pulse rounded-2xl bg-white" /></div>}>
      <Content />
    </Suspense>
  );
}
