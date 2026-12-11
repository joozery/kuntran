import type { Role } from "@/data/users";
import { cn } from "@/lib/utils";

const style: Record<Role, string> = {
  ผู้ดูแลระบบ: "bg-ink text-white",
  ผู้จัดการสาขา: "bg-brand text-ink",
  พนักงานขาย: "bg-brand-soft text-emerald-800",
  พนักงานเก็บเงิน: "bg-amber-50 text-amber-700",
  เช็คเกอร์: "bg-sky-50 text-sky-700",
};

export function RoleBadge({ role }: { role: Role }) {
  return <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", style[role])}>{role}</span>;
}
