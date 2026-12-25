import { Flame, Share2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Link } from "wouter";
import { getGetDailyQueryKey, useGetDaily, type DailyInfo } from "@workspace/api-client-react";
import { Btn, ErrorRow } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

/** The text people send to friends. It never contains a question or an answer. */
export function shareText(d: DailyInfo, link: string) {
  const squares = (d.results ?? []).map((ok) => (ok ? "🟩" : "🟥")).join("");
  return [
    `Science Bowl Daily · ${format(parseISO(d.date), "MMM d")}`,
    `${(d.score ?? 0).toLocaleString("en-US")} / 1,000${d.streak > 1 ? ` · 🔥 ${d.streak} days in a row` : ""}`,
    squares,
    link,
  ].join("\n");
}
const praise = (score: number) =>
  score === 1000 ? "Perfect!" : score >= 800 ? "Amazing!" : score >= 500 ? "Great job!" : score >= 200 ? "Nice work!" : "Good try! There is a new one tomorrow.";

/** Today's finished daily challenge: score, squares, streak, friends and sharing. */
export function DailyResult({ matchId }: { matchId?: string }) {
  const { playerId, player } = usePlayer();
  const { toast } = useToast();
  const daily = useGetDaily(playerId, { query: { queryKey: getGetDailyQueryKey(playerId), refetchOnMount: "always" } });
  const d = daily.data;
  // Right after a match the last answer kept in memory is from before it.
  if (daily.isError) return <ErrorRow onRetry={() => daily.refetch()} what="your daily score" />;
  if (!d || (matchId && daily.isFetching && !daily.isFetchedAfterMount)) return <Skeleton className="h-48" />;
  // A challenge begun before midnight belongs to the day it was begun.
  const other = matchId ? d.history.find((h) => h.id === matchId && h.date.slice(0, 10) !== d.date) : undefined;
  if (other)
    return (
      <section className="border bg-card p-6" data-testid="panel-daily-result">
        <div className="label-caps">Daily Challenge · {format(parseISO(other.date), "MMMM d")}</div>
        <div className="mt-2"><span className="font-display text-6xl font-bold tabular-nums" data-testid="text-daily-score">{other.scoreA.toLocaleString("en-US")}</span><span className="font-display text-2xl text-muted-foreground"> / 1,000</span></div>
        <Link href="/daily" className="inline-block mt-3 text-sm underline underline-offset-4">Today has a new challenge</Link>
      </section>
    );
  if (!d.completed) return null;
  const score = d.score ?? 0;
  const share = async () => {
    const text = shareText(d, `${window.location.origin}${import.meta.env.BASE_URL}daily`);
    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if ((e as DOMException).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Copied. Paste it to your friends!" });
    } catch {
      toast({ title: "Could not copy", description: text });
    }
  };
  const board = [...d.friends.map((f) => ({ ...f, you: false })), { nickname: player.nickname, score, you: true }].sort((a, b) => b.score - a.score || Number(b.you) - Number(a.you));
  return (
    <section className="border bg-card grid md:grid-cols-[1fr_300px]" data-testid="panel-daily-result">
      <div className="p-6 grid gap-4 justify-items-start content-start">
        <div>
          <div className="label-caps">Daily Challenge · {format(parseISO(d.date), "MMMM d")}</div>
          <div className="font-display text-2xl font-semibold mt-1">{praise(score)}</div>
        </div>
        <div>
          <span className="font-display text-6xl font-bold tabular-nums" data-testid="text-daily-score">{score.toLocaleString("en-US")}</span>
          <span className="font-display text-2xl text-muted-foreground"> / 1,000</span>
        </div>
        <ol className="flex flex-wrap gap-1 sm:gap-1.5" aria-label={`${d.correct} of ${d.questionCount} correct`}>
          {(d.results ?? []).map((ok, i) => (
            <li key={i} title={`Question ${i + 1}: ${ok ? "right" : "missed"}`} className={cn("w-6 h-6 sm:w-7 sm:h-7 grid place-items-center text-sm font-bold rounded-sm text-white", ok ? "bg-[#2e7d32]" : "bg-[#b3423a]")}>
              <span aria-hidden>{ok ? "✓" : "✕"}</span>
              <span className="sr-only">{ok ? "right" : "missed"}</span>
            </li>
          ))}
        </ol>
        <div className="flex items-center gap-1.5 text-sm" data-testid="text-daily-streak">
          <Flame className="w-4 h-4 text-[#d9822b]" /> {d.streak} {d.streak === 1 ? "day" : "days"} in a row
          {d.bestStreak > d.streak && <span className="text-muted-foreground"> · best {d.bestStreak}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => void share()} className="h-10 px-5" data-testid="button-share-daily"><Share2 className="w-4 h-4" /> Share my score</Btn>
          {matchId && <Link href="/daily" className="inline-flex items-center h-10 px-4 border border-input rounded-sm text-[13.5px] hover:bg-muted">Daily page</Link>}
        </div>
      </div>
      <div className="p-6 border-t md:border-t-0 md:border-l">
        <h2 className="label-caps mb-3">You and your friends today</h2>
        <ol>
          {board.map((f, i) => (
            <li key={i} className={cn("flex items-center gap-3 py-1.5 border-b last:border-b-0 text-sm", f.you && "font-semibold")}>
              <span className="font-mono text-xs w-5 text-muted-foreground">{i + 1}</span>
              <span className="flex-1 truncate">{f.nickname}{f.you && " (you)"}</span>
              <span className="font-mono tabular-nums">{f.score.toLocaleString("en-US")}</span>
            </li>
          ))}
        </ol>
        {!d.friends.length && <p className="text-xs text-muted-foreground mt-2">People you have played with in a room show up here once they finish today's challenge.</p>}
      </div>
    </section>
  );
}
