import { format, parseISO } from "date-fns";
import { Flame } from "lucide-react";
import { useGetDaily, getGetDailyQueryKey } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { DailyResult } from "@/components/daily-result";
import { Btn, Empty, ErrorRow, Panel } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { useLaunch } from "@/lib/use-launch";

const safeDate = (d: string, f: string) => {
  try {
    return format(parseISO(d), f);
  } catch {
    return d;
  }
};

export default function DailyPage() {
  const { playerId, player } = usePlayer();
  const daily = useGetDaily(playerId, { query: { queryKey: getGetDailyQueryKey(playerId) } });
  const { launch, pending } = useLaunch();
  const d = daily.data;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <PageHeader title="Daily Challenge" meta="One shared set per day. Same questions for every player." />
      {daily.isLoading ? (
        <Skeleton className="h-40" />
      ) : daily.isError || !d ? (
        <Panel>
          <ErrorRow onRetry={() => daily.refetch()} what="today's challenge" />
        </Panel>
      ) : (
        <>
          {d.completed ? <div className="mb-6"><DailyResult /></div> : (
          <section className="border bg-card grid md:grid-cols-[1fr_auto] mb-6">
            <div className="p-6">
              <div className="label-caps">{safeDate(d.date, "EEEE")}</div>
              <div className="font-display text-4xl font-semibold" data-testid="text-daily-date">
                {safeDate(d.date, "d MMMM yyyy")}
              </div>
              <div className="font-mono text-sm text-muted-foreground mt-2">{d.questionCount} questions · up to 1,000 points · later ones are worth more</div>
              {d.streak > 0 && <div className="flex items-center gap-1.5 text-sm mt-3" data-testid="text-daily-streak"><Flame className="w-4 h-4 text-[#d9822b]" /> {d.streak} {d.streak === 1 ? "day" : "days"} in a row. Play today to keep it going!</div>}
              {d.friends.length > 0 && <div className="text-sm text-muted-foreground mt-2">Already played today: {d.friends.map((f) => f.nickname).join(", ")}</div>}
            </div>
            <div className="p-6 border-t md:border-t-0 md:border-l flex flex-col justify-center min-w-[240px]">
                <Btn
                  data-testid="button-start-daily"
                  disabled={pending}
                  className="h-11"
                  onClick={() =>
                    launch({
                      mode: "daily",
                      presentation: "voice",
                      answerMethod: "typed",
                      answerSeconds: 8,
                      audioEnabled: true,
                      seats: [{ code: "A-C", type: "human", name: player.nickname }],
                    })
                  }
                >
                  {pending ? "Starting…" : d.history.some((h) => !h.finished && h.date.slice(0, 10) === d.date) ? "Continue today's challenge" : "Start today's challenge"}
                </Btn>
            </div>
          </section>
          )}
          <Panel title="History">
            {d.history.length === 0 ? (
              <Empty title="No daily challenges played yet." />
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="label-caps text-left border-b">
                    <th className="px-4 py-2 font-normal">Date</th>
                    <th className="px-4 py-2 font-normal text-right">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {d.history.map((h) => (
                    <tr key={h.id} className="border-b last:border-b-0" data-testid={`row-daily-${h.id}`}>
                      <td className="px-4 py-2 font-mono text-xs">{safeDate(h.date, "d MMM yyyy")}</td>
                                            <td className="px-4 py-2 font-mono text-right">{h.finished ? `${h.scoreA.toLocaleString("en-US")} / 1,000` : "Unfinished"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
