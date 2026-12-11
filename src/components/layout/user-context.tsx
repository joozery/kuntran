"use client";

import * as React from "react";
import type { SessionUser } from "@/lib/auth";

const Ctx = React.createContext<SessionUser | null>(null);

export function UserProvider({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return <Ctx.Provider value={user}>{children}</Ctx.Provider>;
}

export function useCurrentUser() {
  const u = React.useContext(Ctx);
  if (!u) throw new Error("useCurrentUser ต้องอยู่ใน <UserProvider>");
  return u;
}

export const initials = (name: string) => name.trim().split(/\s+/).map((p) => Array.from(p)[0]).slice(0, 2).join("") || "?";
