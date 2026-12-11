import type { Metadata, Viewport } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import "./globals.css";
import { ModalProvider } from "@/components/providers/modal-provider";

const notoThai = Noto_Sans_Thai({
  variable: "--font-sans-thai",
  subsets: ["thai", "latin"],
});

export const metadata: Metadata = {
  title: "Kuntran Admin",
  description: "ระบบหลังบ้านสำหรับผู้ดูแล",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // ใช้พื้นที่เต็มจอรวมส่วน notch/home bar แล้วเว้นด้วย safe-area เอง
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${notoThai.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ModalProvider>{children}</ModalProvider>
      </body>
    </html>
  );
}
