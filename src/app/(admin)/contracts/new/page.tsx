import { ContractForm } from "@/components/contracts/contract-form";

export const metadata = { title: "สร้างสัญญาใหม่ | Kuntran Admin" };

export default function NewContractPage() {
  return (
    <div className="space-y-5">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-2xl font-bold">สร้างสัญญาใหม่</h2>
        <p className="text-sm text-muted">กรอกข้อมูลลูกค้า ผู้ค้ำ สินค้า และแผนการผ่อนชำระ (* = จำเป็นต้องกรอก)</p>
      </div>
      <ContractForm />
    </div>
  );
}
