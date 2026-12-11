import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, inputClass } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { getStaffOptions, type StaffOption } from "@/lib/staff";
import { getContract, STATUS_LABEL, type ContractStatus } from "@/lib/contracts";
import { getLinkedProduct } from "@/lib/products";
import { ProductPicker } from "@/components/products/product-picker";
import { updateContract } from "../../actions";

async function EditForm({ params }: { params: PageProps<"/contracts/[id]/edit">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const data = await getContract(id);
  if (!data) notFound();
  const c = data.doc;
  const linked = await getLinkedProduct(c.productId);
  const staff = await getStaffOptions();
  // คนปัจจุบันของสัญญาอาจไม่อยู่ในรายการ (ถูกปิดใช้งาน/ตำแหน่งต่างกัน) → เติมให้เลือกค้างไว้ได้
  const withCurrent = (opts: StaffOption[], cur?: { legacyId: number | null; name: string | null } | null) =>
    cur?.legacyId != null && !opts.some((o) => o.value === String(cur.legacyId)) ? [{ value: String(cur.legacyId), label: cur.name ?? String(cur.legacyId) }, ...opts] : opts;
  const cs = c.staff;

  return (
    <form action={updateContract.bind(null, id)} className="mx-auto max-w-3xl space-y-5">
      <div>
        <h2 className="text-2xl font-bold">แก้ไขสัญญา {c.contractNumber}</h2>
        <p className="text-sm text-muted">ลูกค้า {c.customer?.fullName ?? "-"} · {c.product?.name ?? "-"}</p>
      </div>
      <Card className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <span className="text-sm font-medium">สินค้าในสต็อกที่ผูกกับสัญญา</span>
          <ProductPicker initial={linked} exceptContract={id} />
          <p className="text-xs text-muted">
            {linked ? "เปลี่ยนได้ถ้าผูกผิดชิ้น" : "สัญญานี้ยังไม่ได้ผูกกับสินค้าในสต็อก — เลือกสินค้าที่ตรงกับที่ขายจริง"}
            {c.product?.name ? ` · ชื่อสินค้าตามสัญญา: ${c.product.name}` : ""}
          </p>
        </div>
        <Field label="สถานะ" required>
          <select name="status" defaultValue={c.status} className={inputClass}>
            {(Object.keys(STATUS_LABEL) as ContractStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </Field>
        <Field label="สาย (พนักงานเก็บเงิน)">
          <Select name="collector" options={withCurrent(staff.collectors, cs?.collector)} defaultValue={cs?.collector?.legacyId != null ? String(cs.collector.legacyId) : undefined} placeholder={c.line ? `ไม่เปลี่ยน (${c.line})` : "เลือก"} />
        </Field>
        <Field label="ผ่อน/เดือน (บาท)" required><Input name="installmentAmount" type="number" min={0} step="0.01" required defaultValue={c.plan?.installmentAmount ?? 0} /></Field>
        <Field label="จำนวนงวด" required><Input name="periods" type="number" min={1} max={120} step={1} required defaultValue={c.plan?.periods ?? 1} /></Field>
        <Field label="พนักงานขาย">
          <Select name="salesperson" options={withCurrent(staff.sales, cs?.salesperson)} defaultValue={cs?.salesperson?.legacyId != null ? String(cs.salesperson.legacyId) : undefined} placeholder={cs?.salesperson?.name ? `ไม่เปลี่ยน (${cs.salesperson.name})` : "เลือก"} />
        </Field>
        <Field label="ผู้ตรวจสอบ">
          <Select name="inspector" options={withCurrent(staff.checkers, cs?.inspector)} defaultValue={cs?.inspector?.legacyId != null ? String(cs.inspector.legacyId) : undefined} placeholder={cs?.inspector?.name ? `ไม่เปลี่ยน (${cs.inspector.name})` : "เลือก"} />
        </Field>
        <Field label="หมายเหตุ" className="sm:col-span-2">
          <textarea name="notes" defaultValue={c.notes ?? ""} maxLength={1000} rows={3} className={`${inputClass} h-auto py-2`} />
        </Field>
      </Card>
      <div className="flex justify-end gap-3">
        <Button asChild variant="outline"><Link href={`/contracts/${id}`}>ยกเลิก</Link></Button>
        <Button type="submit">บันทึก</Button>
      </div>
    </form>
  );
}

export default function Page({ params }: PageProps<"/contracts/[id]/edit">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
      <EditForm params={params} />
    </Suspense>
  );
}
