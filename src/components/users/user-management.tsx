"use client";

import * as React from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { roles, type User } from "@/data/users";
import { useRouter } from "next/navigation";
import { createUser, deleteUser, setUserActive, updateUser } from "@/app/(admin)/users/actions";
import { useModal } from "@/components/providers/modal-provider";
import { UserFormDialog, type UserFormData } from "./user-form-dialog";
import { UserTable } from "./user-table";

const ALL = "ทั้งหมด";

export function UserManagement({ users, meId }: { users: User[]; meId: string }) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<string>(ALL);
  const [form, setForm] = React.useState<{ open: boolean; user: User | null }>({ open: false, user: null });
  const modal = useModal();

  const filtered = users.filter((u) => {
    const q = query.trim().toLowerCase();
    const matchQuery = !q || [u.name, u.username, u.email].some((v) => v.toLowerCase().includes(q));
    return matchQuery && (roleFilter === ALL || u.role === roleFilter);
  });

  const stats = [
    { label: "ผู้ใช้งานทั้งหมด", value: users.length },
    { label: "เปิดใช้งาน", value: users.filter((u) => u.active).length },
    { label: "ปิดใช้งาน", value: users.filter((u) => !u.active).length },
    { label: "ผู้ดูแลระบบ", value: users.filter((u) => u.role === "ผู้ดูแลระบบ").length },
  ];

  async function handleSubmit(data: UserFormData) {
    const editingUser = form.user;
    const res = editingUser ? await updateUser(editingUser.id, data) : await createUser(data);
    if (!res.ok) return void (await modal.error({ title: "บันทึกไม่สำเร็จ", description: res.error }));
    setForm({ open: false, user: null });
    router.refresh();
    modal.success({
      title: editingUser ? "บันทึกการแก้ไขแล้ว" : "เพิ่มผู้ใช้สำเร็จ",
      description: `“${data.name}” ${editingUser ? "ถูกอัปเดตเรียบร้อย" : "ถูกเพิ่มเข้าระบบเรียบร้อย"}`,
    });
  }

  async function handleToggle(id: string, active: boolean) {
    const res = await setUserActive(id, active);
    if (!res.ok) await modal.error({ title: "เปลี่ยนสถานะไม่สำเร็จ", description: res.error });
    router.refresh();
  }

  async function handleDelete(user: User) {
    const ok = await modal.confirm({
      title: "ลบผู้ใช้งาน?",
      description: `ต้องการลบ “${user.name}” ออกจากระบบใช่หรือไม่ การกระทำนี้ย้อนกลับไม่ได้`,
      confirmText: "ลบ",
      variant: "danger",
    });
    if (!ok) return;
    const res = await deleteUser(user.id);
    if (!res.ok) return void (await modal.error({ title: "ลบไม่สำเร็จ", description: res.error }));
    router.refresh();
    modal.success("ลบผู้ใช้เรียบร้อยแล้ว");
  }

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">จัดการผู้ใช้งาน</h2>
          <p className="text-sm text-muted">สิทธิ์และบัญชีผู้ใช้</p>
        </div>
        <Button onClick={() => setForm({ open: true, user: null })}><Plus className="size-4" />เพิ่มผู้ใช้</Button>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-sm text-muted">{s.label}</p>
            <p className="mt-1 text-2xl font-bold">{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ค้นหาชื่อ / username / อีเมล" className="pl-9" />
          </div>
          <div className="sm:w-56">
            <Select name="role_filter" options={[ALL, ...roles]} value={roleFilter} onValueChange={setRoleFilter} />
          </div>
        </div>

        <div className="mt-3">
          <UserTable
            users={filtered}
            meId={meId}
            onToggleActive={handleToggle}
            onEdit={(user) => setForm({ open: true, user })}
            onDelete={handleDelete}
          />
        </div>
      </Card>

      <UserFormDialog
        open={form.open}
        user={form.user}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
