import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session-token";

// ตรวจเบื้องต้น (ลายเซ็น + วันหมดอายุ) ก่อนถึงหน้า — การตรวจจริงว่าผู้ใช้ยังเปิดใช้งานอยู่ทำใน layout/Server Action
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const authed = !!verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login") {
    return authed ? NextResponse.redirect(new URL("/dashboard", req.url)) : NextResponse.next();
  }
  if (!authed) {
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    const res = NextResponse.redirect(url);
    if (req.cookies.has(SESSION_COOKIE)) res.cookies.delete(SESSION_COOKIE); // ล้าง cookie ที่เสียหาย/หมดอายุ
    return res;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
