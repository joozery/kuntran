import { Card } from "@/components/ui/card";

export function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-6">
      <h3 className="mb-5 border-l-4 border-brand pl-3 font-semibold">{title}</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
    </Card>
  );
}
