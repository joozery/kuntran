import { Search } from "lucide-react";
import { Field, Input } from "@/components/ui/field";

type Props = { label: string; name: string; required?: boolean; className?: string };

export function SearchField({ label, name, required, className }: Props) {
  return (
    <Field label={label} required={required} className={className}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input name={name} placeholder="พิมพ์ชื่อ / เลขบัตร / เบอร์โทร" className="pl-9" />
      </div>
    </Field>
  );
}
