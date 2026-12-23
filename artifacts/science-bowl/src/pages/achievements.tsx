import { useMemo, useState } from "react";
import { Lock, Pin, Search } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListAchievements,
  useUpdatePlayer,
  getListAchievementsQueryKey,
  getGetPlayerQueryKey,
  type Achievement,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { AchievementIcon } from "@/components/achievement-icon";
import { Empty, ErrorRow, Meter, Panel, Seg } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const CATS = ["all", "skill", "mastery", "team", "exploration", "legendary", "hidden"] as const;
type Filter = "all" | "unlocked" | "locked" | "hidden";

const date = (s: string) => {
  try {
    return format(parseISO(s), "d MMM yyyy");
  } catch {
    return s;
  }
};

export default function AchievementsPage() {
  const { playerId, player } = usePlayer();
  const qc = useQueryClient();
  const { toast } = useToast();
  const list = useListAchievements(playerId, { query: { queryKey: getListAchievementsQueryKey(playerId) } });
  const update = useUpdatePlayer();
  const [cat, setCat] = useState<(typeof CATS)[number]>("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const all = list.data ?? [];
  const unlocked = all.filter((a) => a.unlocked);
  const recent = useMemo(
    () => [...unlocked].filter((a) => a.unlockedAt).sort((a, b) => (b.unlockedAt ?? "").localeCompare(a.unlockedAt ?? "")).slice(0, 5),
    [unlocked],
  );
  const rarest = useMemo(
    () => [...unlocked].filter((a) => a.rarityPercent != null).sort((a, b) => (a.rarityPercent ?? 0) - (b.rarityPercent ?? 0)).slice(0, 5),
    [unlocked],
  );
  const shown = all.filter((a) => {
    if (cat !== "all" && a.category !== cat) return false;
    if (filter === "unlocked" && !a.unlocked) return false;
    if (filter === "locked" && a.unlocked) return false;
    if (filter === "hidden" && !a.hidden) return false;
    if (q) {
      const t = `${a.title ?? ""} ${a.description ?? ""} ${a.hint ?? ""}`.toLowerCase();
      if (!t.includes(q.toLowerCase())) return false;
    }
    return true;
  });
  const pinned = player.pinnedAchievements;

  const togglePin = (id: string) => {
    const next = pinned.includes(id) ? pinned.filter((x) => x !== id) : [...pinned, id];
    if (next.length > 6) {
      toast({ title: "Six pins maximum", description: "Unpin one first." });
      return;
    }
    update.mutate(
      { playerId, data: { pinnedAchievements: next } },
      { onSuccess: (p) => qc.setQueryData(getGetPlayerQueryKey(playerId), p) },
    );
  };

  if (list.isLoading)
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-3">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-24" />
        <div className="grid md:grid-cols-2 gap-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      </div>
    );
  if (list.isError)
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <Panel>
          <ErrorRow onRetry={() => list.refetch()} what="achievements" />
        </Panel>
      </div>
    );

  const completion = all.length ? unlocked.length / all.length : 0;
  const byId = new Map(all.map((a) => [a.id, a]));

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <PageHeader title="Achievements" meta={`${unlocked.length} of ${all.length} unlocked`}>
        <div className="w-56">
          <div className="flex justify-between font-mono text-xs mb-1">
            <span>Completion</span>
            <span data-testid="text-completion">{(completion * 100).toFixed(1)}%</span>
          </div>
          <Meter value={completion} />
        </div>
      </PageHeader>

      <div className="grid lg:grid-cols-3 gap-4 mb-6">
        <Panel title={`Pinned · ${pinned.length}/6`}>
          {pinned.length === 0 ? (
            <Empty title="Nothing pinned.">Pin up to six unlocked achievements to your profile.</Empty>
          ) : (
            <div className="p-3 grid grid-cols-6 gap-2">
              {pinned.map((id) => {
                const a = byId.get(id);
                return a ? (
                  <button key={id} title={a.title ?? ""} onClick={() => togglePin(id)} data-testid={`button-unpin-${id}`}>
                    <AchievementIcon icon={a.icon} tier={a.tier} className="w-full h-auto" />
                  </button>
                ) : null;
              })}
            </div>
          )}
        </Panel>
        <Panel title="Recently unlocked">
          {recent.length === 0 ? (
            <Empty title="None yet." />
          ) : (
            <ul>
              {recent.map((a) => (
                <li key={a.id} className="flex items-center gap-2 px-4 py-1.5 border-b last:border-b-0 text-sm">
                  <AchievementIcon icon={a.icon} tier={a.tier} className="w-6 h-6" />
                  <span className="flex-1 truncate">{a.title}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">{a.unlockedAt ? date(a.unlockedAt) : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Rarest unlocked">
          {rarest.length === 0 ? (
            <Empty title={unlocked.length ? "Rarity not yet available." : "None yet."} />
          ) : (
            <ul>
              {rarest.map((a) => (
                <li key={a.id} className="flex items-center gap-2 px-4 py-1.5 border-b last:border-b-0 text-sm">
                  <AchievementIcon icon={a.icon} tier={a.tier} className="w-6 h-6" />
                  <span className="flex-1 truncate">{a.title}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">{a.rarityPercent?.toFixed(1)}% of players</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3 border-b">
        {CATS.map((c) => {
          const n = c === "all" ? all.length : all.filter((a) => a.category === c).length;
          return (
            <button
              key={c}
              data-testid={`tab-category-${c}`}
              onClick={() => setCat(c)}
              className={cn("px-2.5 h-9 text-sm capitalize border-b-2 -mb-px", cat === c ? "border-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {c} <span className="font-mono text-[11px] text-muted-foreground">{n}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2 mb-4">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            data-testid="input-achievement-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            className="h-8 pl-8 pr-2 w-52 bg-card border border-input rounded-sm text-[13px]"
          />
        </div>
        <Seg
          testid="seg-filter"
          value={filter}
          onChange={(v) => setFilter(v as Filter)}
          options={[
            { value: "all", label: "All" },
            { value: "unlocked", label: "Unlocked" },
            { value: "locked", label: "Locked" },
            { value: "hidden", label: "Hidden" },
          ]}
        />
      </div>

      {shown.length === 0 ? (
        <div className="border">
          <Empty title="No achievements match." />
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 border-l border-t">
          {shown.map((a) => (
            <Row key={a.id} a={a} pinned={pinned.includes(a.id)} onPin={() => togglePin(a.id)} pinDisabled={update.isPending} />
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ a, pinned, onPin, pinDisabled }: { a: Achievement; pinned: boolean; onPin: () => void; pinDisabled: boolean }) {
  const unknown = a.hidden && !a.unlocked;
  const progress = a.progress != null && a.target ? a.progress / a.target : null;
  return (
    <div className={cn("border-r border-b p-3 flex gap-3 bg-card", !a.unlocked && "bg-background")} data-testid={`card-achievement-${a.id}`}>
      <AchievementIcon icon={a.icon} tier={a.tier} locked={!a.unlocked} unknown={unknown} className="w-11 h-11" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {!a.unlocked && <Lock className="w-3 h-3 text-muted-foreground shrink-0" />}
          <span className={cn("text-sm font-medium truncate", !a.unlocked && "text-muted-foreground")}>{unknown ? "Unknown" : a.title}</span>
          <span className="ml-auto font-mono text-[10px] uppercase text-muted-foreground border px-1">{a.tier}</span>
        </div>
        <div className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
          {unknown ? (a.hint ? `Hint: ${a.hint}` : "Hidden achievement") : a.description}
        </div>
        {a.unavailableReason && <div className="text-[11px] font-mono text-muted-foreground mt-1">Not yet available</div>}
        {progress != null && !a.unlocked && (
          <div className="flex items-center gap-2 mt-1.5">
            <Meter value={progress} className="flex-1" />
            <span className="font-mono text-[10.5px] text-muted-foreground">
              {a.progress}/{a.target}
            </span>
          </div>
        )}
        <div className="flex items-center gap-2 mt-1.5 font-mono text-[10.5px] text-muted-foreground">
          <span>{a.rarityPercent != null ? `${a.rarityPercent.toFixed(1)}% of players` : "rarity not yet available"}</span>
          {a.timesEarned > 1 && <span>· ×{a.timesEarned}</span>}
          {a.unlocked && (
            <button
              onClick={onPin}
              disabled={pinDisabled}
              data-testid={`button-pin-${a.id}`}
              className={cn("ml-auto inline-flex items-center gap-1 hover:text-foreground", pinned && "text-foreground")}
            >
              <Pin className="w-3 h-3" /> {pinned ? "Pinned" : "Pin"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
