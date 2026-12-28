import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Eye, EyeOff, Minus, Volume2, VolumeX, X } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getListAttemptsQueryKey, useListAttempts, useTagMiss, type Attempt, type MissTagInputTag, type SimilarPlan } from "@workspace/api-client-react";
import { Btn, Chip, ErrorRow } from "@/components/kit";
import { NoStudyCard, StudyCard } from "@/components/study-card";
import { Skeleton } from "@/components/ui/skeleton";
import { heardOffer } from "@/lib/left";
import { usePlayer } from "@/lib/player";
import { usePractice } from "@/lib/practice";
import { playLine, stopSpeech, unlockAudio, withVoice, type PlayHandle } from "@/lib/speech";
import { cn } from "@/lib/utils";

/** Only for questions that are over. Listening comes first, so players keep training their ears. */
export function QuestionReplay({ questionId, shown = false, listen: canListen = true, print: canShow = true }: { questionId: string; shown?: boolean; listen?: boolean; print?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [show, setShow] = useState(shown);
  const handle = useRef<PlayHandle | null>(null);
  useEffect(() => () => handle.current?.cancel(), []);

  const listen = async () => {
    if (playing) return stopSpeech();
    unlockAudio();
    setFailed(false);
    setPlaying(true);
    const h = playLine(withVoice(`/api/questions/${questionId}/audio`));
    handle.current = h;
    const r = await h.done;
    if (handle.current !== h) return;
    setPlaying(false);
    setFailed(r !== "ok");
  };
  /** After a mouse press the keyboard goes back to the page, so Enter still means Next. */
  const release = (e: React.MouseEvent<HTMLButtonElement>) => e.detail > 0 && e.currentTarget.blur();

  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {canListen && (
          <Btn variant="line" data-testid="button-listen-again" onClick={(e) => { release(e); void listen(); }}>
            {playing ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />} {playing ? "Stop" : "Listen again"}
          </Btn>
        )}
        {canShow && (
          <Btn variant="line" data-testid="button-show-question" aria-expanded={show} onClick={(e) => { release(e); setShow(!show); }}>
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />} {show ? "Hide question" : "Show question"}
          </Btn>
        )}
        {!canListen && <span className="text-sm text-muted-foreground">You can listen again when the match is over.</span>}
        {failed && <span role="alert" className="text-sm text-destructive">The recording did not play. Try again.</span>}
      </div>
      {canShow && show && (
        <div className="bg-plate border p-3">
          <img src={`/api/question-images/${questionId}.png`} alt="Printed question" className="w-full h-auto" data-testid="img-replay-question" />
        </div>
      )}
    </div>
  );
}

const RESULT = {
  correct: { label: "Correct", icon: Check, tone: "text-ok" },
  missed: { label: "Incorrect", icon: X, tone: "text-destructive" },
  nobuzz: { label: "No buzz", icon: Minus, tone: "text-foreground" },
  other: { label: "Someone else answered", icon: Minus, tone: "text-muted-foreground" },
};
export const TAGS: { value: NonNullable<MissTagInputTag>; label: string }[] = [
  { value: "unknown", label: "Didn't know it" },
  { value: "slip", label: "Calculation slip" },
  { value: "early", label: "Buzzed too early" },
  { value: "misheard", label: "Misheard" },
];
export const isMiss = (a: Attempt) => a.own && a.result !== "correct";
export const refOf = (a: Attempt) => `Set ${a.set} · Round ${a.round} · ${a.kind === "tossup" ? "Toss-up" : "Bonus"} ${a.number}`;

/** "2 on this subtopic + 3 more on Mechanics" */
export function planText(p: SimilarPlan) {
  return [p.onSubtopic && `${p.onSubtopic} on this subtopic`, p.onTopic && `${p.onTopic} ${p.onSubtopic ? "more " : ""}on ${p.topic}`].filter(Boolean).join(" + ");
}

/** More of these topics: new questions while there are any, and heard ones only when the player asks for them. */
export function MoreQuestions({ topics, name, label, testid, children }: { topics: string[]; name: string; label: string; testid: string; children?: ReactNode }) {
  const { playerId } = usePlayer();
  const { countOn, practiceOn, pending } = usePractice();
  const chosen = [...new Set(topics)].sort();
  const left = useQuery({ queryKey: ["questions-left", playerId, ...chosen], queryFn: () => countOn(chosen), refetchOnMount: "always" });
  if (left.isError)
    return <>{children}<span role="alert" className="text-sm self-center">Could not count the new questions. <button type="button" className="underline underline-offset-4" onClick={() => void left.refetch()}>Try again</button></span></>;
  const known = !left.isFetching && left.data, fresh = known ? known.fresh : 5, again = known ? heardOffer(fresh, known.heard) : 0;
  return (
    <>
      {fresh > 0 && (
        <Btn variant="line" disabled={pending || !known} data-testid={testid} onClick={() => practiceOn(chosen, false, Math.min(5, fresh))}>
          {fresh >= 5 ? label : fresh === 1 ? "Try the last new question" : `Try the last ${fresh} new questions`}
        </Btn>
      )}
      {again > 0 && (
        <Btn variant="line" disabled={pending} data-testid={`${testid}-heard`} onClick={() => practiceOn(chosen, true, again)}>
          {again === 1 ? "Practice 1 you have heard before" : `Practice ${again} you have heard before`}
        </Btn>
      )}
      {children}
      <span role="status" className="basis-full text-xs text-muted-foreground" data-testid={`${testid}-left`}>
        {!known ? "Counting new questions…" : fresh ? `${fresh} new ${fresh === 1 ? "toss-up" : "toss-ups"} left on ${name}.` : `No new toss-ups left on ${name}.`}
      </span>
    </>
  );
}

