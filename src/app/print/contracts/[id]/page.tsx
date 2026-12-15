import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/contracts/print-button";
import { getContract, STATUS_PANEL_LABEL, COLLECTION_LABEL } from "@/lib/contracts";
import { getParties } from "@/lib/contract-parties";

export const metadata = { title: "พิมพ์สัญญา | Kuntran Admin" };

// ใบสัญญาสำหรับเครื่องพิมพ์ความร้อน กว้าง 80 mm (ความยาวตามเนื้อหา) — ในหน้าต่างพิมพ์ให้เลือกกระดาษ 80 mm และปิดหัว/ท้ายกระดาษ
const SHOP = { name: "เอฟซี เฟอร์นิเจอร์", address: "116 หมู่ 3 ต.อ่าวน้อย อ.เมือง จ.ประจวบคีรีขันธ์ 77000", phone: "โทร. 092-2856965" };

const money = (n: number | null | undefined) => new Intl.NumberFormat("th-TH").format(n ?? 0);
const dmy = (d: Date | null | undefined) => (d ? d.toLocaleDateString("th-TH", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "Asia/Bangkok" }) : "");
const phone = (a: string[]) => (a.length ? a[0] : "");

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex gap-1.5 py-[1px]"><span className="w-[17mm] shrink-0">{k}</span><span className="min-w-0 flex-1 break-words border-b border-dotted border-black/60 font-medium">{v || " "}</span></div>;
}

async function Sheet({ params }: { params: PageProps<"/print/contracts/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const data = await getContract(id);
  if (!data) notFound();
  const { doc: c, payments } = data;
  const { buyer, guarantor } = await getParties(c);
  const inst = payments.filter((p) => p.seq !== 0);
  const down = payments.find((p) => p.seq === 0);
  const rows = Math.max(c.plan?.periods ?? 0, inst.length);
  const bySeq = new Map(inst.map((p) => [p.seq, p]));
  const lines: { seq: number; p: (typeof inst)[number] | null; balance: number | null }[] = [];
  let balance = (c.plan?.total ?? 0) - (c.plan?.downPayment ?? 0);
  for (let i = 0; i < rows; i++) {
    const p = bySeq.get(i + 1);
    const paid = p?.status === "paid" ? p : null;
    if (paid) balance = Math.max(0, balance - (paid.amount ?? 0));
    lines.push({ seq: i + 1, p: paid, balance: paid ? balance : null });
  }
  const collection = c.plan?.collectionDate ?? c.plan?.dueDate ?? null;

  return (
    <div className="mx-auto w-[80mm] bg-white px-[4mm] py-[4mm] text-[10.5px] leading-[1.35] text-black print:p-[3mm]">
      <style>{`@page { size: 80mm auto; margin: 0 } @media print { html, body { background: #fff !important; width: 80mm } }`}</style>

      <div className="border-b-2 border-black pb-1.5">
        <div className="flex items-start justify-between gap-2"><h1 className="text-[15px] font-bold">{SHOP.name}</h1><p className="whitespace-nowrap text-[10px]">เลขที่: <b>{c.contractNumber}</b></p></div>
        <p>{SHOP.address}</p><p>{SHOP.phone}</p>
      </div>

      <div className="mt-1.5 space-y-0.5 border-b border-black pb-1.5">
        <Row k="ชื่อลูกค้า" v={buyer ? `${buyer.name}${buyer.nickname ? ` (${buyer.nickname})` : ""} ${phone(buyer.phones)}` : ""} />
        <Row k="ที่อยู่" v={buyer?.address} />
        <Row k="ผู้ค้ำ" v={guarantor ? `${guarantor.name}${guarantor.nickname ? ` (${guarantor.nickname})` : ""} ${phone(guarantor.phones)}` : "-"} />
        <Row k="ที่อยู่ผู้ค้ำ" v={guarantor?.address || "-"} />
      </div>

      <div className="mt-1.5 space-y-0.5 border-b border-black pb-1.5">
        <Row k="สินค้า" v={`${c.product?.name ?? ""}${c.product?.model ? ` รุ่น ${c.product.model}` : ""}`} />
        <Row k="S/N" v={c.product?.serialNumber} />
        <Row k="ราคารวม" v={money(c.plan?.total)} />
        <Row k="ดาวน์" v={money(c.plan?.downPayment)} />
        <Row k="ผ่อน/เดือน" v={`${money(c.plan?.installmentAmount)} × ${c.plan?.periods ?? 0} เดือน`} />
        <Row k="เก็บทุกวันที่" v={dmy(collection)} />
        <Row k="พนักงานขาย" v={c.staff?.salesperson?.name} />
        <Row k="ผู้ตรวจสอบ" v={c.staff?.inspector?.name} />
        <Row k="สายเก็บเงิน" v={c.staff?.collector?.name ?? c.line} />
        <Row k="สถานะ" v={`${STATUS_PANEL_LABEL[c.status]} · ${COLLECTION_LABEL[c.collectionStatus ?? "normal"]}${c.discount?.enabled ? ` · ส่วนลด ${money(c.discount.amount)}` : ""}`} />
      </div>

      <table className="mt-1.5 w-full border-collapse text-[9.5px]">
        <thead>
          <tr className="border-y border-black">{["งวด", "ว/ด/ป", "ใบเสร็จ", "ยอด", "คงเหลือ"].map((h) => <th key={h} className="border border-black px-0.5 py-[1px] font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody>
          {down && (
            <tr>
              <td className="border border-black px-0.5 text-center">ดาวน์</td><td className="border border-black px-0.5 text-center">{dmy(down.paidAt)}</td>
              <td className="border border-black px-0.5">{down.receiptNumber ?? ""}</td><td className="border border-black px-0.5 text-right">{money(down.amount)}</td><td className="border border-black px-0.5 text-right">{money((c.plan?.total ?? 0) - (c.plan?.downPayment ?? 0))}</td>
            </tr>
          )}
          {lines.map((l) => (
            <tr key={l.seq} className="h-[5.2mm]">
              <td className="border border-black px-0.5 text-center">{l.seq}</td>
              <td className="border border-black px-0.5 text-center">{dmy(l.p?.paidAt)}</td>
              <td className="border border-black px-0.5">{l.p?.receiptNumber ?? ""}</td>
              <td className="border border-black px-0.5 text-right">{l.p ? money(l.p.amount) : ""}</td>
              <td className="border border-black px-0.5 text-right">{l.balance !== null ? money(l.balance) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Page({ params }: PageProps<"/print/contracts/[id]">) {
  return (
    <div className="min-h-screen bg-canvas py-4 print:bg-white print:py-0">
      <div className="mx-auto mb-3 flex w-[80mm] items-center justify-between gap-2 print:hidden">
        <Button asChild variant="outline" size="sm"><Link href="/checker-customers"><ArrowLeft className="size-4" />กลับ</Link></Button>
        <PrintButton />
      </div>
      <Suspense fallback={<div className="mx-auto h-96 w-[80mm] animate-pulse rounded bg-white" />}><Sheet params={params} /></Suspense>
    </div>
  );
}
