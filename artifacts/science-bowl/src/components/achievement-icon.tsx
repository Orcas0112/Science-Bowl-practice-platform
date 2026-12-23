import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const G: Record<string, ReactNode> = {
  atom: (
    <>
      <ellipse cx="20" cy="20" rx="11" ry="4.5" />
      <ellipse cx="20" cy="20" rx="11" ry="4.5" transform="rotate(60 20 20)" />
      <ellipse cx="20" cy="20" rx="11" ry="4.5" transform="rotate(120 20 20)" />
      <circle cx="20" cy="20" r="1.8" fill="currentColor" />
    </>
  ),
  hexagon: (
    <>
      <polygon points="20,8 30.4,14 30.4,26 20,32 9.6,26 9.6,14" />
      <circle cx="20" cy="20" r="5.5" />
    </>
  ),
  flask: (
    <>
      <path d="M16 8h8M17.5 8v8L10 30h20l-7.5-14V8" />
      <path d="M13 24h14" />
    </>
  ),
  wave: <path d="M6 20c3.5-8 6.5-8 10 0s6.5 8 10 0 5-6 8-2" />,
  prism: (
    <>
      <polygon points="20,9 31,30 9,30" />
      <path d="M4 22l11-2M25 20l11-4M25 21l11 1M25 22l11 5" />
    </>
  ),
  lattice: (
    <>
      <rect x="10" y="10" width="20" height="20" />
      <path d="M10 20h20M20 10v20" />
      {[10, 20, 30].flatMap((x) => [10, 20, 30].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.8" fill="currentColor" />))}
    </>
  ),
  helix: <path d="M13 6c0 7 14 7 14 14s-14 7-14 14M27 6c0 7-14 7-14 14s14 7 14 14M15 11h10M15 29h10M17 20h6" />,
  pendulum: (
    <>
      <path d="M10 8h20M20 8l7 18" />
      <circle cx="27.5" cy="28" r="3" />
      <path d="M13 27a11 11 0 0 1 14 0" strokeDasharray="1.5 2.5" />
    </>
  ),
  sigma: <path d="M27 10H13l8 10-8 10h14" />,
  lens: (
    <>
      <path d="M20 7c5 6 5 20 0 26c-5-6-5-20 0-26z" />
      <path d="M5 15l15 5 15-5M5 25l15-5 15 5" strokeDasharray="2 2" />
    </>
  ),
  crystal: <path d="M20 6l9 9-9 19-9-19zM11 15h18M20 6v28" />,
  orbit: (
    <>
      <circle cx="20" cy="20" r="4" />
      <circle cx="20" cy="20" r="12" strokeDasharray="2 3" />
      <circle cx="32" cy="20" r="2" fill="currentColor" />
    </>
  ),
  magnet: <path d="M12 10v10a8 8 0 0 0 16 0V10h-5v10a3 3 0 0 1-6 0V10zM12 14h5M23 14h5" />,
  star: <polygon points="20,7 23,16 33,16 25,22 28,32 20,26 12,32 15,22 7,16 17,16" />,
  graph: <path d="M8 32V8M8 32h24M11 28l6-8 5 4 8-12" />,
  cell: (
    <>
      <ellipse cx="20" cy="20" rx="13" ry="10" />
      <circle cx="17" cy="19" r="3.5" />
      <circle cx="26" cy="23" r="1.2" fill="currentColor" />
    </>
  ),
  globe: (
    <>
      <circle cx="20" cy="20" r="12" />
      <ellipse cx="20" cy="20" rx="5" ry="12" />
      <path d="M8 20h24M10 14h20M10 26h20" />
    </>
  ),
  bolt: <path d="M22 6L12 22h8l-2 12 10-16h-8z" />,
};

const KEYS = Object.keys(G);

function glyphFor(icon: string) {
  const k = icon.toLowerCase();
  const direct = KEYS.find((g) => k.includes(g));
  if (direct) return G[direct];
  let h = 0;
  for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return G[KEYS[h % KEYS.length]];
}

const TIER_RING: Record<string, number> = { bronze: 1, silver: 2, gold: 3, platinum: 4, diamond: 4, legendary: 4 };

export function AchievementIcon({
  icon,
  tier,
  locked,
  unknown,
  className,
}: {
  icon: string;
  tier: string;
  locked?: boolean;
  unknown?: boolean;
  className?: string;
}) {
  const rings = TIER_RING[tier.toLowerCase()] ?? 1;
  return (
    <svg
      viewBox="0 0 40 40"
      className={cn("shrink-0", locked ? "text-muted-foreground/60" : "text-foreground", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden
    >
      <rect x="1" y="1" width="38" height="38" strokeWidth={rings >= 3 ? 2.4 : 1.2} />
      {rings >= 2 && <path d="M1 7V1h6M33 1h6v6M39 33v6h-6M7 39H1v-6" strokeWidth="2.4" />}
      {rings >= 4 && <rect x="4" y="4" width="32" height="32" strokeWidth="0.8" />}
      {unknown ? (
        <path d="M15.5 15a4.5 4.5 0 1 1 6.3 4.1c-1.2.6-1.8 1.3-1.8 2.9v1M20 27.5v.5" strokeWidth="2" />
      ) : (
        glyphFor(icon)
      )}
    </svg>
  );
}
