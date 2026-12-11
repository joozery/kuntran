import { cn } from "@/lib/utils";
import { NavSection } from "./nav-section";
import { ProfileCard } from "./profile-card";

type Props = { collapsed?: boolean; onNavigate?: () => void };

export function SidebarNav({ collapsed = false, onNavigate }: Props) {
  return (
    <nav className={cn("pb-6", collapsed ? "px-3" : "px-4")}>
      <ProfileCard collapsed={collapsed} />
      <NavSection title="เมนูหลัก" group="main" collapsed={collapsed} onNavigate={onNavigate} />
      <NavSection title="ตั้งค่าระบบ" group="preference" collapsed={collapsed} onNavigate={onNavigate} />
    </nav>
  );
}
