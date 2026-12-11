import { Suspense } from "react";
import { StaffList } from "@/components/staff/staff-list";
import { listStaff } from "@/lib/staff";

export const metadata = { title: "พนักงานเก็บเงิน | Kuntran Admin" };

async function Content() {
  return <StaffList title="พนักงานเก็บเงิน" desc="สถิติจากสัญญาในสายที่แต่ละคนเก็บเงิน" salesLabel="ยอดสัญญาในสาย" rows={await listStaff("collector")} />;
}

export default function Page() {
  return (
    <Suspense fallback={<div className="space-y-5"><div className="h-20 animate-pulse rounded-2xl bg-white" /><div className="h-72 animate-pulse rounded-2xl bg-white" /></div>}>
      <Content />
    </Suspense>
  );
}
