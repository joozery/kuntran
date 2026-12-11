import * as React from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "h-11 w-full rounded-xl border border-line bg-white px-3 text-base outline-none transition sm:text-sm placeholder:text-muted/70 focus:border-brand focus:ring-2 focus:ring-brand/40 disabled:bg-canvas disabled:text-muted";

type FieldProps = {
  label: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
};

/** label + ช่องกรอก (ใส่ * สีแดงเมื่อบังคับกรอก) */
export function Field({ label, required, className, children }: FieldProps) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-sm font-medium">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </span>
      {children}
    </label>
  );
}

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}
