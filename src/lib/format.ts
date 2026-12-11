export const baht = (n: number) => `฿${Math.round(n).toLocaleString("en-US")}`;

/** ยอดเงินแบบย่อ: ฿1.2M / ฿159K */
export function bahtCompact(n: number) {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `฿${(n / 1_000_000).toFixed(a >= 100_000_000 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (a >= 1_000) return `฿${Math.round(n / 1_000)}K`;
  return `฿${Math.round(n)}`;
}

export const deltaText = (d: number | null) => (d === null ? "—" : `${d > 0 ? "+" : ""}${d}%`);

/** "YYYY-MM-DD" → "17/07/2568" (วัน/เดือน/ปี พ.ศ.) */
export function thDate(iso: string | null | undefined) {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${Number(m[1]) + 543}` : "-";
}

/** Date (เก็บเป็นเที่ยงคืนเวลาไทย) → "YYYY-MM-DD" ตามเวลาไทย */
export const bangkokISO = (d: Date | null | undefined) => (d ? new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10) : null);
