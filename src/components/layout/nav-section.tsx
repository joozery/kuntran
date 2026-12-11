"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tooltip } from "radix-ui";
import { mainMenu, preferenceMenu } from "@/config/menu";
import { cn } from "@/lib/utils";

// รับแค่ชื่อกลุ่ม (string) เพราะ icon เป็นฟังก์ชัน ส่งจาก Server ไป Client Component ไม่ได้
const sections = { main: mainMenu, preference: preferenceMenu };

type Props = {
  title: string;
  group: keyof typeof sections;
  collapsed?: boolean;
  onNavigate?: () => void;
};

export function NavSection({ title, group, collapsed = false, onNavigate }: Props) {
  const pathname = usePathname();
  const items = sections[group];

  return (
    <Tooltip.Provider delayDuration={100}>
      <div>
        {collapsed ? (
          <div className="mx-3 my-3 h-px bg-line" />
        ) : (
          <p className="px-3 pb-2 pt-4 text-xs font-medium uppercase tracking-wide text-ink/60">{title}</p>
        )}
        <div className="flex flex-col gap-0.5">
          {items.map(({ slug, label, icon: Icon }) => {
            const active = pathname === `/${slug}` || pathname.startsWith(`/${slug}/`);
            const link = (
              <Link
                href={`/${slug}`}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                aria-label={collapsed ? label : undefined}
                className={cn(
                  "flex items-center rounded-xl py-2.5 text-sm transition-colors",
                  collapsed ? "justify-center px-0" : "gap-3 px-3",
                  active ? "bg-brand-soft font-semibold text-ink" : "text-ink/80 hover:bg-canvas hover:text-ink",
                )}
              >
                <Icon className="size-[18px] shrink-0" />
                {!collapsed && label}
              </Link>
            );

            if (!collapsed) return <React.Fragment key={slug}>{link}</React.Fragment>;
            return (
              <Tooltip.Root key={slug}>
                <Tooltip.Trigger asChild>{link}</Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content side="right" sideOffset={12} className="z-50 rounded-lg bg-ink px-3 py-1.5 text-xs text-white">
                    {label}
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            );
          })}
        </div>
      </div>
    </Tooltip.Provider>
  );
}
