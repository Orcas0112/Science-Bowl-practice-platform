import { Link } from "wouter";
import { getGetPlayerStatsQueryKey, useGetPlayerStats, useListSkills } from "@workspace/api-client-react";
import { ErrorRow, Panel } from "@/components/kit";
import { PageHeader } from "@/components/shell";
import { SkillPractice } from "@/components/skill-practice";
import { StudyCard } from "@/components/study-card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { ENOUGH } from "@/lib/skills";

/** Every study card on scientific skills, to read without missing a question first. */
export default function SkillsPage() {
  const { playerId } = usePlayer();
  const q = useListSkills();
  const stats = useGetPlayerStats(playerId, { query: { queryKey: getGetPlayerStatsQueryKey(playerId), refetchOnMount: "always" } });
  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <PageHeader title="Scientific skills" />
      <p className="mb-6 max-w-[70ch]">Skills that questions in every subject need. Open a card to see what to remember and where to read about it, then practice.</p>
      {q.isLoading ? <Skeleton className="h-64" /> : !q.data ? <Panel><ErrorRow onRetry={() => void q.refetch()} what="the skills" error={q.error} /></Panel> : (
        <div className="grid gap-8">
          {q.data.map((s) => {
            const mine = stats.data?.skills.find((x) => x.skill === s.id);
            return (
              <section key={s.id} className="grid gap-3" aria-labelledby={`skill-${s.id}`} data-testid={`skill-${s.id}`}>
                <div>
                  <h2 id={`skill-${s.id}`} className="font-display text-xl font-semibold">{s.name}</h2>
                  <p className="text-sm text-muted-foreground max-w-[70ch]">{s.about}</p>
                </div>
                <div className="grid gap-2">{s.cards.map((c) => <StudyCard key={c.id} study={c} shelf />)}</div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  {mine && mine.total >= 4 && <SkillPractice skill={s.id} name={s.name} known={{ left: mine.practiceLeft, total: mine.practiceTotal }} />}
                  {mine && mine.total < ENOUGH && <span className="text-muted-foreground">{mine.total === 0 ? "No question here has this as its main skill yet." : `Only ${mine.total} ${mine.total === 1 ? "question has" : "questions have"} this as the main skill.`}</span>}
                  {s.found > 0 && <Link href={`/bank?skill=${s.id}`} className="underline underline-offset-4 py-1" data-testid={`link-bank-skill-${s.id}`}>See {mine?.total === 0 ? `${s.found} related ${s.found === 1 ? "question" : "questions"}` : s.found === 1 ? "the question" : `all ${s.found} questions`}</Link>}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
