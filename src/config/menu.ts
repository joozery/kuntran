import {
  LayoutDashboard, Store, Package, FileText, CalendarClock, Undo2, Users,
  UserRound, Wallet, ShieldCheck, UsersRound, BookOpen, Upload, UserCog, Settings,
  type LucideIcon,
} from "lucide-react";

export type MenuItem = { slug: string; label: string; icon: LucideIcon; desc: string };

export const mainMenu: MenuItem[] = [
  { slug: "dashboard", label: "แดชบอร์ด", icon: LayoutDashboard, desc: "ภาพรวมระบบ" },
  { slug: "branches", label: "จัดการสาขา", icon: Store, desc: "เพิ่ม แก้ไข และดูข้อมูลสาขา" },
  { slug: "products", label: "จัดการสินค้า", icon: Package, desc: "รายการสินค้าและสต็อก" },
  { slug: "contracts", label: "รายการสัญญา", icon: FileText, desc: "สัญญาผ่อนชำระทั้งหมด" },
  { slug: "installments", label: "ค่างวด", icon: CalendarClock, desc: "ติดตามการชำระค่างวด" },
  { slug: "returns", label: "รับคืนสินค้า", icon: Undo2, desc: "บันทึกการรับคืนสินค้า" },
  { slug: "customers", label: "ลูกค้า", icon: Users, desc: "ข้อมูลลูกค้าทั้งหมด" },
  { slug: "sales-staff", label: "พนักงานขาย", icon: UserRound, desc: "จัดการพนักงานขาย" },
  { slug: "collectors", label: "พนักงานเก็บเงิน", icon: Wallet, desc: "จัดการพนักงานเก็บเงิน" },
  { slug: "checkers", label: "เช็คเกอร์", icon: ShieldCheck, desc: "จัดการเช็คเกอร์" },
  { slug: "checker-customers", label: "ลูกค้าทุกเช็คเกอร์", icon: UsersRound, desc: "ลูกค้าแยกตามเช็คเกอร์" },
  { slug: "sales-ledger", label: "สารบัญการขาย", icon: BookOpen, desc: "ทะเบียนการขายทั้งหมด" },
];

export const preferenceMenu: MenuItem[] = [
  { slug: "import", label: "Import ข้อมูล", icon: Upload, desc: "นำเข้าข้อมูลจากไฟล์" },
  { slug: "users", label: "จัดการผู้ใช้งาน", icon: UserCog, desc: "สิทธิ์และบัญชีผู้ใช้" },
  { slug: "settings", label: "ตั้งค่า", icon: Settings, desc: "ตั้งค่าระบบ" },
];

export const menu: MenuItem[] = [...mainMenu, ...preferenceMenu];

/** เมนูที่โชว์เป็นแท็บด้านล่างบนมือถือ (ที่เหลืออยู่ในปุ่ม "เมนู") */
export const mobileTabSlugs = ["dashboard", "contracts", "installments", "customers"];

export const findMenu = (slug: string) => menu.find((m) => m.slug === slug);
