import { useId, useRef, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { format, parseISO } from "date-fns";
import { ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { keepPreviousData } from "@tanstack/react-query";
import {
  getGetPlayerStatsQueryKey,
  getListAttemptsQueryKey,
  useGetBankSummary,
  useGetPlayerStats,
  useListAttempts,
  useListSkills,
  type ListAttemptsParams,
  type ListAttemptsResult,
  type SkillProgress,
  type SubjectProgress,
  type TopicProgress,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { Btn, Empty, ErrorRow, Meter, NativeSelect, Panel, pct } from "@/components/kit";
import { AttemptList, isMiss, MatchReview, MoreQuestions, TAGS } from "@/components/question-review";
import { Skeleton } from "@/components/ui/skeleton";
import { SkillPractice } from "@/components/skill-practice";
import { ENOUGH, nextSkill } from "@/lib/skills";
import { usePlayer } from "@/lib/player";
import { usePractice } from "@/lib/practice";
import { historyTitle, outOf } from "@/lib/result";
import { studyNextLine, weakest } from "@/lib/study-next";
import { liveTopics } from "@/lib/topics";
import { MODE_LABEL } from "@/lib/match-config";
import { cn } from "@/lib/utils";

const d = (s: string, f = "d MMM") => {
  try {
    return format(parseISO(s), f);
  } catch {
    return s;
  }
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Filter = Omit<ListAttemptsParams, "playerId">;
type Open = (f: Filter) => void;

const STATUS = { weak: "Weak", fine: "Fine", unknown: "Not enough data" } as const;

/** First chances in one subject or topic. Each number opens exactly the questions it counts. */
function Chances({ name, p, where, onOpen, unknown, children }: { name: string; p: Omit<SubjectProgress, "subject">; where: Filter; onOpen: Open; unknown?: string; children?: ReactNode }) {
  const count = (n: number, label: string, result: ListAttemptsResult) =>
    n > 0 ? (
      <button type="button" className="underline underline-offset-4 py-1 hover:text-foreground" data-testid={`count-${result}-${name}`} onClick={() => onOpen({ ...where, result })}>{n} {label}</button>
    ) : (
      <span className="py-1">0 {label}</span>
    );
  return (
    <li className="border-b last:border-b-0 px-4 py-2.5 text-sm" data-testid={`chances-${name}`}>
      <div className="flex items-baseline gap-3">
        <span className="flex-1 min-w-0 font-medium">{name}</span>
        <span className={cn("text-xs shrink-0", p.status === "weak" ? "text-destructive font-medium" : "text-muted-foreground")}>{(p.status === "unknown" && unknown) || STATUS[p.status]}</span>
      </div>
      <div className="flex items-center gap-3 mt-1">
        <span className="flex-1"><Meter value={p.tried ? p.right / p.tried : 0} /></span>
        <button type="button" className="font-mono text-xs underline underline-offset-4 py-1" data-testid={`count-first-${name}`} aria-label={`${p.right} of ${p.tried} correct on the first chance`} onClick={() => onOpen({ ...where, result: "first" })}>{p.right}/{p.tried}</button>
      </div>
      <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
        {count(p.right, "correct", "firstright")}
        {count(p.wrong, "incorrect", "firstmissed")}
        {count(p.noBuzz, "no buzz", "firstnobuzz")}
        {children}
      </div>
    </li>
  );
}

function ByTopic({ topics, onOpen }: { topics: TopicProgress[]; onOpen: Open }) {
  const groups = new Map<string, TopicProgress[]>();
  for (const t of topics) if (t.tried) groups.set(t.subject, [...(groups.get(t.subject) ?? []), t]);
  if (!groups.size) return <Empty title="No topic data." />;
  return (
    <>
      {[...groups].map(([subject, list]) => (
        <section key={subject} aria-label={subject}>
          <h3 className="px-4 py-2 text-sm font-semibold bg-muted border-b">{subject}</h3>
          <ul className="border-b">{list.map((t) => <Chances key={t.topic} name={t.topic} p={t} where={{ subject, topic: t.topic }} onOpen={onOpen} />)}</ul>
        </section>
      ))}
    </>
  );
}

/** The same first chances, by the skill each question needs. A table of its own, so nothing is added to the subjects. */
function Skills({ skills, onOpen }: { skills: SkillProgress[]; onOpen: Open }) {
  const list = skills.filter((s) => s.total), next = nextSkill(list);
  return (
    <Panel title="Scientific skills" action={<Link href="/skills" className="text-sm underline underline-offset-4" data-testid="link-skill-cards">Study cards</Link>}>
      <div data-testid="panel-skills">
        <p className="px-4 pt-3 text-sm text-muted-foreground max-w-[75ch]">Some questions, whatever their subject, need a general science skill. Here they are counted again by skill, each one once. This table is not added to your subject numbers.</p>
        <div className="px-4 py-3 border-b flex flex-wrap items-center gap-3 text-sm" data-testid="skill-next">
          <p className="flex-1 min-w-[220px]">
            {next ? <><span className="font-medium">Practice next: {next.skill.name}.</span> {next.why === "weak" ? `${next.skill.right} of ${next.skill.tried} correct on the first chance.` : `${plural(next.skill.toReview, "question")} to review.`}</> : list.some((s) => s.tried) ? "No weak skill so far." : "No question on these skills yet. Choose General Science & Scientific Skills on the Play page to start."}
          </p>
          {next && <SkillPractice skill={next.skill.skill} name={next.skill.name} known={{ left: next.skill.practiceLeft, total: next.skill.practiceTotal }} />}
        </div>
        <ul className="grid lg:grid-cols-2">
          {list.map((s) => {
            const where = { skill: s.skill };
            // With so few questions a percentage would mean nothing.
            if (s.total < ENOUGH)
              return (
                <li key={s.skill} className="border-b px-4 py-2.5 text-sm" data-testid={`skill-row-${s.skill}`}>
                  <span className="font-medium block">{s.name}</span>
                  {s.tried ? <button type="button" className="text-xs underline underline-offset-4 py-1" onClick={() => onOpen({ ...where, result: "first" })}>{s.tried} of {s.total} tried</button> : <span className="text-xs text-muted-foreground">0 of {s.total} tried</span>}
                </li>
              );
            return (
              <Chances key={s.skill} name={s.name} p={s} where={where} onOpen={onOpen} unknown="Not enough yet">
                {s.toReview > 0 && <button type="button" className="underline underline-offset-4 py-1 hover:text-foreground" onClick={() => onOpen({ ...where, result: "toreview" })} data-testid={`skill-review-${s.skill}`}>{s.toReview} to review</button>}
                <span className="py-1" data-testid={`skill-left-${s.skill}`}>{s.left} of {s.total} not practiced yet</span>
              </Chances>
            );
          })}
        </ul>
      </div>
    </Panel>
  );
}

function Stat({ label, value, sub, onOpen }: { label: string; value: string; sub: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="p-4 border-r border-b text-left flex flex-col justify-start hover:bg-muted" data-testid={`stat-${label.toLowerCase().replace(/\W+/g, "-")}`}>
      <span className="block text-sm text-muted-foreground">{label}</span>
      <span className="block font-display text-3xl font-semibold tabular-nums mt-1">{value}</span>
      <span className="block text-xs text-muted-foreground">{sub}</span>
    </button>
  );
}

/* ---------------------------- What to study next --------------------------- */

function Advice({ t, onOpen }: { t: TopicProgress; onOpen: Open }) {
  const misses = t.tried - t.right, answered = t.right + t.wrong;
  return (
    <li className="p-4 border-b last:border-b-0 grid gap-3" data-testid={`advice-${t.topic}`}>
      <div>
        <div className="text-sm text-muted-foreground">{t.subject}</div>
        <h3 className="font-display text-xl font-semibold">{t.topic}</h3>
        <p className="text-sm mt-1 max-w-[70ch]">
          You had a first chance at {t.tried} different questions and got {t.right} right.
          {answered > 0 && ` You answered ${answered} of them, ${t.wrong} incorrectly.`}
          {t.early > 0 && ` On ${t.early} of those ${t.early === 1 ? "you" : "answers you"} buzzed before the question was finished.`}
          {t.noBuzz > 0 && ` ${t.noBuzz} ended with no buzz.`}
          {" "}Read {misses === 1 ? "the explanation" : `the ${misses} explanations`} first, then practice this topic again.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn data-testid="button-read-misses" onClick={() => onOpen({ topic: t.topic, result: "firstnotright" })}>{t.noBuzz === 0 ? `Read the ${misses} incorrect` : t.wrong === 0 ? `Read the ${misses} with no buzz` : `Read the ${misses} incorrect or no buzz`}</Btn>
        <MoreQuestions topics={[t.topic]} name={t.topic} label="Practice this topic" testid="button-new-on-topic" />
      </div>
    </li>
  );
}

/** Closed until the player asks for it. The row already says which topics it is about. */
function StudyNext({ topics, onOpen }: { topics: TopicProgress[]; onOpen: Open }) {
  const weak = weakest(topics), { line, verdict } = studyNextLine(topics);
  const judged = topics.filter((t) => t.status !== "unknown").length;
  const waiting = topics.filter((t) => t.toReview > 0 && !weak.includes(t)).sort((a, b) => b.toReview - a.toReview).slice(0, weak.length ? 2 : 4);
  const closest = topics.find((t) => t.status === "unknown");
  const [shown, setShown] = useState(false);
  const body = useId();
  return (
    <section className="border bg-card" data-testid="panel-study-next">
      <h2>
        <button type="button" aria-expanded={shown} aria-controls={body} onClick={() => setShown(!shown)} className="w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-muted" data-testid="button-study-next">
          <span className="flex-1 min-w-0">
            <span className="block label-caps !text-foreground">What to study next</span>
            <span className="block font-sans text-sm font-normal text-muted-foreground" data-testid="text-study-next">
              {line}
            </span>
          </span>
          <ChevronDown className={cn("w-4 h-4 shrink-0 text-muted-foreground transition-transform", shown && "rotate-180")} aria-hidden />
        </button>
      </h2>
      <div id={body} hidden={!shown} className="border-t">
        {shown && (weak.length > 0 ? (
          <ul>{weak.map((t) => <Advice key={t.topic} t={t} onOpen={onOpen} />)}</ul>
        ) : judged > 0 ? (
          <Empty title={verdict ? undefined : "No weak topics so far."}>You got at least 60% right on the first chance in {judged === 1 ? "the one topic" : `all ${judged} topics`} with enough questions to judge.</Empty>
        ) : (
          <Empty title={verdict ? undefined : "Not enough data yet."}>
            A topic needs a first chance at 5 different questions before it is worth giving advice.
            {closest && closest.tried > 0 && ` The closest is ${closest.topic}, with ${closest.tried} of 5.`}
          </Empty>
        ))}
        {shown && waiting.length > 0 && (
          <div className="border-t px-4 py-3 text-sm">
            <div className="text-muted-foreground mb-1.5">{weak.length ? "Also worth a look" : "Worth a look in the meantime"}</div>
            <ul className="grid gap-1">
              {waiting.map((t) => (
                <li key={t.topic}>
                  <button type="button" className="underline underline-offset-4 text-left hover:text-muted-foreground" onClick={() => onOpen({ topic: t.topic, result: "toreview" })}>
                    {t.topic}: {plural(t.toReview, "question")} to review
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------ Question history --------------------------- */

const RESULTS: { value: ListAttemptsResult; label: string }[] = [
  { value: "answered", label: "I answered" },
  { value: "correct", label: "Correct" },
  { value: "missed", label: "Incorrect" },
  { value: "nobuzz", label: "No buzz" },
  { value: "toreview", label: "Still to review" },
  { value: "first", label: "First chances" },
  { value: "firstanswered", label: "First chance: answered" },
  { value: "firstright", label: "First chance: correct" },
  { value: "firstmissed", label: "First chance: incorrect" },
  { value: "firstnobuzz", label: "First chance: no buzz" },
  { value: "firstnotright", label: "First chance: incorrect or no buzz" },
  { value: "recovered", label: "Right after review" },
  { value: "interrupts", label: "Buzzed before the end" },
  { value: "timed", label: "Buzzed after the end" },
];

function History({ filter, setFilter }: { filter: Filter; setFilter: (f: Filter) => void }) {
  const { playerId } = usePlayer();
  const summary = useGetBankSummary();
  const skills = useListSkills();
  const params = { playerId, ...filter };
  const q = useListAttempts(params, { query: { queryKey: getListAttemptsQueryKey(params), placeholderData: keepPreviousData, refetchOnMount: "always" } });
  const { review, pending } = usePractice();
  const set = (patch: Filter) => setFilter(Object.fromEntries(Object.entries({ ...filter, page: undefined, ...patch }).filter(([, v]) => v !== undefined && v !== "")));
  const subjects = summary.data?.subjects ?? [];
  const topicsIn = (f: Filter) => liveTopics(subjects.filter((s) => !f.subject || s.name === f.subject).flatMap((s) => s.topics), f.set ? [f.set] : [], "both").map((t) => t.name);
  const topics = topicsIn(filter);
  if (filter.topic && !topics.includes(filter.topic)) topics.unshift(filter.topic);
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1, page = filter.page ?? 1;
  const some = Object.keys(filter).some((k) => k !== "page");
  const again = (q.data?.items ?? []).filter((a) => isMiss(a) && a.scorable);
  return (
    <section className="border bg-card" data-testid="panel-history">
      <div className="px-4 py-3 border-b grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-lg font-semibold flex-1">
            Question history {q.data && <span className="text-sm font-normal text-muted-foreground" data-testid="text-history-total">{historyTitle(q.data)}</span>}
          </h2>
          {some && (
            <Btn variant="ghost" className="h-8 px-2" data-testid="button-clear-filters" onClick={() => setFilter({})}>
              <X className="w-3.5 h-3.5" /> Show everything
            </Btn>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <NativeSelect aria-label="Subject" data-testid="history-subject" value={filter.subject ?? ""} onChange={(e) => set({ subject: e.target.value, topic: undefined })}>
            <option value="">All subjects</option>
            {subjects.map((s) => <option key={s.name}>{s.name}</option>)}
          </NativeSelect>
          <NativeSelect aria-label="Topic" data-testid="history-topic" className="max-w-[210px]" value={filter.topic ?? ""} onChange={(e) => set({ topic: e.target.value })}>
            <option value="">All topics</option>
            {topics.map((t) => <option key={t}>{t}</option>)}
          </NativeSelect>
          <NativeSelect aria-label="Scientific skill" data-testid="history-skill" className="max-w-[210px]" value={filter.skill ?? ""} onChange={(e) => set({ skill: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">Any scientific skill</option>
            {(skills.data ?? []).filter((s) => Object.keys(s.tossups).length + Object.keys(s.bonuses).length).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </NativeSelect>
          <NativeSelect aria-label="Set" data-testid="history-set" value={filter.set ?? ""} onChange={(e) => {
            const next = e.target.value ? Number(e.target.value) : undefined;
            set({ set: next, ...(filter.topic && !topicsIn({ ...filter, set: next }).includes(filter.topic) && { topic: undefined }) });
          }}>
            <option value="">All sets</option>
            {(summary.data?.sets ?? []).map((s) => <option key={s} value={s}>Set {s}</option>)}
          </NativeSelect>
          <NativeSelect aria-label="Toss-up or bonus" data-testid="history-kind" value={filter.kind ?? ""} onChange={(e) => set({ kind: (e.target.value || undefined) as Filter["kind"] })}>
            <option value="">Toss-ups and bonuses</option>
            <option value="tossup">Toss-ups</option>
            <option value="bonus">Bonuses</option>
          </NativeSelect>
          <NativeSelect aria-label="Result" data-testid="history-result" value={filter.result ?? ""} onChange={(e) => set({ result: (e.target.value || undefined) as ListAttemptsResult | undefined })}>
            <option value="">Any result</option>
            {RESULTS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </NativeSelect>
          <NativeSelect aria-label="Miss reason" data-testid="history-tag" value={filter.tag ?? ""} onChange={(e) => set({ tag: (e.target.value || undefined) as Filter["tag"] })}>
            <option value="">Any miss reason</option>
            {TAGS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            <option value="none">Missed, no reason saved</option>
          </NativeSelect>
          {filter.day && <Btn variant="line" className="h-8 px-2.5" onClick={() => set({ day: undefined })}>{d(filter.day)} <X className="w-3 h-3" aria-label="Remove day" /></Btn>}
          {filter.matchId && <Btn variant="line" className="h-8 px-2.5" onClick={() => set({ matchId: undefined })}>One session <X className="w-3 h-3" aria-label="Remove session" /></Btn>}
        </div>
      </div>
      {q.isLoading ? (
        <div className="p-3 space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : q.isError || !q.data ? (
        <ErrorRow onRetry={() => q.refetch()} what="question history" />
      ) : !q.data.items.length ? (
        <Empty title="No questions match.">Remove a filter to see more.</Empty>
      ) : (
        <div className={cn(q.isPlaceholderData && "opacity-60")}>
          <AttemptList items={q.data.items} />
        </div>
      )}
      {(pages > 1 || again.length > 1) && (
        <div className="border-t px-4 py-3 flex flex-wrap items-center gap-3">
          {again.length > 1 && (
            <Btn variant="line" disabled={pending} data-testid="button-review-shown" onClick={() => review(again.map((a) => a.questionId))}>
              Review the misses shown
            </Btn>
          )}
          {pages > 1 && (
            <div className="ml-auto flex items-center gap-1 text-sm">
              <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => set({ page: page - 1 })} className="w-9 h-9 grid place-items-center disabled:opacity-30"><ChevronLeft className="w-4 h-4" /></button>
              {page} of {pages}
              <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => set({ page: page + 1 })} className="w-9 h-9 grid place-items-center disabled:opacity-30"><ChevronRight className="w-4 h-4" /></button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ----------------------------------- Page ---------------------------------- */

const Frame = ({ children }: { children: ReactNode }) => <div className="max-w-7xl mx-auto px-4 py-8">{children}</div>;

export default function ProgressPage() {
  const { playerId } = usePlayer();
  const stats = useGetPlayerStats(playerId, { query: { queryKey: getGetPlayerStatsQueryKey(playerId), refetchOnMount: "always" } });
  const [filter, setFilter] = useState<Filter>({});
  const historyRef = useRef<HTMLDivElement>(null);
  /** Every number on this page opens the questions behind it. */
  const open: Open = (f) => {
    setFilter(f);
    requestAnimationFrame(() => historyRef.current?.scrollIntoView({ block: "start" }));
  };
  const s = stats.data;
  const last = s?.recentMatches[0], left = s?.unfinished && !s.unfinished.online ? s.unfinished : null;

  // An empty answer from before the last session is no proof that there is nothing, so wait for the new one.
  if (stats.isLoading || (stats.isFetching && !last))
    return (
      <Frame>
        <div className="space-y-4" role="status" data-testid="progress-loading">
          <p className="text-sm text-muted-foreground">Loading your results…</p>
          <Skeleton className="h-10 w-60" />
          <Skeleton className="h-24" />
          <Skeleton className="h-72" />
        </div>
      </Frame>
    );
  if (stats.isError || !s) return <Frame><Panel><ErrorRow onRetry={() => stats.refetch()} what="your progress" /></Panel></Frame>;

  const resume = left && (
    <div className="border bg-card p-4 mb-6 flex flex-wrap items-center gap-x-4 gap-y-3" data-testid="panel-resume">
      <p className="flex-1 min-w-[220px] text-sm">Your newest session ({MODE_LABEL[left.mode] ?? left.mode}, {d(left.date)}) stopped before its first question was over.</p>
      <Link href={`/arena/${left.id}`} className="inline-flex h-9 px-3.5 items-center bg-primary text-primary-foreground rounded-sm text-sm" data-testid="link-resume-newest">Resume</Link>
    </div>
  );
  if (!last && resume) return <Frame><PageHeader title="My Progress" />{resume}<p className="text-sm text-muted-foreground">Your results will show here after the first question.</p></Frame>;
  if (!last)
    return (
      <Frame>
        <PageHeader title="My Progress" />
        <div className="border p-8 max-w-lg">
          <div className="font-medium mb-1">Nothing here yet.</div>
          <p className="text-sm text-muted-foreground mb-4">After your first practice you will see every question you played, what to study next, and your accuracy.</p>
          <Link href="/" className="inline-flex h-9 px-3.5 items-center bg-primary text-primary-foreground rounded-sm text-sm" data-testid="link-play">
            Start a practice
          </Link>
        </div>
      </Frame>
    );

  const maxDay = Math.max(1, ...s.byDay.map((x) => x.attempts));

  return (
    <Frame>
      <PageHeader title="My Progress" meta={s.wins + s.losses ? `${plural(s.wins, "win")}, ${plural(s.losses, "loss", "losses")} against other teams` : undefined} />
      <p role="status" className="text-sm text-muted-foreground h-5 -mt-4 mb-2" data-testid="progress-updating">{stats.isFetching ? "Updating your results…" : ""}</p>
      {resume}
      <div className="grid grid-cols-1 gap-6">
        <StudyNext topics={s.topics} onOpen={open} />
        <div className="max-h-[560px] overflow-y-auto">
          <MatchReview matchId={last.id} title={resume ? "Last session with results" : "Last session"} note={`${MODE_LABEL[last.mode] ?? last.mode}, ${d(last.date)}${last.finished ? "" : ". Not finished yet."}`} />
        </div>

        <div ref={historyRef} className="scroll-mt-16"><History filter={filter} setFilter={setFilter} /></div>

        <div>
          <h2 className="font-display text-lg font-semibold mb-3">Your numbers</h2>
          <div className="border-l border-t bg-card grid grid-cols-2 md:grid-cols-5">
            <Stat label="First chances" value={`${s.firstChances.right}/${s.firstChances.tried}`} sub={`${pct(s.firstChances.right, s.firstChances.tried)} correct, no buzz counted`} onOpen={() => open({ result: "first" })} />
            <Stat label="When answering" value={`${s.firstChances.right}/${s.firstChances.right + s.firstChances.wrong}`} sub={`${pct(s.firstChances.right, s.firstChances.right + s.firstChances.wrong)} correct on first chances you answered`} onOpen={() => open({ result: "firstanswered" })} />
            <Stat label="No buzz" value={`${s.firstChances.noBuzz}`} sub="first chances where you did not buzz" onOpen={() => open({ result: "firstnobuzz" })} />
            <Stat label="Right after review" value={`${s.recovered}`} sub="incorrect or no buzz the first time, correct later" onOpen={() => open({ result: "recovered" })} />
            <Stat label="Still to review" value={`${s.missedCount}`} sub="incorrect or no buzz last time" onOpen={() => open({ result: "toreview" })} />
            <Stat label="All no buzzes" value={`${s.noBuzz}`} sub="repeats included" onOpen={() => open({ result: "nobuzz" })} />
            <Stat label="Toss-ups" value={pct(s.tossup.correct, s.tossup.attempts)} sub={`${s.tossup.correct} of ${s.tossup.attempts}, repeats included`} onOpen={() => open({ kind: "tossup", result: "answered" })} />
            <Stat label="Bonuses" value={pct(s.bonus.correct, s.bonus.attempts)} sub={`${s.bonus.correct} of ${s.bonus.attempts}, repeats included`} onOpen={() => open({ kind: "bonus", result: "answered" })} />
            <Stat label="Early buzzes" value={pct(s.interrupts.correct, s.interrupts.attempts)} sub={`${s.interrupts.correct} of ${s.interrupts.attempts} correct, repeats included`} onOpen={() => open({ result: "interrupts" })} />
            <Stat label="Average buzz" value={s.avgBuzzMs != null ? `${(s.avgBuzzMs / 1000).toFixed(2)}s` : "—"} sub="after the reading ends, repeats included" onOpen={() => open({ result: "timed" })} />
          </div>
        </div>

        <Skills skills={s.skills} onOpen={open} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <Panel title="Daily trend">
            {s.byDay.length === 0 ? (
              <Empty title="No daily data yet." />
            ) : (
              <div className="p-4">
                <div className="flex items-end gap-1 h-32">
                  {s.byDay.map((x) => (
                    <button
                      key={x.name}
                      type="button"
                      className="flex-1 max-w-16 flex flex-col justify-end h-full hover:opacity-75"
                      aria-label={`${d(x.name)}: ${x.correct} of ${x.attempts} correct`}
                      title={`${d(x.name)}: ${x.correct} of ${x.attempts} correct`}
                      onClick={() => open({ day: x.name, result: "answered" })}
                    >
                      <span className="block w-full bg-muted relative" style={{ height: `${(x.attempts / maxDay) * 100}%` }}>
                        <span className="absolute bottom-0 inset-x-0 bg-chart-1" style={{ height: `${x.attempts ? (x.correct / x.attempts) * 100 : 0}%` }} />
                      </span>
                    </button>
                  ))}
                </div>
                <div className="flex justify-between gap-3 text-xs text-muted-foreground mt-2">
                  <span>{d(s.byDay[0].name)}</span>
                  <span className="text-center">Bar: questions answered, repeats included. Filled part: correct.</span>
                  <span>{d(s.byDay[s.byDay.length - 1].name)}</span>
                </div>
              </div>
            )}
          </Panel>
          <Panel title="By subject, first chances">
            {s.subjects.some((x) => x.tried) ? (
              <ul>{s.subjects.filter((x) => x.tried).map((x) => <Chances key={x.subject} name={x.subject} p={x} where={{ subject: x.subject }} onOpen={open} />)}</ul>
            ) : (
              <Empty title="No subject data." />
            )}
          </Panel>
          <Panel title="By topic, first chances">
            <div className="max-h-[520px] overflow-y-auto">
              <ByTopic topics={s.topics} onOpen={open} />
            </div>
          </Panel>
          <Panel title="Recent sessions">
            <ul>
              {s.recentMatches.map((m) => (
                <li key={m.id} className="border-b last:border-b-0 flex items-center gap-3 px-4 py-2 text-sm">
                  <span className="font-mono text-xs w-14">{d(m.date)}</span>
                  <span className="flex-1 min-w-0 truncate">{MODE_LABEL[m.mode] ?? m.mode}</span>
                  <span className="font-mono text-xs">{m.versus ? `${m.scoreA}–${m.scoreB}` : outOf(m.tally)}</span>
                  {m.finished ? (
                    <span className="text-xs w-16 text-right">{m.result}</span>
                  ) : m.online ? (
                    <span className="text-xs w-16 text-right">Not finished</span>
                  ) : (
                    <Link href={`/arena/${m.id}`} className="text-xs underline w-16 text-right" data-testid={`link-resume-${m.id}`}>Resume</Link>
                  )}
                  <button type="button" className="text-xs underline" onClick={() => open({ matchId: m.id })} data-testid={`button-open-${m.id}`}>Questions</button>
                </li>
              ))}
            </ul>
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
    </Frame>
  );
}
