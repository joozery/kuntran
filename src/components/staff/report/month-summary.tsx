import { cn } from "@/lib/utils";
import { baht } from "@/lib/format";
import type { ReportSummary } from "@/lib/checker-cards";
import { num } from "./format";

const Row = ({ k, v, tone }: { k: string; v: string; tone?: string }) => <div className="flex justify-between py-1"><span>{k}</span><span className={cn("font-semibold tabular-nums", tone)}>{v}</span></div>;
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <div><p className="mb-2 font-bold">{title}</p>{children}</div>;

/** กล่อง "สรุปข้อมูล" ใต้ตารางรายเดือน */
export function MonthSummary({ s }: { s: ReportSummary }) {
  return (
    <div className="grid gap-6 p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <Group title="จำนวนการ์ด">
        <Row k="จำนวนการ์ดทั้งหมด:" v={`${num(s.cards)} ใบ`} /><Row k="จำนวนการ์ดที่ต้องเก็บ:" v={`${num(s.due)} ใบ`} />
        <Row k="จำนวนการ์ดที่เก็บได้:" v={`${num(s.counted)} ใบ`} tone="text-emerald-600" />
      </Group>
      <Group title="สรุปตามสี">
        <Row k="P น้ำเงิน:" v={`${num(s.due)} ใบ`} tone="text-blue-700" /><Row k="P น้ำเงิน เก็บได้:" v={`${num(s.counted)} ใบ`} tone="text-blue-700" />
      </Group>
      <Group title="สถานะการ์ด">
        <Row k="รอชำระ:" v={`${num(s.pending)} ใบ`} /><Row k="เกินกำหนด:" v={`${num(s.overdue)} ใบ`} tone="text-red-600" /><Row k="ยังไม่ถึงนัดแรก:" v={`${num(s.upcoming)} ใบ`} />
        <Row k="เสร็จสิ้นครบในเดือนนี้:" v={`${num(s.finished)} ใบ`} /><Row k="รับคืนสินค้า:" v={`${num(s.returned)} ใบ`} />
      </Group>
      <Group title="จำนวนเงิน">
        <Row k="จำนวนเงินที่ต้องเก็บ:" v={baht(s.amount)} tone="text-orange-600" /><Row k="จำนวนเงินที่เก็บได้:" v={baht(s.collected)} tone="text-emerald-600" />
        <Row k="ส่วนลด:" v={`${baht(s.discount)} (${num(s.discounts)} ใบ)`} />
        <Row k="ยอดรับคืน:" v={`${baht(s.returnedAmount)} (${num(s.returned)} ใบ)`} />
        <Row k="ยอดเหลือผ่อน (ปัจจุบัน):" v={baht(s.remaining)} tone="text-red-600" />
      </Group>
    </div>
  );
}
