export const SLIP_MAX_BYTES = 5 * 1024 * 1024;

/** ตรวจชนิดไฟล์จากไบต์แรก (ไม่เชื่อ Content-Type ที่ client ส่งมา) — รับเฉพาะรูปภาพและ PDF */
export function sniffSlipType(b: Uint8Array): string | null {
  const at = (i: number, s: string) => [...s].every((ch, k) => b[i + k] === ch.charCodeAt(0));
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && at(1, "PNG")) return "image/png";
  if (b.length > 12 && at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  if (b.length > 5 && at(0, "%PDF-")) return "application/pdf";
  return null;
}
