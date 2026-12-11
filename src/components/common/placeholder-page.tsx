import { Plus } from "lucide-react";
import type { MenuItem } from "@/config/menu";
import { Button } from "@/components/ui/button";

/** หน้าเปล่าชั่วคราวสำหรับเมนูที่ยังไม่ได้ทำเนื้อหา */
export function PlaceholderPage({ item }: { item: MenuItem }) {
  const Icon = item.icon;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-xl font-bold">{item.label}</h2>
          <p className="text-sm text-muted">{item.desc}</p>
        </div>
        <Button><Plus className="size-4" />เพิ่มใหม่</Button>
      </div>
      <div className="grid place-items-center rounded-2xl bg-white py-28 shadow-sm">
        <div className="text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-brand-soft text-ink">
            <Icon className="size-6" />
          </div>
          <p className="mt-4 text-muted">หน้า “{item.label}” — พร้อมสำหรับใส่เนื้อหา</p>
        </div>
      </div>
    </div>
  );
}