/** New questions like this one. The player sees what was found before starting. */
function Similar({ questionId, topic }: { questionId: string; topic: string }) {
  const { planLike, like, pending } = usePractice();
  const [plan, setPlan] = useState<SimilarPlan | "looking" | "failed" | null>(null);
  const look = async () => {
    setPlan("looking");
    setPlan((await planLike(questionId).catch(() => null)) ?? "failed");
  };
  if (plan === null || plan === "looking")
    return <Btn variant="line" disabled={pending || plan === "looking"} data-testid="button-similar-one" onClick={() => void look()}>{plan ? "Looking…" : "Practice similar questions"}</Btn>;
  if (plan === "failed")
    return <span role="alert" className="text-sm">Could not look for similar questions. <button type="button" className="underline underline-offset-4" onClick={() => void look()}>Try again</button></span>;
  const fresh = plan.onSubtopic + plan.onTopic, again = heardOffer(fresh, plan.heard);
  return (
    <div role="status" className="basis-full border p-3 grid gap-3" data-testid="panel-similar">
      <p>{fresh ? <><span className="font-medium">{fresh} new {fresh === 1 ? "question" : "questions"}:</span> {planText(plan)}.</> : `You have heard every question on ${topic}.`}</p>
      <div className="flex flex-wrap gap-2">
        {fresh > 0 && <Btn disabled={pending} data-testid="button-start-similar" onClick={() => like(questionId, false, fresh)}>Start</Btn>}
        {again > 0 && <Btn variant="line" disabled={pending} data-testid="button-similar-heard" onClick={() => like(questionId, true, again)}>{again === 1 ? "Practice 1 you have heard before" : `Practice ${again} you have heard before`}</Btn>}
      </div>
    </div>
  );
}

