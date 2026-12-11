"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { login } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = React.useActionState(login, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field label="ชื่อผู้ใช้" required>
        <Input name="username" autoComplete="username" autoCapitalize="none" autoFocus required />
      </Field>
      <Field label="รหัสผ่าน" required>
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {state?.error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}</Button>
    </form>
  );
}
