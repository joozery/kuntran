import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ContractForm } from "@/components/contracts/contract-form";
import { getStaffOptions, type StaffOption } from "@/lib/staff";
import { getContract, STATUS_LABEL, type ContractStatus } from "@/lib/contracts";
import { getCustomerOption } from "@/lib/customers";
import { getLinkedProduct } from "@/lib/products";
import { bangkokISO } from "@/lib/format";
import { bkkDay } from "@/lib/schedule-edit";

export const metadata = { title: "แก้ไขสัญญา | Kuntran Admin" };

type Person = { legacyId: number; name: string | null } | null | undefined;
// คนปัจจุบันของสัญญาอาจไม่อยู่ในรายการ (ถูกปิดใช้งาน/ตำแหน่งต่างกัน) → เติมให้เลือกค้างไว้ได้
const withCurrent = (opts: StaffOption[], cur: Person) =>
  cur?.legacyId != null && !opts.some((o) => o.value === String(cur.legacyId)) ? [{ value: String(cur.legacyId), label: cur.name ?? String(cur.legacyId) }, ...opts] : opts;
const staffValue = (cur: Person) => (cur?.legacyId != null ? String(cur.legacyId) : undefined);

async function EditForm({ params }: { params: PageProps<"/contracts/[id]/edit">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const data = await getContract(id);
  if (!data) notFound();
  const c = data.doc;
  const [product, staff, customer, guarantor] = await Promise.all([getLinkedProduct(c.productId), getStaffOptions(), getCustomerOption(c.customerId), getCustomerOption(c.guarantorId)]);
  const cs = c.staff;

  return (
    <div className="space-y-5">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-2xl font-bold">แก้ไขสัญญา {c.contractNumber}</h2>
        <p className="text-sm text-muted">ลูกค้า {c.customer?.fullName ?? "-"} · {c.product?.name ?? "-"}</p>
      </div>
      <ContractForm
        staff={{ sales: withCurrent(staff.sales, cs?.salesperson), checkers: withCurrent(staff.checkers, cs?.inspector), collectors: withCurrent(staff.collectors, cs?.collector) }}
        statusOptions={(Object.keys(STATUS_LABEL) as ContractStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
        initial={{
          id, contractNumber: c.contractNumber, date: bangkokISO(c.contractDate) ?? "", status: c.status, notes: c.notes ?? "", customer, guarantor,
          product, productName: c.product?.name ?? null, price: c.product?.price ?? null, model: c.product?.model ?? "", serialNumber: c.product?.serialNumber ?? "",
          down: c.plan?.downPayment ?? 0, installmentAmount: c.plan?.installmentAmount ?? 0, periods: c.plan?.periods ?? null,
          collectDay: c.plan?.collectDay ?? bkkDay(c.plan?.collectionDate ?? c.plan?.dueDate),
          salesperson: staffValue(cs?.salesperson), inspector: staffValue(cs?.inspector), collector: staffValue(cs?.collector), line: c.line ?? null,
        }}
      />
    </div>
  );
}

export default function Page({ params }: PageProps<"/contracts/[id]/edit">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse rounded-2xl bg-white" />}>
      <EditForm params={params} />
    </Suspense>
  );
}
