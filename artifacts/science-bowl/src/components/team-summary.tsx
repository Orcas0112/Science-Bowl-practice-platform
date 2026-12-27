import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Link, useLocation } from "wouter";
import { getGetTeamSummaryQueryKey, useCreateRoom, useGetTeamSummary, isRefusal, type TeammateNumbers, type TeamSubjectCount, type TeamSuggestion, type TeamSummary } from "@workspace/api-client-react";
import { Btn, Empty, ErrorRow, Panel } from "@/components/kit";
import { MoreQuestions } from "@/components/question-review";
import { SkillPractice } from "@/components/skill-practice";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { ago, lastPracticed } from "@/lib/ago";
import { unlockAudio } from "@/lib/speech";
import { useToast } from "@/hooks/use-toast";
import { apiErrorMessage } from "@/pages/multiplayer";

const count = (s: TeamSubjectCount) => (s.tried ? `${s.right} of ${s.tried}` : "None yet");

function Next({ t, size }: { t: TeamSuggestion; size: number }) {
  const { playerId } = usePlayer();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const create = useCreateRoom();
  const open = () => {
    unlockAudio();
    create.mutate({ data: { playerId, subject: t.subject, topic: t.topic } }, {
      onSuccess: (room) => navigate(`/multiplayer/${room.code}`),
      onError: (e) => toast({ title: "Could not create room", description: apiErrorMessage(e), variant: "destructive" }),
    });
  };
  return (
    <li className="px-4 py-4 border-b last:border-b-0 grid gap-3" data-testid={`next-${t.topic}`}>
      <div>
        <h3 className="font-display text-xl font-semibold">{t.topic}</h3>
        <p className="text-sm">{t.reason === "weak" ? `Weak for ${t.players} of ${size} players.` : `${lastPracticed(t.lastDays ?? null)}.`} <span className="text-muted-foreground">{t.subject}</span></p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <MoreQuestions topics={[t.topic]} name={t.topic} label="Practice this topic" testid={`button-practice-${t.topic}`}>
          <Btn variant="line" disabled={create.isPending} onClick={open} data-testid={`button-room-${t.topic}`}>Open a room on this topic</Btn>
        </MoreQuestions>
      </div>
    </li>
  );
}

