import { Suspense } from "react";
import { BottomNav } from "@/components/layout/bottom-nav";
import { Sidebar } from "@/components/layout/sidebar";
import { SidebarShell } from "@/components/layout/sidebar-context";
import { Topbar } from "@/components/layout/topbar";
import { UserProvider } from "@/components/layout/user-context";
import { requirePageUser } from "@/lib/auth";

/** อ่าน session (request-time) แล้วค่อยสร้างโครงหน้า — อยู่หลัง Suspense ตามกติกา Cache Components
 *  และทำให้ hook ฝั่ง client อย่าง usePathname ในเมนูอยู่ใน boundary ด้วย */
async function AuthShell({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  return (
    <UserProvider user={user}>
      <SidebarShell>
        <Sidebar />
        <div className="transition-[padding] duration-200 lg:pl-72 lg:group-data-[collapsed=true]/shell:pl-20">
          <Topbar />
          <main className="px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 lg:px-8 lg:pb-8 lg:pt-8">{children}</main>
        </div>
        <BottomNav />
      </SidebarShell>
    </UserProvider>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen animate-pulse bg-canvas" />}>
      <AuthShell>{children}</AuthShell>
    </Suspense>
  );
}
