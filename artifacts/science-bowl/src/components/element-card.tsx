import type { CSSProperties } from "react";
import { colorOf, element, FAMILY } from "@/lib/elements";
import { tierRank } from "@/components/achievement-icon";
import { cn } from "@/lib/utils";

/** A collectible element card. Epic and Legendary cards are foil. */
export function ElementCard({ n, tier, special, className }: { n: number; tier: string; special?: boolean; className?: string }) {
  const e = element(n);
  const r = tierRank(tier);
  return (
    <div className={cn("element-card", r >= 3 && "foil", r >= 4 && "foil-legendary", className)} style={{ "--f": colorOf(n) } as CSSProperties} data-testid={`element-card-${n}`}>
      <div className="flex justify-between font-mono text-xs"><span>{n}</span><span>{tier}</span></div>
      <div className="font-display font-semibold text-7xl leading-none mt-5" aria-hidden>{e.symbol}</div>
      <div className="font-display text-2xl mt-3">{e.name}</div>
      <div className="text-xs mt-1">{FAMILY[e.family].label}</div>
      {special && <div className="mt-3 inline-block border border-current px-1.5 py-0.5 text-[11px]">Special edition</div>}
    </div>
  );
}
