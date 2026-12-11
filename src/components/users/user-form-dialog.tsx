"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { roles, type Role, type User } from "@/data/users";

export type UserFormData = Omit<User, "id" | "lastLogin"> & { password?: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = เพิ่มผู้ใช้ใหม่, มีค่า = แก้ไขผู้ใช้นั้น */
  user: User | null;
  onSubmit: (data: UserFormData) => void | Promise<void>;
};

export function UserFormDialog({ open, onOpenChange, user, onSubmit }: Props) {
  const editing = user !== null;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    onSubmit({
      name: text("name"),
      username: text("username"),
      email: text("email"),
      phone: text("phone"),
      role: text("role") as Role,
      active: f.get("active") === "on",
      password: String(f.get("password") ?? ""),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle>{editing ? "แก้ไขผู้ใช้งาน" : "เพิ่มผู้ใช้งาน"}</DialogTitle>
        <DialogDescription>
          {editing ? "แก้ไขข้อมูลและสิทธิ์ของผู้ใช้งาน" : "สร้างบัญชีผู้ใช้งานใหม่และกำหนดสิทธิ์"}
        </DialogDescription>

        <form key={user?.id ?? "new"} onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="ชื่อ-สกุล" required className="sm:col-span-2">
            <Input name="name" defaultValue={user?.name} required />
          </Field>
          <Field label="ชื่อผู้ใช้ (Username)" required>
            <Input name="username" defaultValue={user?.username} autoComplete="off" required />
          </Field>
          <Field label="บทบาท" required>
            <Select name="role" options={roles} defaultValue={user?.role} required />
          </Field>
          <Field label="อีเมล">
            <Input name="email" type="email" defaultValue={user?.email} />
          </Field>
          <Field label="โทรศัพท์">
            <Input name="phone" type="tel" inputMode="tel" defaultValue={user?.phone} />
          </Field>
          <Field label={editing ? "รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)" : "รหัสผ่าน"} required={!editing} className="sm:col-span-2">
            <Input name="password" type="password" autoComplete="new-password" minLength={8} required={!editing} />
          </Field>
          <label className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3 sm:col-span-2">
            <span className="text-sm font-medium">เปิดใช้งานบัญชี</span>
            <Switch name="active" defaultChecked={user?.active ?? true} />
          </label>

          <div className="mt-2 flex justify-end gap-3 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>ยกเลิก</Button>
            <Button type="submit">{editing ? "บันทึก" : "เพิ่มผู้ใช้"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
