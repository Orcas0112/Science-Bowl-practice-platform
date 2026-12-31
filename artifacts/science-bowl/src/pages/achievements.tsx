import { useMemo, useState } from "react";
import { BadgeCheck, Lock, Pin, PinOff, Search, Volume2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListAchievements,
  useUpdatePlayer,
  getListAchievementsQueryKey,
  getGetPlayerQueryKey,
  type Achievement,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { AchievementIcon, palette, tierRank, TIER_ORDER } from "@/components/achievement-icon";
import { FlairBadge } from "@/components/flair";
import { Banner, NameFrame } from "@/components/name-frame";
import { PlatePicker } from "@/components/plate-picker";
import { PlateButton, RewardButton, RewardLabel } from "@/components/rewards";
import { Btn, Empty, ErrorRow, Meter, Panel, Seg } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { element } from "@/lib/elements";
import { plateName } from "@/lib/plates";
import { usePlayer } from "@/lib/player";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const CATS = ["milestone", "skill", "mastery", "team", "exploration", "legendary", "hidden"] as const;
type Filter = "all" | "unlocked" | "locked";

const date = (s: string) => {
  try {
    return format(parseISO(s), "d MMM yyyy");
  } catch {
    return s;
  }
};
const isUnknown = (a: Achievement) => a.hidden && !a.unlocked;
const titleOf = (a: Achievement) => (isUnknown(a) ? "Secret award" : a.title ?? "Untitled");
const rarityText = (a: Achievement) => (a.rarityPercent != null ? `${a.rarityPercent.toFixed(1)}% of players have it` : null);
/** Earned first, then the easiest and closest; awards nobody can earn yet go last. */
const share = (a: Achievement) => (a.progress != null && a.target ? a.progress / a.target : 0);
const easyFirst = (x: Achievement, y: Achievement) =>
  Number(!!x.unavailableReason) - Number(!!y.unavailableReason) || Number(y.unlocked) - Number(x.unlocked) || tierRank(x.tier) - tierRank(y.tier) || share(y) - share(x);
const tierLabel = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();

function Medal({ a, className }: { a: Achievement; className?: string }) {
  return <AchievementIcon icon={a.icon} tier={a.tier} art={a.art} category={a.category} locked={!a.unlocked} unknown={isUnknown(a) || !a.art} className={className} />;
}

export default function AchievementsPage() {
  const { playerId, player } = usePlayer();
  const qc = useQueryClient();
  const { toast } = useToast();
  const list = useListAchievements(playerId, { query: { queryKey: getListAchievementsQueryKey(playerId) } });
  const update = useUpdatePlayer();
  const [cat, setCat] = useState<string>("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [tier, setTier] = useState<string>("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const all = useMemo(() => list.data ?? [], [list.data]);
  const unlocked = useMemo(() => all.filter((a) => a.unlocked), [all]);
  const recent = useMemo(
    () => unlocked.filter((a) => a.unlockedAt).sort((a, b) => (b.unlockedAt ?? "").localeCompare(a.unlockedAt ?? "")).slice(0, 6),
    [unlocked],
  );
  const pinned = player.pinnedAchievements;

  const setFlair = (id: string | null) =>
    update.mutate(
      { playerId, data: { flair: id } },
      {
        onSuccess: (p) => qc.setQueryData(getGetPlayerQueryKey(playerId), p),
        onError: () => toast({ title: "Could not update your flair", variant: "destructive" }),
      },
    );

  const togglePin = (id: string) => {
    const next = pinned.includes(id) ? pinned.filter((x) => x !== id) : [...pinned, id];
    if (next.length > 6) {
      toast({ title: "Six pins maximum", description: "Unpin one first." });
      return;
    }
    update.mutate(
      { playerId, data: { pinnedAchievements: next } },
      {
        onSuccess: (p) => qc.setQueryData(getGetPlayerQueryKey(playerId), p),
        onError: () => toast({ title: "Could not update pins", variant: "destructive" }),
      },
    );
  };

  if (list.isLoading)
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40" />
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[3/4]" />
          ))}
        </div>
      </div>
    );
  if (list.isError)
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <Panel>
          <ErrorRow onRetry={() => list.refetch()} what="awards" />
        </Panel>
      </div>
    );

  const byId = new Map(all.map((a) => [a.id, a]));
  // The closest awards the player has started; a newcomer sees the first ones instead.
  const next = all
    .filter((a) => !a.unlocked && !a.hidden && !a.unavailableReason)
    .sort((x, y) => share(y) - share(x) || Number(y.category === "milestone") - Number(x.category === "milestone") || tierRank(x.tier) - tierRank(y.tier))
    .slice(0, 3);
  const rewards = all.filter((a) => a.reward);
  const secrets = all.filter((a) => a.hidden);
  const secretsFound = secrets.filter((a) => a.unlocked).length;
  const open = openId ? byId.get(openId) ?? null : null;
  const tiers = TIER_ORDER.filter((t) => all.some((a) => a.tier.toLowerCase() === t));

  const shown = all.filter((a) => {
    if (cat !== "all" && a.category !== cat) return false;
    if (tier !== "all" && a.tier.toLowerCase() !== tier) return false;
    if (filter === "unlocked" && !a.unlocked) return false;
    if (filter === "locked" && a.unlocked) return false;
    if (q) {
      const t = `${isUnknown(a) ? "" : `${a.title ?? ""} ${a.description ?? ""}`} ${a.hint ?? ""} ${a.tier}`.toLowerCase();
      if (!t.includes(q.toLowerCase())) return false;
    }
    return true;
  });
  const groups = CATS.map((c) => ({
    c,
    items: shown.filter((a) => a.category === c).sort(easyFirst),
  })).filter((g) => g.items.length);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <PageHeader title="Awards" meta={`${unlocked.length} of ${all.length} earned`}>
        <div>
          <Link href="/collection" className="inline-block text-sm underline underline-offset-4" data-testid="link-collection">See your cards and frames</Link>
        </div>
      </PageHeader>

      <section className="mb-6" data-testid="section-next">
        <h2 className="font-display text-xl font-semibold mb-3">Almost there</h2>
        <div className="grid md:grid-cols-3 gap-3">
          {next.map((a) => (
            <button key={a.id} onClick={() => setOpenId(a.id)} className="border bg-card p-4 flex items-center gap-4 text-left hover:bg-muted/40" data-testid={`button-next-${a.id}`}>
              <AchievementIcon tier={a.tier} art={a.art} category={a.category} className="w-16 h-16" />
              <span className="min-w-0 flex-1 grid gap-1">
                <span className="text-sm font-semibold">{a.title}</span>
                <span className="text-xs text-muted-foreground">{a.description}</span>
                {a.progress != null && a.target && (
                  <span className="flex items-center gap-2">
                    <Meter value={share(a)} className="flex-1 h-2" />
                    <span className="font-mono text-[11px]">{a.progress}/{a.target}</span>
                  </span>
                )}
                {a.plate && <span className="text-xs">You get: {plateName(a.plate)}</span>}
                {a.reward && <span className="text-xs inline-flex items-center gap-1.5">You get: <RewardLabel reward={a.reward} /></span>}
              </span>
            </button>
          ))}
        </div>
      </section>

      <PlatePicker all={all} onOpen={setOpenId} />

      <section className="border bg-card mb-6 p-5" data-testid="section-rewards">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
          <h2 className="font-display text-xl font-semibold">Your rewards</h2>
          <span className="font-mono text-xs text-muted-foreground">{rewards.filter((a) => a.unlocked).length} of {rewards.length}</span>
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          Friends in a room hear your buzzer and see your name color. Right now you look like this:{" "}
          <NameFrame frame={player.frame} banner={player.banner} nameStyle={player.nameStyle} className="font-semibold align-middle">{player.nickname}</NameFrame>
          <FlairBadge flair={player.flair} className="align-middle ml-1" />
        </p>
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {[...rewards].sort((x, y) => Number(y.unlocked) - Number(x.unlocked)).map((a) => (
            <li key={a.id} className={cn("border px-3 py-2 min-h-14 flex items-center gap-3 text-sm", !a.unlocked && "bg-background")} data-testid={`reward-${a.reward!.id}`}>
              {a.unlocked ? (
                <>
                  <span className="flex-1 min-w-0 truncate">{a.reward!.kind === "name" ? <NameFrame nameStyle={a.reward!.id} className="font-semibold">{player.nickname}</NameFrame> : <Volume2 className="w-4 h-4" />}</span>
                  <RewardButton reward={a.reward!} />
                </>
              ) : (
                <button onClick={() => setOpenId(a.id)} className="flex-1 min-w-0 text-left hover:underline underline-offset-4">
                  <span className="flex items-center gap-1.5"><Lock className="w-3 h-3 shrink-0 text-muted-foreground" />{a.reward!.name}</span>
                  <span className="block text-xs text-muted-foreground">{a.description}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Cabinet: pinned shelf + category ledger */}
      <section className="border bg-card mb-6 grid lg:grid-cols-[1fr_300px]">
        <div className="p-5 border-b lg:border-b-0 lg:border-r">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Display case · {pinned.length}/6</h2>
            <span className="text-[11.5px] text-muted-foreground">Shown on your profile</span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, i) => {
              const a = pinned[i] ? byId.get(pinned[i]) : undefined;
              return a ? (
                <button key={a.id} onClick={() => setOpenId(a.id)} className="group text-center" data-testid={`button-pinned-${a.id}`}>
                  <div className="aspect-square p-1.5 transition-transform group-hover:-translate-y-0.5">
                    <Medal a={a} className="w-full h-full" />
                  </div>
                  <div className="h-1.5 bg-muted border-t mt-1" />
                  <div className="text-[11px] mt-1.5 truncate">{titleOf(a)}</div>
                </button>
              ) : (
                <div key={i} className="text-center">
                  <div className="aspect-square rounded-full border border-dashed grid place-items-center text-muted-foreground/60 font-mono text-[10px]">{i + 1}</div>
                  <div className="h-1.5 bg-muted border-t mt-1" />
                  <div className="text-[11px] mt-1.5 text-muted-foreground">Empty</div>
                </div>
              );
            })}
          </div>
          {recent.length > 0 && (
            <div className="mt-5 pt-4 border-t">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground mb-2">Recently earned</h3>
              <ul className="flex flex-wrap gap-x-5 gap-y-2">
                {recent.map((a) => (
                  <li key={a.id}>
                    <button onClick={() => setOpenId(a.id)} className="flex items-center gap-2 text-sm hover:underline" data-testid={`button-recent-${a.id}`}>
                      <Medal a={a} className="w-7 h-7" />
                      <span className="truncate max-w-[160px]">{titleOf(a)}</span>
                      <span className="font-mono text-[10.5px] text-muted-foreground">{a.unlockedAt ? date(a.unlockedAt) : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="p-5">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground mb-3">By category</h2>
          <ul className="space-y-2.5">
            {CATS.map((c) => {
              const items = all.filter((a) => a.category === c);
              if (!items.length) return null;
              const got = items.filter((a) => a.unlocked).length;
              const p = palette(c);
              return (
                <li key={c}>
                  <button className="w-full text-left" onClick={() => setCat(cat === c ? "all" : c)} data-testid={`button-category-progress-${c}`}>
                    <div className="flex justify-between text-[12.5px] mb-1">
                      <span className={cn("flex items-center gap-2", cat === c && "font-medium")}>
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: p.ink }} />
                        {p.label}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {got}/{items.length}
                      </span>
                    </div>
                    <div className="h-1.5 bg-muted">
                      <div className="h-full origin-left" style={{ background: p.ink, transform: `scaleX(${got / items.length})` }} />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            data-testid="input-achievement-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search" aria-label="Search awards"
            className="h-8 pl-8 pr-2 w-52 bg-card border border-input rounded-sm text-[13px]"
          />
        </div>
        <Seg
          testid="seg-filter"
          value={filter}
          onChange={(v) => setFilter(v as Filter)}
          options={[
            { value: "all", label: "All" },
            { value: "unlocked", label: "Earned" },
            { value: "locked", label: "To earn" },
          ]}
        />
        <select data-testid="select-category" value={cat} onChange={(e) => setCat(e.target.value)} className="h-8 px-2 bg-card border border-input rounded-sm text-[13px]">
          <option value="all">All categories</option>
          {CATS.map((c) => (
            <option key={c} value={c}>
              {palette(c).label}
            </option>
          ))}
        </select>
        <select data-testid="select-tier" value={tier} onChange={(e) => setTier(e.target.value)} className="h-8 px-2 bg-card border border-input rounded-sm text-[13px]">
          <option value="all">All tiers</option>
          {tiers.map((t) => (
            <option key={t} value={t}>
              {tierLabel(t)}
            </option>
          ))}
        </select>
        <span className="ml-auto font-mono text-[11px] text-muted-foreground">{shown.length} shown</span>
      </div>

      {groups.length === 0 ? (
        <div className="border">
          <Empty title="No awards match.">Clear the search or pick another filter.</Empty>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map(({ c, items }) => {
            const p = palette(c);
            return (
              <section key={c} data-testid={`section-category-${c}`}>
                <div className="flex items-center gap-3 mb-3">
                  <span className="w-1 h-5" style={{ background: p.ink }} />
                  <h2 className="font-display text-lg">{p.label}</h2>
                  <span className="flex-1 border-t" />
                  <span className="font-mono text-[11px] text-muted-foreground">{items.length}</span>
                </div>
                {c === "hidden" && <p className="text-sm text-muted-foreground mb-3">You have found {secretsFound} of {secrets.length}. What each one needs is a surprise until you earn it.</p>}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px bg-border border">
                  {items.map((a) => (
                    <Plate key={a.id} a={a} pinned={pinned.includes(a.id)} onOpen={() => setOpenId(a.id)} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-w-2xl p-0 gap-0 overflow-y-auto max-h-[90vh]">
          {open && <Detail a={open} pinned={pinned.includes(open.id)} onPin={() => togglePin(open.id)} worn={player.flair?.id === open.id} onWear={() => setFlair(player.flair?.id === open.id ? null : open.id)} pinBusy={update.isPending} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Plate({ a, pinned, onOpen }: { a: Achievement; pinned: boolean; onOpen: () => void }) {
  const r = tierRank(a.tier);
  const big = r >= 3;
  const p = palette(a.category);
  const progress = a.progress != null && a.target ? a.progress / a.target : null;
  return (
    <button
      onClick={onOpen}
      data-testid={`card-achievement-${a.id}`}
      className={cn(
        "group relative text-left p-3 flex flex-col bg-card hover:bg-muted/40 transition-colors",
        !a.unlocked && "bg-background",
        big && "col-span-2 sm:flex-row sm:items-center sm:gap-4",
      )}
    >
      {r >= 4 && a.unlocked && <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: p.accent }} />}
      <div className={cn("relative mx-auto", big ? "w-36 sm:w-40 shrink-0" : "w-24")}>
        <Medal a={a} className="w-full h-auto transition-transform group-hover:-translate-y-0.5" />
        {pinned && <Pin className="absolute top-0 right-0 w-3.5 h-3.5" style={{ color: p.ink }} />}
        {a.timesEarned > 1 && (
          <span className="absolute bottom-0 right-0 font-mono text-[10px] px-1 bg-card border" data-testid={`text-times-${a.id}`}>
            ×{a.timesEarned}
          </span>
        )}
      </div>
      <div className={cn("min-w-0 mt-2", big ? "sm:mt-0 flex-1" : "text-center")}>
        <div className={cn("font-mono text-[9.5px] uppercase tracking-[0.16em]", r >= 3 ? "" : "text-muted-foreground")} style={r >= 3 && a.unlocked ? { color: p.ink } : undefined}>
          {a.tier}
        </div>
        <div className={cn("text-[13px] font-medium leading-tight mt-0.5", !big && "line-clamp-2", !a.unlocked && "text-muted-foreground")}>
          {!a.unlocked && <Lock className="inline w-3 h-3 mr-1 -mt-0.5" />}
          {titleOf(a)}
        </div>
        {big && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{isUnknown(a) ? (a.hint ? `Hint: ${a.hint}` : "A surprise") : a.description}</p>}
        {a.unavailableReason && <div className="font-mono text-[10px] text-muted-foreground mt-1">Not yet available</div>}
        {progress != null && !a.unlocked && !a.unavailableReason && (
          <div className="flex items-center gap-1.5 mt-1.5">
            <Meter value={progress} className="flex-1" />
            <span className="font-mono text-[10px] text-muted-foreground">
              {a.progress}/{a.target}
            </span>
          </div>
        )}
        {a.plate && <div className="text-[11px] mt-1 truncate">Gives: {plateName(a.plate)}</div>}
        {a.reward && <div className="text-[11px] mt-1 truncate">Gives: {a.reward.name}</div>}
        {rarityText(a) && <div className="font-mono text-[10px] text-muted-foreground mt-1">{rarityText(a)}</div>}
      </div>
    </button>
  );
}

function Detail({ a, pinned, onPin, pinBusy, worn, onWear }: { a: Achievement; pinned: boolean; onPin: () => void; pinBusy: boolean; worn: boolean; onWear: () => void }) {
  const p = palette(a.category);
  const unknown = isUnknown(a);
  const progress = a.progress != null && a.target ? a.progress / a.target : null;
  return (
    <div className="grid sm:grid-cols-[260px_1fr]" data-testid={`detail-achievement-${a.id}`}>
      <div className="p-8 grid place-items-center border-b sm:border-b-0 sm:border-r" style={{ background: a.unlocked ? p.ground : undefined }}>
        <Medal a={a} className="w-full max-w-[220px] h-auto" />
      </div>
      <div className="p-6 flex flex-col">
        <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted-foreground">
          {p.label} · {a.tier}
        </div>
        <DialogTitle className="font-display text-2xl mt-1">{titleOf(a)}</DialogTitle>
        <DialogDescription className="text-sm mt-2">{unknown ? (a.hint ? `Hint: ${a.hint}` : "A secret award. What it needs is shown when you earn it.") : a.description}</DialogDescription>
        {a.unavailableReason && (
          <div className="mt-3 border px-3 py-2 text-xs">
            <span className="font-medium">Not yet available.</span> <span className="text-muted-foreground">{a.unavailableReason}</span>
          </div>
        )}
        <dl className="mt-4 grid grid-cols-2 gap-y-2 text-[12.5px] border-t pt-4">
          <dt className="text-muted-foreground">Status</dt>
          <dd data-testid="text-detail-status">{a.unlocked ? (a.unlockedAt ? `Earned ${date(a.unlockedAt)}` : "Earned") : "Not yet"}</dd>
          {progress != null && (
            <>
              <dt className="text-muted-foreground">Progress</dt>
              <dd className="flex items-center gap-2">
                <Meter value={Math.min(1, progress)} className="flex-1" />
                <span className="font-mono text-[11px]">
                  {a.progress}/{a.target}
                </span>
              </dd>
            </>
          )}
          {a.card && (
            <>
              <dt className="text-muted-foreground">Gives</dt>
              <dd><Link href={`/collection?element=${a.card.element}`} className="underline underline-offset-4" data-testid="link-card">{element(a.card.element).name} card and frame</Link></dd>
            </>
          )}
          {a.plate && (
            <>
              <dt className="text-muted-foreground">Gives</dt>
              <dd className="min-w-0"><Banner banner={a.plate}>{plateName(a.plate)}</Banner></dd>
            </>
          )}
          {a.reward && (
            <>
              <dt className="text-muted-foreground">Gives</dt>
              <dd className="min-w-0"><RewardLabel reward={a.reward} /></dd>
            </>
          )}
          {rarityText(a) && (
            <>
              <dt className="text-muted-foreground">Rarity</dt>
              <dd className="font-mono text-[12px]">{rarityText(a)}</dd>
            </>
          )}
        </dl>
        <div className="mt-auto pt-5 flex flex-wrap gap-2">
          {a.unlocked && a.plate && <PlateButton plate={a.plate} />}
          {a.unlocked && a.reward && <RewardButton reward={a.reward} />}
          {a.unlocked && (
            <Btn variant={worn ? "line" : "solid"} onClick={onWear} disabled={pinBusy} data-testid={`button-flair-${a.id}`}>
              <BadgeCheck className="w-4 h-4" /> {worn ? "Stop showing by my name" : "Show by my name"}
            </Btn>
          )}
          {a.unlocked ? (
            <Btn variant="line" onClick={onPin} disabled={pinBusy} data-testid={`button-pin-${a.id}`}>
              {pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />} {pinned ? "Remove from display case" : "Pin to display case"}
            </Btn>
          ) : (
            <span className="text-xs text-muted-foreground">Earn it to show it by your name.</span>
          )}
        </div>
      </div>
    </div>
  );
}
