import * as React from "react";
import { cn } from "@/lib/utils";

export function Chip({ className, ...props }: React.ComponentProps<"span">) {
  return <span className={cn("rounded-full border border-line px-3 py-1 text-xs", className)} {...props} />;
}
