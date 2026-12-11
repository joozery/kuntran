"use client";

import { Avatar, DropdownMenu } from "radix-ui";
import { LogOut, User } from "lucide-react";
import { logout } from "@/app/login/actions";
import { initials, useCurrentUser } from "./user-context";

const itemCls =
  "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-canvas";

export function UserMenu() {
  const user = useCurrentUser();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand">
        <Avatar.Root className="grid size-9 place-items-center overflow-hidden rounded-full bg-ink lg:size-10 text-sm font-semibold text-brand">
          <Avatar.Fallback>{initials(user.name)}</Avatar.Fallback>
        </Avatar.Root>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-50 min-w-48 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-line">
          <DropdownMenu.Label className="px-3 py-2 text-xs text-muted"><span className="block text-sm font-medium text-ink">{user.name}</span>{user.role}</DropdownMenu.Label>
          <DropdownMenu.Item className={itemCls}><User className="size-4" />โปรไฟล์</DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item className={`${itemCls} text-red-600`} onSelect={() => logout()}><LogOut className="size-4" />ออกจากระบบ</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
