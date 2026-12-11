"use client";

import { Select as SelectPrimitive } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";

type Props = {
  name: string;
  options: readonly (string | { value: string; label: string })[];
  placeholder?: string;
  required?: boolean;
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
};

export function Select({ name, options, placeholder = "เลือก", required, defaultValue, value, onValueChange }: Props) {
  return (
    <SelectPrimitive.Root name={name} required={required} defaultValue={defaultValue} value={value} onValueChange={onValueChange}>
      <SelectPrimitive.Trigger
        className="flex h-11 w-full items-center justify-between rounded-xl border border-line bg-white px-3 text-base outline-none transition focus:border-brand sm:text-sm focus:ring-2 focus:ring-brand/40 data-[placeholder]:text-muted/70"
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon><ChevronDown className="size-4 text-muted" /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-72 w-(--radix-select-trigger-width) overflow-hidden rounded-xl bg-white p-1 shadow-lg ring-1 ring-line"
        >
          <SelectPrimitive.Viewport>
            {options.map((opt) => {
              const o = typeof opt === "string" ? { value: opt, label: opt } : opt;
              return (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value}
                className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-canvas"
              >
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator><Check className="size-4" /></SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
              );
            })}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
