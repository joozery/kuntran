import { Suspense } from "react";
import { ContractForm } from "@/components/contracts/contract-form";
import { getStaffOptions } from "@/lib/staff";

export const metadata = { title: "สร้างสัญญาใหม่ | Kuntran Admin" };

async function Form() {
  return <ContractForm staff={await getStaffOptions()} />;
}

export default function NewContractPage() {
  return (
    <div className="space-y-5">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-2xl font-bold">สร้างสัญญาใหม่</h2>
        <p className="text-sm text-muted">กรอกข้อมูลลูกค้า ผู้ค้ำ สินค้า และแผนการผ่อนชำระ (* = จำเป็นต้องกรอก)</p>
      </div>
      <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse rounded-2xl bg-white" />}>
        <Form />
      </Suspense>
    </div>
  );
}