function WhoPracticed({ s }: { s: TeamSummary }) {
  const name = (m: TeammateNumbers) => <>{m.nickname}{m.you && <span className="font-normal text-muted-foreground"> (you)</span>}</>;
  return (
    <Panel title="Who practiced what">
      <p className="px-4 pt-3 text-sm text-muted-foreground">Right answers out of the different questions each player had a first chance at. No buzz counts as a first chance.</p>
      <table className="hidden lg:table w-full text-sm mt-2" data-testid="table-practiced">
        <thead>
          <tr className="border-b">
            <th scope="col" className="text-left font-medium px-4 py-2">Player</th>
            {s.subjects.map((x) => <th key={x} scope="col" className="text-left font-medium px-2 py-2 align-bottom">{x}</th>)}
          </tr>
        </thead>
        <tbody>
          {s.members.map((m) => (
            <tr key={m.id} className="border-b last:border-b-0">
              <th scope="row" className="text-left font-medium px-4 py-2.5 break-words max-w-48">{name(m)}</th>
              {m.subjects.map((x) => <td key={x.subject} className={x.tried ? "px-2 py-2.5 tabular-nums" : "px-2 py-2.5 text-muted-foreground"}>{count(x)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="lg:hidden mt-2" data-testid="list-practiced">
        {s.members.map((m) => {
          const some = m.subjects.filter((x) => x.tried);
          return (
            <li key={m.id} className="px-4 py-3 border-t text-sm">
              <h3 className="font-medium break-words">{name(m)}</h3>
              {some.length ? (
                <dl className="mt-1 grid gap-0.5">
                  {some.map((x) => <div key={x.subject} className="flex justify-between gap-3"><dt className="text-muted-foreground">{x.subject}</dt><dd className="tabular-nums shrink-0">{count(x)}</dd></div>)}
                </dl>
              ) : <p className="text-muted-foreground">No practice yet</p>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function Shared({ s }: { s: TeamSummary }) {
  const size = s.members.length;
  // Longest ago first. Topics nobody has met are a list of their own.
  const before = s.quiet.filter((t) => t.lastDays !== null).sort((x, y) => y.lastDays! - x.lastDays!);
  const never = s.subjects.map((subject) => ({ subject, topics: s.quiet.filter((t) => t.subject === subject && t.lastDays === null).map((t) => t.topic) })).filter((g) => g.topics.length);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-6 items-start">
      <Panel title="Shared weak topics">
        {s.weak.length ? (
          <ul>
            {s.weak.map((t) => (
              <li key={t.topic} className="px-4 py-2.5 border-b text-sm flex items-baseline justify-between gap-3" data-testid={`weak-${t.topic}`}>
                <span><span className="font-medium">{t.topic}</span> <span className="block text-xs text-muted-foreground">{t.subject}</span></span>
                <span className="shrink-0">{t.players} of {size} players</span>
              </li>
            ))}
          </ul>
        ) : <Empty title="None so far.">A topic shows here when at least 2 players find it weak.</Empty>}
        <p className="px-4 py-3 text-xs text-muted-foreground">
          Weak means under 60% right on the first chance, after at least 5 different questions. {size === 2 ? "In a team of two, a topic here is weak for both of you." : "The page does not name the players, but in a small team you can sometimes work it out."}
        </p>
      </Panel>
      <Panel title={`Not practiced in ${s.days} days`}>
        {before.length > 0 && (
          <ul data-testid="list-long-ago">
            {before.map((t) => (
              <li key={t.topic} className="px-4 py-2.5 border-b last:border-b-0 text-sm" data-testid={`quiet-${t.topic}`}>
                <span className="font-medium">{t.topic}</span> <span className="block text-muted-foreground">{lastPracticed(t.lastDays)}</span>
              </li>
            ))}
          </ul>
        )}
        {never.length > 0 && (
          <div className={before.length ? "border-t" : ""} data-testid="list-never">
            <h3 className="px-4 pt-3 font-medium">Not practiced yet</h3>
            <dl className="px-4 pt-1 pb-3 grid gap-2 text-sm">
              {never.map((g) => <div key={g.subject}><dt>{g.subject}</dt><dd className="text-muted-foreground">{g.topics.join(", ")}</dd></div>)}
            </dl>
          </div>
        )}
        {!s.quiet.length && <Empty title="Your team has practiced every topic lately." />}
      </Panel>
    </div>
  );
}

/** Counted for the team as a whole, so it names nobody. */
function NoBuzz({ s }: { s: TeamSummary }) {
  return (
    <Panel title="No buzz in rooms">
      {s.noBuzz.length ? (
        <ul>
          {s.noBuzz.map((t) => (
            <li key={t.topic} className="px-4 py-2.5 border-b text-sm" data-testid={`nobuzz-${t.topic}`}>
              <span className="font-medium">{t.topic}:</span> no buzz on {t.noBuzz} of {t.tossups} {t.tossups === 1 ? "toss-up" : "toss-ups"} <span className="block text-xs text-muted-foreground">{t.subject}</span>
            </li>
          ))}
        </ul>
      ) : <Empty title="None so far.">A topic shows here when time runs out in a room and nobody on your side buzzed.</Empty>}
      <p className="px-4 py-3 text-xs text-muted-foreground">Only toss-ups from rooms where at least 2 of you played. Each question counts once, the first time. Toss-ups the other side took are left out.</p>
    </Panel>
  );
}

/** Closed until somebody asks for it. Like the topics, it says how many players and never who. */
function Skills({ s }: { s: TeamSummary }) {
  const [open, setOpen] = useState(false);
  const weak = s.skills.filter((x) => x.players).sort((a, b) => b.players - a.players), never = s.skills.filter((x) => !x.tried);
  return (
    <section className="border bg-card" data-testid="panel-team-skills">
      <h2>
        <button type="button" aria-expanded={open} aria-controls="team-skills" onClick={() => setOpen(!open)} className="w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-muted" data-testid="button-team-skills">
          <span className="flex-1 min-w-0">
            <span className="block label-caps !text-foreground">Scientific skills</span>
            <span className="block font-sans text-sm font-normal text-muted-foreground">{weak.length ? `Shared weak skills: ${weak.length}` : "Skills that questions in every subject need"}</span>
          </span>
          <ChevronDown className={`w-4 h-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h2>
      <div id="team-skills" hidden={!open} className="border-t">
        {open && (
          <>
            {weak.length ? (
              <ul>
                {weak.map((x) => (
                  <li key={x.skill} className="px-4 py-3 border-b last:border-b-0 text-sm flex flex-wrap items-center gap-3" data-testid={`weak-skill-${x.skill}`}>
                    <span className="flex-1 min-w-[200px]"><span className="font-medium block">{x.name}</span>Weak for {x.players} of {s.members.length} players.</span>
                    <SkillPractice skill={x.skill} name={x.name} />
                  </li>
                ))}
              </ul>
            ) : <Empty title="No shared weak skill so far.">A skill shows here when at least 2 players find it weak.</Empty>}
            {never.length > 0 && <p className="px-4 py-3 border-t text-sm" data-testid="team-skills-never"><span className="font-medium">Nobody has practiced yet:</span> {never.map((x) => x.name).join("; ")}.</p>}
            <p className="px-4 py-3 border-t text-xs text-muted-foreground">
              To plan a group practice, pick one skill, read its <Link href="/skills" className="underline underline-offset-4">study cards</Link> together, then each practice it on your own device. Weak means under 60% right on the first chance, after at least 5 different questions. {s.members.length === 2 ? "In a team of two, a skill here is weak for both of you." : "The page does not name the players, but in a small team you can sometimes work it out."}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

export const InviteFirst = () => (
  <Panel title="Practice together next">
    <Empty title="Invite your teammates first.">When a second player joins with the team code, this page shows what to practice together.</Empty>
  </Panel>
);

/** `failed`: the last try did not work, so these are the numbers from before. */
function Updated({ at, failed }: { at: number; failed: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);
  return <span className="text-xs text-muted-foreground text-right" data-testid="text-updated">{failed && "Could not refresh. "}Updated {ago(Math.max(now, at) - at)}</span>;
}

/** What the team should practice next, and the numbers behind it. `members` changes with who is in the team, so the numbers do too. */
export function TeamNumbers({ members, onGone }: { members: string; onGone: () => void }) {
  const { playerId } = usePlayer();
  const q = useGetTeamSummary(playerId, { query: { queryKey: [...getGetTeamSummaryQueryKey(playerId), members], refetchOnMount: "always", staleTime: 25_000,
    // Only while the page can be seen, and at once when the player comes back to it.
    refetchInterval: 30_000, refetchOnWindowFocus: true,
    retry: (n, e) => (e as { status?: number }).status !== 404 && !isRefusal(e) && n < 3,
  } });
  // The player was removed, or left in another tab.
  const gone = (q.error as { status?: number } | null)?.status === 404;
  const tell = useRef(onGone);
  tell.current = onGone;
  useEffect(() => { if (gone) tell.current(); }, [gone, q.errorUpdatedAt]);
  const s = q.data;
  if (q.isLoading || gone) return <Skeleton className="h-64" />;
  if (!s) return <Panel title="Practice together next"><ErrorRow onRetry={() => void q.refetch()} what="your team's practice" error={q.error} /></Panel>;
  if (s.members.length < 2) return <InviteFirst />;
  return (
    <>
      <Panel title="Practice together next" action={<Updated at={q.dataUpdatedAt} failed={q.isError} />}>
        {s.next.length ? (
          <>
            <ul>{s.next.map((t) => <Next key={t.topic} t={t} size={s.members.length} />)}</ul>
            <p className="px-4 py-3 border-t text-xs text-muted-foreground">Send your teammates the room code to play together. In the room, the host can change to the whole subject.</p>
          </>
        ) : <Empty title="Nothing stands out.">Your team has no shared weak topics and has practiced every topic lately.</Empty>}
      </Panel>
      <NoBuzz s={s} />
      <Shared s={s} />
      <Skills s={s} />
      <WhoPracticed s={s} />
    </>
  );
}
