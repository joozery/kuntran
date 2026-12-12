"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * ฟอร์มค้นหา/กรอง: ส่งแล้วเปลี่ยนหน้าแบบไม่รีเฟรชทั้งหน้า (client navigation)
 * และตัดพารามิเตอร์ที่ว่างออกจาก URL (เช่น ?q=&sales= จะไม่โผล่)
 */
export function FilterForm({ action, className, children, ...rest }: React.ComponentProps<"form"> & { action: string }) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const sp = new URLSearchParams();
    for (const [k, v] of new FormData(e.currentTarget)) {
      if (typeof v === "string" && v.trim() !== "") sp.set(k, v.trim());
    }
    const qs = sp.toString();
    startTransition(() => router.push(qs ? `${action}?${qs}` : action));
  }

  return (
    <form {...rest} action={action} onSubmit={onSubmit} aria-busy={pending} className={cn("transition-opacity", pending && "opacity-60", className)}>
      {children}
    </form>
  );
}
