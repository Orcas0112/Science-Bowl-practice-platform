import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Check } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearch } from "wouter";
import {
  useListAchievements, useUpdatePlayer, getListAchievementsQueryKey, getGetPlayerQueryKey,
  type Achievement, type NameFrame as FrameData,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { ElementCard } from "@/components/element-card";
import { frameName, NameFrame } from "@/components/name-frame";
import { tierRank } from "@/components/achievement-icon";
import { Btn, ErrorRow, Meter, Panel } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { colorOf, element, ELEMENTS, FAMILY, ROW_ENDS, ROW_FRAMES } from "@/lib/elements";
import { usePlayer } from "@/lib/player";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const frameOf = (a: Achievement): FrameData => ({ id: a.id, tier: a.tier, element: a.card!.element, row: null });

export default function CollectionPage() {
  const { playerId, player } = usePlayer();
  const qc = useQueryClient();
  const { toast } = useToast();
  const list = useListAchievements(playerId, { query: { queryKey: getListAchievementsQueryKey(playerId) } });
  const update = useUpdatePlayer();
  const linked = Number(new URLSearchParams(useSearch()).get("element"));
  const [open, setOpen] = useState<number | null>(ELEMENTS[linked - 1] ? linked : null);

  // The badges that give each element, best first. Hidden badges say nothing until they are earned.
  const sources = useMemo(() => {
    const by = new Map<number, Achievement[]>();
    for (const a of list.data ?? []) if (a.card) by.set(a.card.element, [...(by.get(a.card.element) ?? []), a]);
    for (const l of by.values()) l.sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || tierRank(b.tier) - tierRank(a.tier));
    return by;
  }, [list.data]);

  const use = (frame: FrameData | null) =>
    update.mutate(
      { playerId, data: { frame: frame?.id ?? null } },
      {
        onSuccess: (p) => {
          qc.setQueryData(getGetPlayerQueryKey(playerId), p);
          toast({ title: frame ? `${frameName(frame)} is on` : "Frame removed" });
        },
        onError: () => toast({ title: "Could not change your frame", variant: "destructive" }),
      },
    );

  if (list.isLoading) return <div className="max-w-7xl mx-auto px-4 py-8 space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-96" /></div>;
  if (list.isError) return <div className="max-w-7xl mx-auto px-4 py-8"><Panel><ErrorRow onRetry={() => list.refetch()} what="your collection" /></Panel></div>;

  const owned = (n: number) => !!sources.get(n)?.some((a) => a.unlocked);
  const count = ELEMENTS.filter((e) => owned(e.n)).length;
  const worn = player.frame;
  const useButton = (f: FrameData) => (
    <Btn variant={worn?.id === f.id ? "line" : "solid"} disabled={update.isPending} onClick={() => use(worn?.id === f.id ? null : f)} data-testid={`button-frame-${f.id}`}>
      {worn?.id === f.id ? "Remove frame" : "Use frame"}
    </Btn>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <PageHeader title="Collection" meta={`${count} of 118 elements`}>
        <div className="w-56"><Meter value={count / 118} /></div>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-6 text-sm">
        <span className="text-muted-foreground">Your name in matches and rooms</span>
        <NameFrame frame={worn} banner={player.banner} nameStyle={player.nameStyle} className="font-medium text-base">{player.nickname}</NameFrame>
        {worn ? (
          <button className="text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => use(null)} disabled={update.isPending} data-testid="button-frame-none">Remove</button>
        ) : (
          <span className="text-muted-foreground">{count ? "Open a card you own to use its frame." : "Earn a badge to get your first card and frame."}</span>
        )}
      </div>

      <div className="overflow-x-auto pb-3" tabIndex={0} role="region" aria-label="Periodic table">
        <div className="periodic" data-testid="periodic-table">
          {ELEMENTS.map((e) => {
            const have = owned(e.n);
            const best = sources.get(e.n)?.[0];
            return (
              <button
                key={e.n}
                onClick={() => setOpen(e.n)}
                data-testid={`element-${e.n}`}
                data-owned={have}
                aria-label={`${e.name}, ${have ? "collected" : "not collected"}`}
                className={cn("element-cell", have && "owned", have && tierRank(best!.tier) >= 3 && "foil")}
                style={{ gridColumn: e.col, gridRow: e.line, "--f": colorOf(e.n) } as CSSProperties}
              >
                <span className="font-mono text-[9px] leading-none">{e.n}</span>
                <span className="font-display font-semibold text-lg leading-none">{e.symbol}</span>
              </button>
            );
          })}
          <span className="self-center text-center font-mono text-[9px] text-muted-foreground" style={{ gridColumn: 3, gridRow: 6 }}>57–71</span>
          <span className="self-center text-center font-mono text-[9px] text-muted-foreground" style={{ gridColumn: 3, gridRow: 7 }}>89–103</span>
        </div>
      </div>

      <h2 className="font-display text-xl mt-8 mb-1">Complete a row</h2>
      <p className="text-sm text-muted-foreground mb-3">Collect every element in a row to light up a neon frame.</p>
      <ul className="border bg-card">
        {ROW_FRAMES.map((r, i) => {
          const from = (ROW_ENDS[i - 1] ?? 0) + 1, size = ROW_ENDS[i]! - from + 1;
          const got = ELEMENTS.filter((e) => e.row === i + 1 && owned(e.n)).length;
          const f: FrameData = { id: `row-${i + 1}`, tier: "Row", element: null, row: i + 1 };
          return (
            <li key={r.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 border-b last:border-b-0" data-testid={`row-reward-${i + 1}`}>
              <span className="w-14 text-sm">Row {i + 1}</span>
              <span className={cn("w-44", got < size && "opacity-60")}><NameFrame frame={f} className="text-sm">{r.name}</NameFrame></span>
              <Meter value={got / size} className="flex-1 min-w-24" />
              <span className="font-mono text-xs text-muted-foreground w-12 text-right">{got}/{size}</span>
              <span className="w-32 text-right">{got === size ? useButton(f) : <span className="text-xs text-muted-foreground">{size - got} to go</span>}</span>
            </li>
          );
        })}
      </ul>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-2xl p-0 gap-0 overflow-y-auto max-h-[90vh]">
          {open !== null && <CardDetail n={open} sources={sources.get(open) ?? []} name={player.nickname} useButton={useButton} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CardDetail({ n, sources, name, useButton }: { n: number; sources: Achievement[]; name: string; useButton: (f: FrameData) => ReactNode }) {
  const e = element(n);
  const best = sources[0];
  const have = !!best?.unlocked;
  return (
    <div className="grid sm:grid-cols-[250px_1fr]" data-testid={`detail-element-${n}`}>
      <div className="p-6 grid place-items-center border-b sm:border-b-0 sm:border-r">
        {have ? (
          <ElementCard n={n} tier={best.tier} special={best.card!.special} />
        ) : (
          <div className="w-[200px] h-[270px] border-2 border-dashed rounded-md grid place-items-center text-center text-muted-foreground">
            <div><div className="font-display text-6xl">{e.symbol}</div><div className="mt-3 text-sm">Not collected yet</div></div>
          </div>
        )}
      </div>
      <div className="p-6">
        <DialogTitle className="font-display text-2xl">{e.name}</DialogTitle>
        <DialogDescription className="text-sm mt-2 text-foreground">{e.fact}</DialogDescription>
        <p className="text-xs text-muted-foreground mt-2">Element {n} · {FAMILY[e.family].label}</p>
        <ul className="mt-5 border-t">
          {sources.map((a) => (
            <li key={a.id} className="py-3 border-b">
              <div className="text-sm font-medium flex items-center gap-1.5">
                {a.unlocked && <Check className="w-4 h-4" aria-label="Earned" />}
                {a.title}
                <span className="font-normal text-muted-foreground">· {a.tier}{a.card!.special ? ", special edition" : ""}</span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{a.unavailableReason ? "Not available yet." : a.description}</p>
              <div className="flex flex-wrap items-center justify-between gap-3 mt-2.5">
                <NameFrame frame={frameOf(a)} className="text-sm font-medium max-w-[180px]">{name}</NameFrame>
                {a.unlocked ? useButton(frameOf(a)) : <span className="text-xs text-muted-foreground">Earn the badge to use this frame</span>}
              </div>
            </li>
          ))}
          {!sources.length && <li className="py-3 text-sm text-muted-foreground">This card comes from a hidden badge. Keep playing to find it.</li>}
        </ul>
      </div>
    </div>
  );
}
