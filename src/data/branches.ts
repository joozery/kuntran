export type Branch = {
  id: number;
  code: string;
  name: string;
  manager: string;
  phone: string;
  address: string;
  active: boolean;
  contracts: number;
  customers: number;
  products: number;
  /** ยอดเก็บเงินเดือนนี้ (บาท) */
  collected: number;
  /** งวดที่ครบกำหนดเดือนนี้ (เฉพาะสัญญาที่กำลังผ่อน) และจำนวนที่ชำระแล้ว */
  dueCount: number;
  paidDueCount: number;
};

/** ชื่อที่แสดง: ข้อมูลเดิมมีคำว่า "สาขา" นำหน้าอยู่แล้ว ไม่ต้องเติมซ้ำ */
export const branchLabel = (name: string) => (name.startsWith("สาขา") ? name : `สาขา${name}`);
