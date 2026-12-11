import { CircleHelp, Settings } from "lucide-react";
import { BrandMark } from "./brand";
import { PageTitle } from "./page-title";
import { SearchBox } from "./search-box";
import { SidebarToggle } from "./sidebar-toggle";
import { UserMenu } from "./user-menu";

const iconBtn = "hidden rounded-full p-2.5 text-muted hover:bg-canvas sm:block";

export function Topbar() {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 bg-white px-4 pt-[env(safe-area-inset-top)] lg:h-20 lg:px-8 lg:pt-0">
      <div className="lg:hidden"><BrandMark /></div>
      <SidebarToggle />
      <PageTitle />
      <div className="ml-auto flex items-center gap-2">
        <SearchBox />
        <button className={iconBtn} aria-label="ตั้งค่า"><Settings className="size-5" /></button>
        <button className={iconBtn} aria-label="ช่วยเหลือ"><CircleHelp className="size-5" /></button>
        <UserMenu />
      </div>
    </header>
  );
}
