"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import { Menu } from "lucide-react";
import { findMenu, mainMenu, mobileTabSlugs, preferenceMenu, type MenuItem } from "@/config/menu";
import { cn } from "@/lib/utils";
import { ProfileCard } from "./profile-card";

const tabs = mobileTabSlugs.map(findMenu).filter((m): m is MenuItem => !!m);

const isActive = (pathname: string, slug: string) => pathname === `/${slug}` || pathname.startsWith(`/${slug}/`);

const tabCls = "flex flex-col items-center gap-1 py-2 text-[11px] active:opacity-70";

function TabIcon({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span className={cn("grid h-7 w-14 place-items-center rounded-full transition-colors", active && "bg-brand-soft")}>
      {children}
    </span>
  );
}

function SheetGrid({ title, items, onNavigate }: { title: string; items: MenuItem[]; onNavigate: () => void }) {
  const pathname = usePathname();
  return (
    <section className="mt-5">
      <h3 className="mb-2 px-1 text-xs font-medium text-ink/60">{title}</h3>
      <div className="grid grid-cols-4 gap-1">
        {items.map(({ slug, label, icon: Icon }) => {
          const active = isActive(pathname, slug);
          return (
            <Link
              key={slug}
              href={`/${slug}`}
              onClick={onNavigate}
              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center text-[11px] leading-tight active:bg-canvas"
            >
              <span className={cn("grid size-12 place-items-center rounded-2xl", active ? "bg-brand" : "bg-canvas")}>
                <Icon className="size-5" />
              </span>
              <span className={cn("line-clamp-2", active ? "font-semibold" : "text-ink/80")}>{label}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** แถบเมนูด้านล่าง + แผงเมนูทั้งหมดแบบ bottom sheet — แสดงเฉพาะมือถือ/แท็บเล็ต */
export function BottomNav() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const inMore = !tabs.some((t) => isActive(pathname, t.slug));

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-5">
        {tabs.map(({ slug, label, icon: Icon }) => {
          const active = isActive(pathname, slug);
          return (
            <li key={slug}>
              <Link href={`/${slug}`} className={cn(tabCls, active ? "font-semibold text-ink" : "text-ink/60")} aria-current={active ? "page" : undefined}>
                <TabIcon active={active}><Icon className="size-5" /></TabIcon>
                <span className="max-w-full truncate px-1">{label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger className={cn(tabCls, "w-full", inMore ? "font-semibold text-ink" : "text-ink/60")}>
              <TabIcon active={inMore}><Menu className="size-5" /></TabIcon>
              <span>เมนู</span>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 lg:hidden" />
              <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 outline-none data-[state=open]:animate-[sheet-in_220ms_ease-out] lg:hidden">
                <Dialog.Title className="sr-only">เมนูทั้งหมด</Dialog.Title>
                <Dialog.Description className="sr-only">เลือกหน้าที่ต้องการไป</Dialog.Description>
                <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line" />
                <ProfileCard />
                <SheetGrid title="เมนูหลัก" items={mainMenu} onNavigate={() => setOpen(false)} />
                <SheetGrid title="ตั้งค่าระบบ" items={preferenceMenu} onNavigate={() => setOpen(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </li>
      </ul>
    </nav>
  );
}
