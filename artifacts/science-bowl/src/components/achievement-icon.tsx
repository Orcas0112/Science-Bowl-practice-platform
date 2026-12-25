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

/**
 * A struck medallion around server-provided artwork (viewBox 0 0 512 512).
 * Common/Uncommon: plain disc. Rare: beaded rim. Epic: notched octagonal plate with double rim.
 * Legendary: rayed star plate with laurel ticks and accent ring.
 */
export function AchievementIcon({
  icon: _icon,
  tier,
  art,
  category,
  locked,
  unknown,
  className,
}: {
  icon?: string;
  tier: string;
  art?: string | null;
  category?: string;
  locked?: boolean;
  unknown?: boolean;
  className?: string;
}) {
  void _icon;
  const p = palette(category);
  const r = tierRank(tier);
  const ink = locked ? "#8a8d93" : p.ink;
  const ground = locked ? "#e4e4e2" : p.ground;
  const accent = locked ? "#a3a5a9" : p.accent;
  const style = { color: ink, "--art-accent": accent } as CSSProperties;
  const showArt = !unknown && art;
  const shine = `shine-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 512 512" className={cn("shrink-0", locked ? "opacity-70" : r >= 3 && !unknown && (r >= 4 ? "tier-legendary" : "tier-epic"), className)} style={style} aria-hidden>
      {r >= 4 ? (
        <>
          <polygon
            points={Array.from({ length: 32 }, (_, i) => {
              const a = (i * Math.PI) / 16 - Math.PI / 2;
              const rad = i % 2 ? 222 : 254;
              return `${256 + rad * Math.cos(a)},${256 + rad * Math.sin(a)}`;
            }).join(" ")}
            fill={ink}
          />
          <circle cx="256" cy="256" r="210" fill={accent} />
          <circle cx="256" cy="256" r="196" fill={ink} />
        </>
      ) : r === 3 ? (
        <>
          <polygon points="160,12 352,12 500,160 500,352 352,500 160,500 12,352 12,160" fill={ink} />
          <polygon points="166,30 346,30 482,166 482,346 346,482 166,482 30,346 30,166" fill="none" stroke={ground} strokeWidth="6" />
          <circle cx="256" cy="256" r="200" fill={accent} />
          <circle cx="256" cy="256" r="190" fill={ink} />
        </>
      ) : (
        <>
          <circle cx="256" cy="256" r="246" fill={ink} />
          {r === 2 &&
            Array.from({ length: 36 }, (_, i) => {
              const a = (i * Math.PI) / 18;
              return <circle key={i} cx={256 + 226 * Math.cos(a)} cy={256 + 226 * Math.sin(a)} r="7" fill={ground} />;
            })}
          {r === 1 && <circle cx="256" cy="256" r="226" fill="none" stroke={ground} strokeWidth="4" />}
        </>
      )}
      <circle cx="256" cy="256" r={r >= 3 ? 180 : 206} fill={ground} />
      {r >= 4 &&
        Array.from({ length: 24 }, (_, i) => {
          const a = (i * Math.PI) / 12;
          return (
            <line
              key={i}
              x1={256 + 186 * Math.cos(a)}
              y1={256 + 186 * Math.sin(a)}
              x2={256 + 192 * Math.cos(a)}
              y2={256 + 192 * Math.sin(a)}
              stroke={ground}
              strokeWidth="4"
            />
          );
        })}
      <g transform={r >= 3 ? "translate(256 256) scale(0.62) translate(-256 -256)" : "translate(256 256) scale(0.7) translate(-256 -256)"}>
        {showArt ? <g style={locked ? { filter: "grayscale(1)" } : undefined} dangerouslySetInnerHTML={{ __html: art }} /> : unknown || !art ? UNKNOWN : null}
      </g>
      {r >= 4 && !locked && !unknown && (
        <>
          <clipPath id={shine}><circle cx="256" cy="256" r="222" /></clipPath>
          <g clipPath={`url(#${shine})`}><rect className="tier-shine" x="-150" y="-60" width="90" height="632" fill="#ffe9a8" opacity="0.55" /></g>
        </>
      )}
    </svg>
  );
}
