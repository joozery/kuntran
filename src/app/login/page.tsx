import { Suspense } from "react";
import { BrandLogo } from "@/components/layout/brand";
import { LoginForm } from "./login-form";

export const metadata = { title: "เข้าสู่ระบบ | Kuntran Admin" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <BrandLogo size={48} />
          <div>
            <h1 className="text-xl font-bold">เข้าสู่ระบบ</h1>
            <p className="text-sm text-muted">Kuntran Admin</p>
          </div>
        </div>
        <Suspense fallback={<div className="h-56 animate-pulse rounded-2xl bg-canvas" />}>
          <LoginFormWithNext searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function LoginFormWithNext({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const n = (await searchParams).next;
  return <LoginForm next={typeof n === "string" ? n : ""} />;
}
