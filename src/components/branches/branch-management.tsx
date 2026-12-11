"use client";

import * as React from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { useModal } from "@/components/providers/modal-provider";
import { useRouter } from "next/navigation";
import { branchLabel, type Branch } from "@/data/branches";
import { createBranch, deleteBranch, updateBranch } from "@/app/(admin)/branches/actions";
import { BranchCard } from "./branch-card";
import { BranchFormDialog, type BranchFormData } from "./branch-form-dialog";

export function BranchManagement({ branches }: { branches: Branch[] }) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [form, setForm] = React.useState<{ open: boolean; branch: Branch | null }>({ open: false, branch: null });
  const modal = useModal();

  const filtered = branches.filter((b) => {
    const q = query.trim().toLowerCase();
    return !q || [b.name, b.code, b.manager, b.address, b.phone].some((v) => v.toLowerCase().includes(q));
  });

  const stats = [
    { label: "สาขาทั้งหมด", value: branches.length },
    { label: "เปิดทำการ", value: branches.filter((b) => b.active).length },
    { label: "สัญญารวม", value: branches.reduce((s, b) => s + b.contracts, 0).toLocaleString("en-US") },
    { label: "เก็บเงินเดือนนี้", value: `฿${branches.reduce((s, b) => s + b.collected, 0).toLocaleString("en-US")}` },
  ];

  async function handleSubmit(data: BranchFormData) {
    const editing = form.branch;
    const res = editing ? await updateBranch(editing.id, data) : await createBranch(data);
    if (!res.ok) return void (await modal.error({ title: "บันทึกไม่สำเร็จ", description: res.error }));
    setForm({ open: false, branch: null });
    router.refresh();
    modal.success({
      title: editing ? "บันทึกการแก้ไขแล้ว" : "เพิ่มสาขาสำเร็จ",
      description: `${branchLabel(data.name)} ${editing ? "ถูกอัปเดตเรียบร้อย" : "ถูกเพิ่มเข้าระบบเรียบร้อย"}`,
    });
  }

  async function handleDelete(branch: Branch) {
    const ok = await modal.confirm({
      title: "ลบสาขา?",
      description: `ต้องการลบ${branchLabel(branch.name)} ใช่หรือไม่ (ลบได้เฉพาะสาขาที่ยังไม่มีสัญญา/ลูกค้า/สินค้า)`,
      confirmText: "ลบ",
      variant: "danger",
    });
    if (!ok) return;
    const res = await deleteBranch(branch.id);
    if (!res.ok) return void (await modal.error({ title: "ลบไม่สำเร็จ", description: res.error }));
    router.refresh();
    modal.success("ลบสาขาเรียบร้อยแล้ว");
  }

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">จัดการสาขา</h2>
          <p className="text-sm text-muted">ข้อมูลสาขาและผลการดำเนินงาน</p>
        </div>
        <Button onClick={() => setForm({ open: true, branch: null })}><Plus className="size-4" />เพิ่มสาขา</Button>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-sm text-muted">{s.label}</p>
            <p className="mt-1 text-2xl font-bold">{s.value}</p>
          </Card>
        ))}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ค้นหาชื่อสาขา / รหัส / ผู้จัดการ / เบอร์โทร" className="bg-white pl-9" />
      </div>

      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((b) => (
            <BranchCard key={b.id} branch={b} onEdit={(branch) => setForm({ open: true, branch })} onDelete={handleDelete} />
          ))}
        </div>
      ) : (
        <Card className="py-16 text-center text-muted">ไม่พบสาขาที่ตรงกับการค้นหา</Card>
      )}

      <BranchFormDialog
        open={form.open}
        branch={form.branch}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
