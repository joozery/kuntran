"use client";

import { cn } from "@/lib/utils";
import { Brand } from "./brand";
import { useSidebar } from "./sidebar-context";
import { SidebarNav } from "./sidebar-nav";

/** Sidebar สำหรับจอใหญ่ (lg ขึ้นไป) — พับเหลือแต่ไอคอนได้ */
export function Sidebar() {
  const { collapsed } = useSidebar();
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-20 hidden overflow-y-auto border-r border-line bg-white transition-[width] duration-200 lg:block",
        collapsed ? "w-20" : "w-72",
      )}
    >
      <Brand collapsed={collapsed} />
      <SidebarNav collapsed={collapsed} />
    </aside>
  );
}
