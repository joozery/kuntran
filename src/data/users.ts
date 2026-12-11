// ข้อมูลตัวอย่างผู้ใช้งาน — เปลี่ยนเป็นข้อมูลจริงจาก API/DB ภายหลัง

export const roles = ["ผู้ดูแลระบบ", "ผู้จัดการสาขา", "พนักงานขาย", "พนักงานเก็บเงิน", "เช็คเกอร์"] as const;
export type Role = (typeof roles)[number];

export type User = {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: Role;
  active: boolean;
  lastLogin: string;
};

export const initialUsers: User[] = [
  { id: "1", name: "สมศักดิ์ ใจดี", username: "somsak", email: "somsak@kuntran.co", phone: "081-234-5678", role: "ผู้ดูแลระบบ", active: true, lastLogin: "วันนี้ 09:12" },
  { id: "2", name: "ประยุทธ มั่นคง", username: "prayut", email: "prayut@kuntran.co", phone: "082-345-6789", role: "ผู้จัดการสาขา", active: true, lastLogin: "วันนี้ 08:40" },
  { id: "3", name: "สมชาย ขายดี", username: "somchai", email: "somchai@kuntran.co", phone: "083-456-7890", role: "พนักงานขาย", active: true, lastLogin: "เมื่อวาน 17:05" },
  { id: "4", name: "มานะ เก็บเก่ง", username: "mana", email: "mana@kuntran.co", phone: "084-567-8901", role: "พนักงานเก็บเงิน", active: true, lastLogin: "เมื่อวาน 15:22" },
  { id: "5", name: "วิทยา ตรวจดี", username: "wittaya", email: "wittaya@kuntran.co", phone: "085-678-9012", role: "เช็คเกอร์", active: false, lastLogin: "12 พ.ย. 2569" },
  { id: "6", name: "นภา สดใส", username: "napa", email: "napa@kuntran.co", phone: "086-789-0123", role: "พนักงานขาย", active: false, lastLogin: "30 ต.ค. 2569" },
];
