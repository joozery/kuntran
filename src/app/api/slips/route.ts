import { Binary } from "mongodb";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import { SLIP_MAX_BYTES, sniffSlipType } from "@/lib/slips";

/** อัปโหลดสลีปการโอน → เก็บใน Mongo (คอลเลกชัน slips) แล้วคืน id ให้ฟอร์มบันทึกการชำระแนบไปกับรายการ */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบใหม่" }, { status: 401 });
  const file = (await req.formData()).get("file");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "ไม่พบไฟล์" }, { status: 400 });
  if (file.size > SLIP_MAX_BYTES) return NextResponse.json({ error: "ไฟล์ใหญ่เกิน 5 MB" }, { status: 413 });
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniffSlipType(buf);
  if (!type) return NextResponse.json({ error: "รองรับเฉพาะรูปภาพ (JPG, PNG, WebP) และ PDF" }, { status: 415 });
  const db = await getDb();
  const r = await db.collection("slips").insertOne({
    data: new Binary(buf), contentType: type, size: buf.length, name: file.name.slice(0, 200),
    uploadedBy: { id: user.id, name: user.name }, createdAt: new Date(),
  });
  return NextResponse.json({ id: String(r.insertedId) });
}
