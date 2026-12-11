import { Coins } from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";

export function BrandMark() {
  return (
    <div className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-ink">
      <Coins className="size-4" />
    </div>
  );
}

export function BrandLogo({ size = 36, alt = "" }: { size?: number; alt?: string }) {
  return (
    <Image
      src="/kuntran-sidebar-logo.png"
      alt={alt}
      width={size}
      height={size}
      className="shrink-0 rounded-xl"
      unoptimized
    />
  );
}

export function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className={cn("flex h-20 items-center gap-2", collapsed ? "justify-center" : "px-7")}>
      <BrandLogo alt={collapsed ? "Kuntran" : ""} />
      {!collapsed && <span className="text-lg font-bold">Kuntran</span>}
    </div>
  );
}
