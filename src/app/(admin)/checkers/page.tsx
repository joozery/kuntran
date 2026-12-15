import { Suspense } from "react";
import { StaffList } from "@/components/staff/staff-list";
import { listStaff } from "@/lib/staff";

export const metadata = { title: "เช็คเกอร์ | Kuntran Admin" };

async function Content() {
  return <StaffList title="เช็คเกอร์" desc="สถิติจากสัญญาที่แต่ละคนเป็นผู้ตรวจสอบ" salesLabel="ยอดสัญญาที่ตรวจ" rows={await listStaff("checker")} checkerActions />;
}

export default function Page() {
  return (
    <Suspense fallback={<div className="space-y-5"><div className="h-20 animate-pulse rounded-2xl bg-white" /><div className="h-72 animate-pulse rounded-2xl bg-white" /></div>}>
      <Content />
    </Suspense>
  );
}
