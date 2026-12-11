"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSidebar } from "./sidebar-context";

export function SidebarToggle() {
  const { collapsed, toggle } = useSidebar();
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      onClick={toggle}
      aria-label={collapsed ? "ขยายเมนู" : "พับเมนู"}
      className="hidden rounded-full p-2.5 text-muted hover:bg-canvas lg:block"
    >
      <Icon className="size-5" />
    </button>
  );
}
