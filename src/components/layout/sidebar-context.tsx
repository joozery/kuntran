"use client";

import * as React from "react";

const KEY = "sidebar-collapsed";
const listeners = new Set<() => void>();

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const getSnapshot = () => localStorage.getItem(KEY) === "1";
const getServerSnapshot = () => false;

function setCollapsed(value: boolean) {
  localStorage.setItem(KEY, value ? "1" : "0");
  listeners.forEach((l) => l());
}

/** สถานะพับ/ขยาย sidebar (จำค่าไว้ใน localStorage) */
export function useSidebar() {
  const collapsed = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { collapsed, toggle: () => setCollapsed(!collapsed) };
}

/** ห่อทั้งหน้า admin — ใส่ data-collapsed ให้ CSS ปรับระยะของเนื้อหาตาม sidebar */
export function SidebarShell({ children }: { children: React.ReactNode }) {
  const { collapsed } = useSidebar();
  return (
    <div data-collapsed={collapsed} className="group/shell min-h-screen bg-canvas">
      {children}
    </div>
  );
}
