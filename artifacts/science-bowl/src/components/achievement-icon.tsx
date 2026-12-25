import { useId, type CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** Per-category metal + ground. Flat colors only, readable in light and dark. */
export const CAT_PALETTE: Record<string, { ink: string; ground: string; accent: string; label: string }> = {
  milestone: { ink: "#0b6e6e", ground: "#dcefeb", accent: "#d9822b", label: "Milestones" },
  skill: { ink: "#2f5d6e", ground: "#dfe9ec", accent: "#c98a2b", label: "Skill" },
  mastery: { ink: "#7a3b3b", ground: "#f0e2df", accent: "#2f5d6e", label: "Mastery" },
  team: { ink: "#3f5a3c", ground: "#e3eadf", accent: "#9a5b1f", label: "Team" },
  exploration: { ink: "#9a5b1f", ground: "#f3e8d8", accent: "#3c4470", label: "Exploration" },
  legendary: { ink: "#3c4470", ground: "#e2e3ef", accent: "#c98a2b", label: "Legendary" },
  hidden: { ink: "#5b4a63", ground: "#e9e2ec", accent: "#3f7a6e", label: "Secret" },
};
const FALLBACK = { ink: "#2b2f36", ground: "#e6e5e1", accent: "#9a5b1f", label: "Other" };
export const palette = (cat?: string) => (cat && CAT_PALETTE[cat]) || FALLBACK;

export const TIER_ORDER = ["common", "uncommon", "rare", "epic", "legendary"];
export const tierRank = (t: string) => Math.max(0, TIER_ORDER.indexOf(t.toLowerCase()));

const UNKNOWN = (
  <g fill="currentColor">
    <path d="M206 196c0-30 22-54 52-54s52 22 52 50c0 24-14 36-30 46-12 8-18 15-18 30v14h-26v-18c0-22 10-34 26-44 12-8 20-14 20-28 0-14-10-24-24-24-16 0-26 12-26 28z" />
    <circle cx="249" cy="330" r="17" />
  </g>
);

const at = (deg: number, rad: number) => { const a = ((deg - 90) * Math.PI) / 180; return `${(256 + rad * Math.cos(a)).toFixed(1)},${(256 + rad * Math.sin(a)).toFixed(1)}`; };
const burst = (points: number, outer: number, inner: number, turn = 0) => Array.from({ length: points * 2 }, (_, i) => at(turn + (i * 180) / points, i % 2 ? inner : outer)).join(" ");
const OCTAGON = Array.from({ length: 8 }, (_, i) => 22.5 + i * 45);
const BURST = burst(16, 254, 214), RAYS = burst(16, 256, 200, 11.25);

/** Epic: a cut gem whose eight facets catch the light. */
const Epic = ({ id, ink }: { id: string; ink: string }) => (
  <>
    <defs>
      <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f0abfc" /><stop offset=".35" stopColor="#8b5cf6" /><stop offset=".65" stopColor="#3b82f6" /><stop offset="1" stopColor="#5eead4" /></linearGradient>
      <radialGradient id={`${id}d`} cy=".32" r=".85"><stop offset="0" stopColor="#6d4fd0" /><stop offset=".55" stopColor="#35247c" /><stop offset="1" stopColor={ink} /></radialGradient>
    </defs>
    <polygon points={OCTAGON.map((d) => at(d, 256)).join(" ")} fill={`url(#${id}m)`} />
    {OCTAGON.map((d, i) => <polygon key={d} points={`${at(d, 256)} ${at(d + 45, 256)} ${at(d + 45, 200)} ${at(d, 200)}`} fill={i % 2 ? "#1e1065" : "#fff"} opacity={i % 2 ? 0.28 : 0.3} />)}
    <circle cx="256" cy="256" r="204" fill="#ede9fe" />
    <circle cx="256" cy="256" r="192" fill={`url(#${id}d)`} />
  </>
);

/** Legendary: a gold sunburst with turning rays and a jeweled rim. */
const Legendary = ({ id, ink }: { id: string; ink: string }) => (
  <>
    <defs>
      <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff6c9" /><stop offset=".3" stopColor="#fbbf24" /><stop offset=".55" stopColor="#b45309" /><stop offset=".78" stopColor="#fcd34d" /><stop offset="1" stopColor="#92400e" /></linearGradient>
      <radialGradient id={`${id}d`} cy=".32" r=".85"><stop offset="0" stopColor="#b91c1c" /><stop offset=".5" stopColor="#5f1029" /><stop offset="1" stopColor={ink} /></radialGradient>
    </defs>
    <polygon className="tier-rays" points={RAYS} fill="#f97316" />
    <polygon points={BURST} fill={`url(#${id}m)`} />
    <circle cx="256" cy="256" r="207" fill="#7c2d12" />
    <circle cx="256" cy="256" r="201" fill={`url(#${id}m)`} />
    <circle cx="256" cy="256" r="178" fill={`url(#${id}d)`} />
    {Array.from({ length: 16 }, (_, i) => { const [x, y] = at(i * 22.5, 189.5).split(","); return <circle key={i} cx={x} cy={y} r={i % 2 ? 4 : 7} fill={i % 2 ? "#fff6c9" : "#dc2626"} stroke="#7c2d12" strokeWidth="1.5" />; })}
  </>
);

/**
 * A struck medallion around server-provided artwork (viewBox 0 0 512 512).
 * Common: plain disc. Uncommon: thin ring. Rare: beaded rim. Epic: cut gem. Legendary: gold sunburst.
 */
export function AchievementIcon({ icon: _icon, tier, art, category, locked, unknown, className }: {
  icon?: string; tier: string; art?: string | null; category?: string; locked?: boolean; unknown?: boolean; className?: string;
}) {
  void _icon;
  const id = `m${useId().replace(/\W/g, "")}`;
  const p = palette(category);
  const r = tierRank(tier);
  const flashy = r >= 3 && !locked;
  const ink = locked ? "#8a8d93" : p.ink, ground = locked ? "#e4e4e2" : p.ground, accent = locked ? "#a3a5a9" : p.accent;
  const style = (flashy ? { color: r >= 4 ? "#ffe08a" : "#f5f0ff", "--art-accent": r >= 4 ? "#ffffff" : "#7ff3e4" } : { color: ink, "--art-accent": accent }) as CSSProperties;
  return (
    <svg viewBox="0 0 512 512" className={cn("shrink-0", locked && "opacity-70", flashy && (r >= 4 ? "tier-legendary" : "tier-epic"), className)} style={style} aria-hidden>
      {flashy ? (r >= 4 ? <Legendary id={id} ink={ink} /> : <Epic id={id} ink={ink} />) : (
        <>
          {r >= 3 ? <polygon points={r >= 4 ? BURST : OCTAGON.map((d) => at(d, 256)).join(" ")} fill={ink} /> : <circle cx="256" cy="256" r="246" fill={ink} />}
          {r === 2 && Array.from({ length: 36 }, (_, i) => { const [x, y] = at(i * 10, 226).split(","); return <circle key={i} cx={x} cy={y} r="7" fill={ground} />; })}
          {r === 1 && <circle cx="256" cy="256" r="226" fill="none" stroke={ground} strokeWidth="4" />}
          <circle cx="256" cy="256" r={r >= 3 ? 190 : 206} fill={ground} />
        </>
      )}
      <g transform={`translate(256 256) scale(${r >= 4 ? 0.54 : r === 3 ? 0.58 : 0.6}) translate(-256 -256)`}>
        {!unknown && art ? <g style={locked ? { filter: "grayscale(1)" } : undefined} dangerouslySetInnerHTML={{ __html: art }} /> : UNKNOWN}
      </g>
      {flashy && (
        <>
          <clipPath id={`${id}c`}><circle cx="256" cy="256" r="214" /></clipPath>
          <g clipPath={`url(#${id}c)`}><rect className="tier-shine" x="-150" y="-60" width={r >= 4 ? 90 : 60} height="632" fill={r >= 4 ? "#fff3c4" : "#ffffff"} opacity="0.5" /></g>
        </>
      )}
    </svg>
  );
}
