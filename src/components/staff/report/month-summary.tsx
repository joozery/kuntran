import { cn } from "@/lib/utils";
import { baht } from "@/lib/format";
import { num } from "./format";

type Summary = {
  contracts: number; installments: number; installmentsPaid: number; contractsPaid: number; contractsPending: number; contractsOverdue: number;
  countBlue: number; pBlack: number; pBlue: number; due: number; collected: number; remaining: number;
};

const Row = ({ k, v, tone }: { k: string; v: string; tone?: string }) => <div className="flex justify-between py-1"><span>{k}</span><span className={cn("font-semibold tabular-nums", tone)}>{v}</span></div>;
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <div><p className="mb-2 font-bold">{title}</p>{children}</div>;

/** กล่อง "สรุปข้อมูล" ใต้ตารางรายเดือน */
export function MonthSummary({ s }: { s: Summary }) {
  return (
    <div className="grid gap-6 p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <Group title="จำนวนการ์ด">
        <Row k="จำนวนการ์ดทั้งหมด:" v={`${num(s.contracts)} ใบ`} /><Row k="เก็บได้แล้ว:" v={`${num(s.contractsPaid)} ใบ`} tone="text-emerald-600" />
        <Row k="รอชำระ:" v={`${num(s.contractsPending)} ใบ`} /><Row k="เกินกำหนด:" v={`${num(s.contractsOverdue)} ใบ`} tone="text-red-600" />
      </Group>
      <Group title="จำนวนงวด">
        <Row k="งวดที่ครบกำหนด:" v={`${num(s.installments)} งวด`} /><Row k="เก็บได้:" v={`${num(s.installmentsPaid)} งวด`} tone="text-emerald-600" />
      </Group>
      <Group title="สรุปตามสี">
        <Row k="นับเพียว น้ำเงิน (เก็บได้):" v={`${num(s.countBlue)} ใบ`} tone="text-blue-700" /><Row k="P ดำ (ถึงเดือนแล้ว ยังไม่เก็บ):" v={`${num(s.pBlack)} ใบ`} />
        <Row k="P น้ำเงิน (ถึงเดือนแล้ว):" v={`${num(s.pBlue)} ใบ`} tone="text-blue-700" />
      </Group>
      <Group title="จำนวนเงิน">
        <Row k="เงินต้องเก็บ:" v={baht(s.due)} tone="text-orange-600" /><Row k="เงินเก็บได้:" v={baht(s.collected)} tone="text-emerald-600" />
        <Row k="ยอดเงินคงเหลือ (สัญญาในเดือนนี้):" v={baht(s.remaining)} tone="text-red-600" />
      </Group>
    </div>
  );
}
