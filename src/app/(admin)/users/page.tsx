import { Suspense } from "react";
import { UserManagement } from "@/components/users/user-management";
import { listUsers } from "@/lib/users";

export const metadata = { title: "จัดการผู้ใช้งาน | Kuntran Admin" };

async function Content() {
  const { users, meId } = await listUsers();
  return <UserManagement users={users} meId={meId} />;
}

export default function UsersPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}>
      <Content />
    </Suspense>
  );
}
