"use client";

import { usePathname } from "next/navigation";
import { findMenu } from "@/config/menu";

export function PageTitle() {
  const current = findMenu(usePathname().split("/")[1]);
  return (
    <div className="min-w-0 leading-tight">
      <h1 className="truncate text-base font-semibold">{current?.label}</h1>
      <p className="hidden truncate text-sm italic text-muted sm:block">“{current?.desc}”</p>
    </div>
  );
}
