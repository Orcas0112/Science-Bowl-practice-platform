/** "just now", "20 seconds ago", "3 minutes ago" */
export function ago(ms: number) {
  const s = Math.floor(Math.max(0, ms) / 1000);
  if (s < 10) return "just now";
  if (s < 60) return `${Math.floor(s / 10) * 10} seconds ago`;
  const [n, unit] = s < 3600 ? [Math.floor(s / 60), "minute"] : [Math.floor(s / 3600), "hour"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}
