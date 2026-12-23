import { Link } from "wouter";
import { format, parseISO } from "date-fns";
import { useGetPlayerStats, getGetPlayerStatsQueryKey, type Accuracy } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { Btn, Empty, ErrorRow, Meter, Panel, pct } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { useLaunch } from "@/lib/use-launch";
import { MODE_LABEL } from "@/lib/match-config";

const d = (s: string, f = "d MMM") => {
  try {
    return format(parseISO(s), f);
  } catch {
    return s;
  }
};

function AccTable({ rows, empty }: { rows: Accuracy[]; empty: string }) {
  if (!rows.length) return <Empty title={empty} />;
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map((r) => (
          <tr key={r.name} className="border-b last:border-b-0">
            <td className="px-4 py-2 truncate max-w-[180px]">{r.name}</td>
            <td className="py-2 w-[30%]">
              <Meter value={r.attempts ? r.correct / r.attempts : 0} />
            </td>
            <td className="px-3 py-2 font-mono text-xs text-right whitespace-nowrap">{pct(r.correct, r.attempts)}</td>
            <td className="pr-4 py-2 font-mono text-[11px] text-muted-foreground text-right whitespace-nowrap">
              {r.correct}/{r.attempts}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="p-4 border-r last:border-r-0 border-b md:border-b-0">
      <div className="label-caps">{label}</div>
      <div className="font-display text-3xl font-semibold tabular-nums mt-1">{value}</div>
      {sub && <div className="font-mono text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

export default function PerformancePage() {
  const { playerId, player } = usePlayer();
  const stats = useGetPlayerStats(playerId, { query: { queryKey: getGetPlayerStatsQueryKey(playerId) } });
  const { launch, pending } = useLaunch();
  const s = stats.data;

  if (stats.isLoading)
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-4">
        <Skeleton className="h-10 w-60" />
        <Skeleton className="h-24" />
        <Skeleton className="h-72" />
      </div>
    );
  if (stats.isError || !s)
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <Panel>
          <ErrorRow onRetry={() => stats.refetch()} what="performance" />
        </Panel>
      </div>
    );

  if (!s.attempts)
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <PageHeader title="Performance" />
        <div className="border p-8 max-w-lg">
          <div className="font-medium mb-1">No answered questions yet.</div>
          <p className="text-sm text-muted-foreground mb-4">Accuracy, buzz timing and weak areas appear after your first session.</p>
          <Link href="/" className="inline-flex h-9 px-3.5 items-center bg-primary text-primary-foreground rounded-sm text-sm" data-testid="link-play">
            Play a session
          </Link>
        </div>
      </div>
    );

  const maxDay = Math.max(1, ...s.byDay.map((x) => x.attempts));

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <PageHeader title="Performance" meta={`${s.wins}–${s.losses} record · ${s.mastered} questions mastered · ${s.missedCount} to review`} />
      <div className="border bg-card grid grid-cols-2 md:grid-cols-5 mb-6">
        <Stat label="Overall" value={pct(s.correct, s.attempts)} sub={`${s.correct}/${s.attempts}`} />
        <Stat label="Toss-ups" value={pct(s.tossup.correct, s.tossup.attempts)} sub={`${s.tossup.correct}/${s.tossup.attempts}`} />
        <Stat label="Bonuses" value={pct(s.bonus.correct, s.bonus.attempts)} sub={`${s.bonus.correct}/${s.bonus.attempts}`} />
        <Stat label="Interrupts" value={pct(s.interrupts.correct, s.interrupts.attempts)} sub={`${s.interrupts.correct}/${s.interrupts.attempts} correct`} />
        <Stat label="Avg buzz" value={s.avgBuzzMs != null ? `${(s.avgBuzzMs / 1000).toFixed(2)}s` : "—"} sub="after reading ends" />
      </div>

      <div className="grid lg:grid-cols-[1fr_1fr] gap-6">
        <Panel title="Daily trend">
          {s.byDay.length === 0 ? (
            <Empty title="No daily data yet." />
          ) : (
            <div className="p-4">
              <div className="flex items-end gap-1 h-32">
                {s.byDay.map((x) => (
                  <div key={x.name} className="flex-1 flex flex-col justify-end h-full group relative" title={`${x.name}: ${x.correct}/${x.attempts}`}>
                    <div className="bg-muted relative" style={{ height: `${(x.attempts / maxDay) * 100}%` }}>
                      <div className="absolute bottom-0 inset-x-0 bg-chart-1" style={{ height: `${x.attempts ? (x.correct / x.attempts) * 100 : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-between font-mono text-[10.5px] text-muted-foreground mt-2">
                <span>{d(s.byDay[0].name)}</span>
                <span>Bar height: attempts · fill: correct</span>
                <span>{d(s.byDay[s.byDay.length - 1].name)}</span>
              </div>
            </div>
          )}
        </Panel>
        <Panel title="Weak subtopics">
          {s.weakSubtopics.length === 0 ? (
            <Empty title="No weak areas identified yet.">More attempts per subtopic are needed.</Empty>
          ) : (
            <ul>
              {s.weakSubtopics.map((w) => (
                <li key={w.name} className="flex items-center gap-3 px-4 py-2 border-b last:border-b-0 text-sm">
                  <span className="flex-1 truncate">{w.name}</span>
                  <span className="font-mono text-xs">{pct(w.correct, w.attempts)}</span>
                  <Btn
                    variant="line"
                    className="h-7 px-2 text-xs"
                    disabled={pending}
                    data-testid={`button-practice-${w.name}`}
                    onClick={() =>
                      launch({
                        mode: "custom",
                        subtopics: [w.name],
                        questionCount: 10,
                        presentation: "voice",
                        answerMethod: "typed",
                        answerSeconds: 8,
                        audioEnabled: true,
                        seats: [{ code: "A-C", type: "human", name: player.nickname }],
                      })
                    }
                  >
                    Practice
                  </Btn>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="By subject">
          <AccTable rows={s.bySubject} empty="No subject data." />
        </Panel>
        <Panel title="By subtopic">
          <div className="max-h-[360px] overflow-y-auto">
            <AccTable rows={s.bySubtopic} empty="No subtopic data." />
          </div>
        </Panel>
        <Panel title="Recent matches">
          {s.recentMatches.length === 0 ? (
            <Empty title="No matches yet." />
          ) : (
            <table className="w-full text-sm">
              <tbody>
                {s.recentMatches.map((m) => (
                  <tr key={m.id} className="border-b last:border-b-0">
                    <td className="px-4 py-2 font-mono text-xs">{d(m.date)}</td>
                    <td className="py-2">{MODE_LABEL[m.mode] ?? m.mode}</td>
                    <td className="py-2 font-mono text-xs">
                      {m.scoreA}–{m.scoreB}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {m.finished ? (
                        <span className="text-xs">{m.result}</span>
                      ) : (
                        <Link href={`/arena/${m.id}`} className="text-xs underline" data-testid={`link-resume-${m.id}`}>
                          Resume
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="Moments">
          {s.moments.length === 0 ? (
            <Empty title="No standout moments recorded yet." />
          ) : (
            <ul>
              {s.moments.map((m, i) => (
                <li key={i} className="px-4 py-2 border-b last:border-b-0">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="font-medium">{m.title}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">{d(m.date)}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">{m.detail}</div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
