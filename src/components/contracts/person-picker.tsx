"use client";

import * as React from "react";
import { Search, UserRound, X } from "lucide-react";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { searchCustomers } from "@/app/(admin)/customers/actions";
import type { CustomerOption } from "@/lib/customers";

type Props = { label: string; name: string; selected: CustomerOption | null; onSelect: (p: CustomerOption | null) => void; className?: string };

/** ค้นหาคนที่มีอยู่แล้วมาเติมฟอร์ม — ส่ง id ไปกับฟอร์ม (ว่าง = คนใหม่) */
export function PersonPicker({ label, name, selected, onSelect, className }: Props) {
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [result, setResult] = React.useState<{ q: string; items: CustomerOption[]; failed?: boolean }>({ q: "", items: [] });
  const [active, setActive] = React.useState(0);
  const box = React.useRef<HTMLDivElement>(null);
  const term = q.trim();
  const ready = term.length >= 2;
  const loading = ready && result.q !== term;

  React.useEffect(() => {
    if (!open || !ready) return;
    let stale = false;
    const t = setTimeout(async () => {
      const r = await searchCustomers(term).then((items) => ({ items, failed: false }), () => ({ items: [], failed: true }));
      if (!stale) { setResult({ q: term, ...r }); setActive(0); }
    }, 300);
    return () => { stale = true; clearTimeout(t); };
  }, [term, ready, open]);

  React.useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const pick = (p: CustomerOption) => { onSelect(p); setOpen(false); setQ(""); };
  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, result.items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (open && !loading && result.items[active]) pick(result.items[active]); } // ไม่ให้ Enter ส่งฟอร์ม
    else if (e.key === "Escape") setOpen(false);
  }

  return (
    <div ref={box} className={cn("relative flex flex-col gap-1.5", className)}>
      <span className="text-sm font-medium">{label}</span>
      <input type="hidden" name={name} value={selected?.id ?? ""} />
      {selected ? (
        <div className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-3 py-1.5">
          <UserRound className="size-4 shrink-0 text-muted" />
          <p className="min-w-0 flex-1 truncate text-sm font-medium">{selected.title}{selected.name}</p>
          <button type="button" onClick={() => onSelect(null)} className="rounded-full p-1.5 text-muted hover:bg-canvas" aria-label={`ล้าง${label}`} title="ล้างเพื่อเลือกคนอื่นหรือกรอกคนใหม่"><X className="size-4" /></button>
        </div>
      ) : (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} aria-label={label}
            placeholder="พิมพ์ชื่อ / เลขบัตร / เบอร์โทร" className="pl-9" role="combobox" aria-expanded={open && ready} aria-autocomplete="list" autoComplete="off" />
        </div>
      )}
      {open && ready && !selected && (
        <ul role="listbox" className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl bg-white p-1 shadow-lg ring-1 ring-line">
          {loading && <li className="px-3 py-3 text-sm text-muted">กำลังค้นหา...</li>}
          {!loading && result.items.length === 0 && <li className="px-3 py-3 text-sm text-muted">{result.failed ? "ค้นหาไม่สำเร็จ ลองใหม่อีกครั้ง" : "ไม่พบ — กรอกข้อมูลคนใหม่ด้านล่างได้เลย"}</li>}
          {!loading && result.items.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); pick(p); }} onMouseEnter={() => setActive(i)}
              className={cn("cursor-pointer rounded-lg px-3 py-2 text-sm", i === active && "bg-canvas")}>
              <p className="truncate font-medium">{p.title}{p.name}{p.nickname ? ` (${p.nickname})` : ""}</p>
              <p className="truncate text-xs text-muted">{[p.phones[0], p.idCard, p.subdistrict && `ต.${p.subdistrict}`, p.district && `อ.${p.district}`].filter(Boolean).join(" · ") || "ไม่มีข้อมูลติดต่อ"}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
