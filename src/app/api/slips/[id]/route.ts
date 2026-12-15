import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";

/** ดูสลีป (ต้องล็อกอิน) — ชนิดไฟล์ถูกตรวจจากไบต์ตอนอัปโหลดแล้ว เป็นรูป/PDF เท่านั้น */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  if (!ObjectId.isValid(id)) return new Response("Not found", { status: 404 });
  const d = await (await getDb()).collection("slips").findOne({ _id: new ObjectId(id) });
  if (!d) return new Response("Not found", { status: 404 });
  const bytes = (d.data as { buffer: Uint8Array }).buffer;
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": d.contentType, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600", "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
    },
  });
}
