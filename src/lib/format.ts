export const baht = (n: number) => `฿${Math.round(n).toLocaleString("en-US")}`;

/** ยอดเงินแบบย่อ: ฿1.2M / ฿159K */
export function bahtCompact(n: number) {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `฿${(n / 1_000_000).toFixed(a >= 100_000_000 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (a >= 1_000) return `฿${Math.round(n / 1_000)}K`;
  return `฿${Math.round(n)}`;
}

export const deltaText = (d: number | null) => (d === null ? "—" : `${d > 0 ? "+" : ""}${d}%`);
