"use client";

import * as React from "react";
import { Check, Package, Search, X } from "lucide-react";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { searchProducts, type ProductOption } from "@/app/(admin)/products/actions";

type Selected = { id: number; name: string; price: number } | null;
const baht = new Intl.NumberFormat("th-TH");

/** ค้นหา/เลือกสินค้าจากสต็อก — ส่งค่า product_id ไปกับฟอร์ม */
export function ProductPicker({
  name = "product_id", required, initial = null, exceptContract, onPick, className,
}: { name?: string; required?: boolean; initial?: Selected; exceptContract?: number; onPick?: (p: ProductOption) => void; className?: string }) {
  const [selected, setSelected] = React.useState<Selected>(initial);
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [result, setResult] = React.useState<{ key: string; items: ProductOption[] }>({ key: "", items: [] });
  const [active, setActive] = React.useState(0);
  const box = React.useRef<HTMLDivElement>(null);

  // ผลค้นหาผูกกับ key ของคำค้น — ถ้า key ไม่ตรงแปลว่ากำลังโหลดอยู่
  const key = `${exceptContract ?? ""}|${q}`;
  const items = result.items;
  const loading = result.key !== key;

  React.useEffect(() => {
    if (!open) return;
    let stale = false;
    const t = setTimeout(async () => {
      const r = await searchProducts(q, exceptContract).catch(() => [] as ProductOption[]);
      if (!stale) { setResult({ key, items: r }); setActive(0); }
    }, q ? 250 : 0);
    return () => { stale = true; clearTimeout(t); };
  }, [q, open, exceptContract, key]);

  React.useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function pick(p: ProductOption) {
    if (p.busy) return;
    setSelected({ id: p.id, name: p.name, price: p.price });
    setOpen(false); setQ("");
    onPick?.(p);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && open && items[active]) { e.preventDefault(); pick(items[active]); }
    else if (e.key === "Escape") setOpen(false);
  }

  return (
    <div ref={box} className={cn("relative", className)}>
      <input type="hidden" name={name} value={selected?.id ?? ""} />
      {/* ช่องซ่อนไว้เพื่อให้เบราว์เซอร์บังคับเลือกสินค้าก่อนส่งฟอร์ม */}
      {required && <input tabIndex={-1} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-0 opacity-0" required value={selected?.id ?? ""} onChange={() => {}} />}

      {selected ? (
        <div className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
          <Package className="size-4 shrink-0 text-muted" />
          <div className="min-w-0 flex-1 text-sm"><p className="line-clamp-2 font-medium leading-snug">{selected.name}</p><p className="text-xs text-muted">฿{baht.format(selected.price)}</p></div>
          <button type="button" onClick={() => { setSelected(null); setOpen(true); }} className="rounded-full p-1.5 text-muted hover:bg-canvas" aria-label="เปลี่ยนสินค้า"><X className="size-4" /></button>
        </div>
      ) : (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
            placeholder="ค้นหาสินค้าในสต็อก (ชื่อ / รุ่น / S/N)" className="pl-9" role="combobox" aria-expanded={open} aria-autocomplete="list" autoComplete="off"
          />
        </div>
      )}

      {open && !selected && (
        <ul role="listbox" className="absolute z-40 mt-1.5 max-h-72 w-full overflow-y-auto rounded-xl bg-white p-1 shadow-lg ring-1 ring-line">
          {loading && items.length === 0 && <li className="px-3 py-3 text-sm text-muted">กำลังค้นหา...</li>}
          {!loading && items.length === 0 && <li className="px-3 py-3 text-sm text-muted">ไม่พบสินค้า — เพิ่มสินค้าใหม่ได้ที่หน้า “จัดการสินค้า”</li>}
          {items.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active} aria-disabled={p.busy}
              onMouseDown={(e) => { e.preventDefault(); pick(p); }} onMouseEnter={() => setActive(i)}
              className={cn("flex items-start gap-2 rounded-lg px-3 py-2 text-sm", p.busy ? "cursor-not-allowed opacity-50" : "cursor-pointer", i === active && !p.busy && "bg-canvas")}>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 leading-snug">{p.name}</p>
                <p className="text-xs text-muted">฿{baht.format(p.price)}{p.category ? ` · ${p.category}` : ""}</p>
              </div>
              {p.busy ? <span className="shrink-0 rounded-full bg-canvas px-2 py-0.5 text-xs text-muted">กำลังผ่อนอยู่</span> : <Check className={cn("size-4 shrink-0 text-emerald-600", i !== active && "invisible")} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
