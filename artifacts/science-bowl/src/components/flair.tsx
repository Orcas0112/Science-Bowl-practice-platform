import { getGetFlairArtQueryKey, useGetFlairArt, type Flair as FlairData } from "@workspace/api-client-react";
import { AchievementIcon } from "@/components/achievement-icon";
import { cn } from "@/lib/utils";

/** The badge a player shows beside their name. */
export function FlairBadge({ flair, className }: { flair?: FlairData | null; className?: string }) {
  // Rooms send only the badge's id; its artwork is fetched once and kept.
  const id = flair?.id ?? "";
  const fetched = useGetFlairArt(id, { query: { queryKey: getGetFlairArtQueryKey(id), enabled: !!flair && !flair.art, staleTime: Infinity } });
  if (!flair) return null;
  const art = flair.art ?? fetched.data?.art ?? "<g/>"; // a blank medal until it arrives
  return (
    <span className={cn("inline-block shrink-0 w-6 h-6", className)} title={`${flair.title} · ${flair.tier}`} data-testid="flair">
      <AchievementIcon tier={flair.tier} category={flair.category} art={art} className="block w-full h-full" />
      <span className="sr-only">{flair.title}</span>
    </span>
  );
}

/** The same badge's name, worn as a title. */
export function FlairTitle({ flair, className }: { flair?: FlairData | null; className?: string }) {
  if (!flair) return null;
  return <span className={cn("block truncate text-[11px] italic text-muted-foreground", className)} aria-hidden>{flair.title}</span>;
}
