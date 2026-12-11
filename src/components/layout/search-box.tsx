import { Search } from "lucide-react";

export function SearchBox() {
  return (
    <div className="relative hidden w-64 md:block">
      <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input
        placeholder="ค้นหาอะไรก็ได้"
        className="h-10 w-full rounded-full bg-canvas pl-10 pr-14 text-sm outline-none focus:ring-2 focus:ring-brand"
      />
      <kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md bg-white px-1.5 py-0.5 text-xs text-muted">⌘ F</kbd>
    </div>
  );
}
