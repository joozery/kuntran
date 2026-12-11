import { ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { initials, useCurrentUser } from "./user-context";

export function ProfileCard({ collapsed = false }: { collapsed?: boolean }) {
  const user = useCurrentUser();
  return (
    <div className={cn("flex items-center rounded-2xl bg-canvas", collapsed ? "justify-center p-2" : "gap-3 p-3")}>
      <div className="grid size-9 shrink-0 place-items-center rounded-full bg-brand font-semibold text-ink">{initials(user.name)}</div>
      {!collapsed && (
        <>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-ink/60">{user.role}</p>
          </div>
          <ChevronsUpDown className="size-4 text-muted" />
        </>
      )}
    </div>
  );
}
