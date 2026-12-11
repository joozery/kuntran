import { Suspense } from "react";
import { StaffList } from "@/components/staff/staff-list";
import { listStaff } from "@/lib/staff";

export const metadata = { title: "พนักงานขาย | Kuntran Admin" };

async function Content() {
  return <StaffList title="พนักงานขาย" desc="สถิติจากสัญญาที่แต่ละคนเป็นผู้ขาย" salesLabel="ยอดขายรวม" rows={await listStaff("sales")} />;
}

export default function Page() {
  return (
    <Suspense fallback={<div className="space-y-5"><div className="h-20 animate-pulse rounded-2xl bg-white" /><div className="h-72 animate-pulse rounded-2xl bg-white" /></div>}>
      <Content />
    </Suspense>
  );
}