function AttemptRow({ a, n }: { a: Attempt; n?: number }) {
  const [open, setOpen] = useState(false);
  const { playerId } = usePlayer();
  const { review, onConcept, pending } = usePractice();
  const qc = useQueryClient();
  const tagMiss = useTagMiss();
  const [tag, setTag] = useState(a.tag);
  useEffect(() => setTag(a.tag), [a.tag]);
  const r = RESULT[a.result], label = a.result === "nobuzz" && !a.own ? "Team no buzz" : a.result === "missed" && a.given === "" ? "Time ran out" : r.label;
  const reason = TAGS.find((t) => t.value === tag)?.label;
  const mark = (value: NonNullable<MissTagInputTag>) => {
    const next = tag === value ? null : value;
    setTag(next);
    tagMiss.mutate(
      { playerId, data: { matchId: a.matchId, event: a.event, tag: next } },
      { onError: () => setTag(a.tag), onSuccess: () => void qc.invalidateQueries({ queryKey: [getListAttemptsQueryKey({ playerId })[0]] }) },
    );
  };
  return (
    <li className="border-b last:border-b-0" data-testid={`attempt-${a.questionId}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-muted">
        {n !== undefined && <span className="font-mono text-xs text-muted-foreground w-5 shrink-0">{n}</span>}
        <r.icon className={cn("w-4 h-4 shrink-0", r.tone)} aria-hidden />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium truncate">{a.topic}</span>
          <span className="block text-xs text-muted-foreground truncate">{a.subject} · {refOf(a)}</span>
          {a.printedCategory === "Energy" && <span className="inline-block text-[11px] leading-4 border px-1 mt-0.5 text-muted-foreground" data-testid="label-official">Official: Energy</span>}
        </span>
        <span className={cn("text-xs shrink-0 text-right max-w-[90px] sm:max-w-none", r.tone)}>
          {label}
          {reason && <span className="block text-muted-foreground" data-testid="text-miss-reason">{reason}</span>}
        </span>
        <ChevronDown className={cn("w-4 h-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 grid grid-cols-1 gap-3 text-sm sm:pl-11">
          <dl className="grid sm:grid-cols-2 gap-3">
            {a.result !== "other" && a.result !== "nobuzz" && (
              <div>
                <dt className="text-xs text-muted-foreground">My answer</dt>
                <dd className={cn("text-base font-medium break-words", !a.given && "text-muted-foreground font-normal")} data-testid="text-my-answer">
                  {a.given === null ? "Not recorded" : a.given === "" ? "Ran out of time" : a.given}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-muted-foreground">Correct answer</dt>
              <dd className="text-base font-medium break-words" data-testid="text-correct-answer">{a.correctAnswer}</dd>
            </div>
          </dl>
          {(a.first ? a.heardBefore : a.firstAnswer) && (
            <p className="text-xs text-muted-foreground" data-testid="text-first-note">
              {a.first ? "Your first chance at this question, but it had been read to you before." : "Your first answer to this question. You did not buzz on your first chance."}
            </p>
          )}
          {a.interrupted && <p className="text-xs text-muted-foreground">You buzzed before the question was finished.</p>}
          {a.explanation && <p className="text-muted-foreground leading-relaxed max-w-[75ch]">{a.explanation}</p>}
          {a.note && <p className="text-xs border-l-2 pl-2 text-muted-foreground">{a.note}</p>}
          <QuestionReplay questionId={a.questionId} />
          {a.study && (
            <StudyCard study={a.study}>
              {(a.newOnConcept > 0 || a.newInSet !== null) && (
                <Btn variant="line" disabled={pending} data-testid="button-try-similar" onClick={() => onConcept(a.questionId, a.newInSet === null ? a.sets : [a.newInSet])}>Try 1 new question on this concept</Btn>
              )}
              {a.newInSet !== null && <p className="basis-full text-xs text-muted-foreground" data-testid="text-other-set">No new one is left in the sets you chose, so this one is from Set {a.newInSet}.</p>}
            </StudyCard>
          )}
          {a.noStudy && <NoStudyCard />}
          {isMiss(a) && (
            <div className="grid gap-1.5" role="group" aria-label="Why did you miss it?">
              <div className="text-xs text-muted-foreground">Why did you miss it? (optional)</div>
              <div className="flex flex-wrap gap-1.5">
                {TAGS.filter((t) => a.result === "missed" || t.value !== "early").map((t) => (
                  <Chip key={t.value} testid={`chip-tag-${t.value}`} on={tag === t.value} onClick={() => mark(t.value)}>{t.label}</Chip>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {a.scorable && <Btn variant="line" disabled={pending} data-testid="button-retry-question" onClick={() => review([a.questionId])}>Try this one again</Btn>}
            <Similar questionId={a.questionId} topic={a.topic} />
          </div>
        </div>
      )}
    </li>
  );
}

export function AttemptList({ items, numbered }: { items: Attempt[]; numbered?: boolean }) {
  return <ol>{items.map((a, i) => <AttemptRow key={`${a.matchId}-${a.event}`} a={a} n={numbered ? i + 1 : undefined} />)}</ol>;
}

/** Every question of one match, with what to do about the misses. */
export function MatchReview({ matchId, title = "Your questions", note }: { matchId: string; title?: string; note?: string }) {
  const { playerId } = usePlayer();
  const params = { playerId, matchId };
  const q = useListAttempts(params, { query: { queryKey: getListAttemptsQueryKey(params), refetchOnMount: "always" } });
  const { review, pending } = usePractice();
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (q.isError || !q.data) return <div className="border bg-card"><ErrorRow onRetry={() => q.refetch()} what="your questions" /></div>;
  const items = q.data.items;
  if (!items.length) return null;
  const misses = items.filter(isMiss), again = misses.filter((a) => a.scorable);
  const count = (r: Attempt["result"]) => items.filter((a) => a.result === r).length;
  const silent = items.filter((a) => a.result === "nobuzz" && a.own).length, team = count("nobuzz") - silent;
  const parts = [`${count("correct")} correct`, `${count("missed")} incorrect`, ...(silent ? [`${silent} no buzz`] : []), ...(team ? [`${team} team no buzz`] : [])];
  const topics = (misses.length ? misses : items).map((a) => a.topic), different = new Set(topics).size;
  return (
    <section className="border bg-card" data-testid="panel-match-review">
      <div className="px-4 py-3 border-b flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex-1 min-w-[180px]">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <div className="text-sm text-muted-foreground">{parts.join(" · ")}{q.isFetching && <span role="status"> · Updating…</span>}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {again.length > 0 && <Btn disabled={pending} data-testid="button-review-misses" onClick={() => review(again.map((a) => a.questionId))}>Review my misses</Btn>}
          <MoreQuestions topics={topics} name={different === 1 ? topics[0]! : misses.length ? `the ${different} topics you missed` : `these ${different} topics`} label="Practice similar questions" testid="button-practice-similar" />
        </div>
        {note && <p className="basis-full text-xs text-muted-foreground">{note}</p>}
      </div>
      <AttemptList items={items} numbered />
    </section>
  );
}
