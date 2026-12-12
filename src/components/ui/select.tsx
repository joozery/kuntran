"use client";

import * as React from "react";
import { Select as SelectPrimitive } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type Option = string | { value: string; label: string };
type Props = {
  name: string;
  options: readonly Option[];
  placeholder?: string;
  required?: boolean;
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  /** ตัวเลือก "ทั้งหมด/ไม่ระบุ" ที่ส่งค่าว่าง ("") ไปกับฟอร์ม (Radix ไม่ยอมให้ item มีค่าว่าง จึงจัดการให้ที่นี่) */
  emptyLabel?: string;
  /** ส่งฟอร์มที่ครอบอยู่ทันทีเมื่อเลือก (ใช้กับตัวกรอง) */
  autoSubmit?: boolean;
  /** field = ช่องฟอร์มเต็มกว้าง, pill = แคปซูลเล็กสำหรับแถบกรอง, pill-lg = แคปซูลบนมือถือ */
  variant?: "field" | "pill" | "pill-lg";
  className?: string;
  "aria-label"?: string;
};

const EMPTY = "__empty__";
const trigger = {
  field: "h-11 w-full rounded-xl border border-line bg-white text-base sm:text-sm",
  pill: "h-10 rounded-full bg-canvas text-sm",
  "pill-lg": "h-11 rounded-2xl bg-white text-base shadow-sm",
} as const;

export function Select({ name, options, placeholder = "เลือก", required, defaultValue, value, onValueChange, emptyLabel, autoSubmit, variant = "field", className, ...rest }: Props) {
  const withEmpty = emptyLabel !== undefined;
  const [inner, setInner] = React.useState(defaultValue && defaultValue !== "" ? defaultValue : withEmpty ? EMPTY : undefined);
  const hidden = React.useRef<HTMLInputElement>(null);
  const first = React.useRef(true);
  const current = value ?? inner;

  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (autoSubmit) hidden.current?.form?.requestSubmit();
  }, [inner, autoSubmit]);

  const items: { value: string; label: string }[] = [
    ...(withEmpty ? [{ value: EMPTY, label: emptyLabel }] : []),
    ...options.map((o) => (typeof o === "string" ? { value: o, label: o } : o)),
  ];
  const change = (v: string) => { setInner(v); onValueChange?.(v); };

  return (
    <>
      <SelectPrimitive.Root
        // ตัวเลือกว่างต้องส่งค่า "" เอง จึงไม่ให้ Radix สร้าง select ซ่อนที่ใช้ชื่อเดียวกัน
        name={withEmpty ? undefined : name} required={required}
        value={withEmpty || value !== undefined ? current : undefined}
        defaultValue={withEmpty || value !== undefined ? undefined : defaultValue}
        onValueChange={change}
      >
        <SelectPrimitive.Trigger
          aria-label={rest["aria-label"]}
          className={cn(
            "flex items-center justify-between gap-2 px-3 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/40 data-[placeholder]:text-muted/70",
            trigger[variant], className,
          )}
        >
          <span className="min-w-0 flex-1 truncate text-left"><SelectPrimitive.Value placeholder={placeholder} /></span>
          <SelectPrimitive.Icon><ChevronDown className="size-4 shrink-0 text-muted" /></SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            collisionPadding={12}
            className="z-50 max-h-72 min-w-(--radix-select-trigger-width) max-w-[min(22rem,92vw)] overflow-hidden rounded-xl bg-white p-1 shadow-lg ring-1 ring-line"
          >
            <SelectPrimitive.Viewport className="max-h-[17rem] overflow-y-auto">
              {items.map((o) => (
                <SelectPrimitive.Item
                  key={o.value}
                  value={o.value}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-base outline-none data-[highlighted]:bg-canvas data-[state=checked]:font-medium sm:py-2 sm:text-sm"
                >
                  <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator><Check className="size-4 text-brand" /></SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {withEmpty && <input ref={hidden} type="hidden" name={name} value={current === EMPTY || current === undefined ? "" : current} />}
    </>
  );
}
