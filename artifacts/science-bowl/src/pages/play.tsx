import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, ChevronDown, RotateCcw, Save, Trash2, Users, Zap } from "lucide-react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { getGetPlayerStatsQueryKey, previewMatch, useGetBankSummary, useGetPlayerStats, useListSkills, type MatchConfig, type MatchConfigMode, type SubjectInfo } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { Btn, Chip, Field, NativeSelect, Panel, Seg, ErrorRow } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { useLaunch } from "@/lib/use-launch";
import { MODES, MODE_LABEL, defaultConfig, defaultSeats, toSeats, type SeatRow } from "@/lib/match-config";
import { forPlayer } from "@/lib/for-player";
import { howFor, loadHow, mayShowText, saveHow } from "@/lib/how";
import { SEAT_LABEL, keyLabel, usePrefs } from "@/lib/prefs";
import { BALANCED, HISTORY, isBalanced, pressSkill, skillChoices, skillModes } from "@/lib/skills";
import { topicsFor } from "@/lib/topics";
import { cn } from "@/lib/utils";

/** picked: chosen subjects, none meaning all of them. */
type Builder = ReturnType<typeof defaultConfig> & { picked: string[]; mixOn: boolean; mix: Record<string, number> };
interface Preset {
  name: string;
  b: Omit<Builder, "picked"> & { picked?: string[] };
}
const NONE: SubjectInfo[] = [];
/** How many subtopics are listed before asking for all of them. */
const SOME_SUBTOPICS = 60;
const PRESET_KEY = "sb.presets";
const LAST_KEY = "sb.practice";

function load<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) || "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

interface Last { picked?: string[]; sets?: number[]; skills?: number[]; count?: number }
const lastCount = () => {
  const { count } = load<Last>(LAST_KEY, {});
  return typeof count === "number" && Number.isInteger(count) && count >= 1 && count <= 100 ? { questionCount: count } : {};
};

const OFFICIAL = ["regional", "national"];
const bySkill = (b: Pick<Builder, "mode" | "skills">) => !!b.skills?.length && skillModes.includes(b.mode);

/** Shares need not add up to 100: only their size beside each other counts. */
function shares(b: Builder, names: string[]) {
  const chosen = b.picked.length ? b.picked : names;
  const own = chosen.map((name) => ({ name, percent: b.mixOn ? (b.mix[name] ?? 0) : 1 })).filter((s) => s.percent > 0);
  const list = own.length ? own : chosen.map((name) => ({ name, percent: 1 }));
  const total = list.reduce((n, s) => n + s.percent, 0);
  return list.map((s) => ({ ...s, share: Math.round((100 * s.percent) / total) }));
}

/** Saved choices as the builder needs them. Presets from before subjects were buttons hold only percentages, so the
 *  buttons are set from what those percentages really ask for. */
function fromPreset({ b }: Preset, names: string[], nickname: string): Builder {
  const whole: Builder = { ...forPlayer({ ...defaultConfig(b.mode, nickname), ...b }, nickname), mixOn: b.mixOn ?? false, mix: b.mix ?? {}, picked: (b.picked ?? []).filter((n) => names.includes(n)) };
  const used = shares(whole, names).map((s) => s.name);
  return { ...whole, picked: used.length === names.length ? [] : used };
}

function toConfig(b: Builder, names: string[]): MatchConfig {
  const { seatRows, picked, mixOn, mix: _mix, ...rest } = b;
  const cfg: MatchConfig = { ...rest, seats: toSeats(seatRows) };
  if (picked.length || mixOn || !OFFICIAL.includes(b.mode)) cfg.subjects = shares(b, names).map(({ name, percent }) => ({ name, percent }));
  // Skills take the place of subjects and topics.
  if (bySkill(b)) for (const k of ["subjects", "topics", "subtopics"] as const) delete cfg[k];
  else delete cfg.skills;
  for (const k of ["subjects", "topics", "subtopics", "sets", "rounds"] as const) if (!cfg[k]?.length) delete cfg[k];
  return cfg;
}

/** 11, 14, 15, 16 becomes "11, 14–16". */
function ranges(list: number[]) {
  const out: string[] = [], a = [...list].sort((x, y) => x - y);
  for (let i = 0; i < a.length; ) {
    let j = i;
    while (a[j + 1] === a[j]! + 1) j++;
    out.push(j > i ? `${a[i]}–${a[j]}` : `${a[i]}`);
    i = j + 1;
  }
  return out.join(", ");
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function BigChoice({ icon, title, text, className, ...p }: { icon: React.ReactNode; title: string; text: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...p} className={cn(BIG, className)}>
      {icon}
      <span className="min-w-0">
        <span className="block font-display text-xl font-semibold">{title}</span>
        <span className="block text-sm text-muted-foreground">{text}</span>
      </span>
    </button>
  );
}
const BIG = "flex items-center gap-4 border bg-card px-5 py-4 text-left hover:bg-muted hover:border-foreground/40 disabled:opacity-60 disabled:pointer-events-none";

function Pick({ on, children, ...p }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      {...p}
      className={cn("min-h-10 px-3.5 text-sm font-medium border rounded-sm", on ? "bg-primary text-primary-foreground border-primary" : "bg-card border-input hover:bg-muted")}
    >
      {children}
    </button>
  );
}

export default function PlayPage() {
  const { playerId, player } = usePlayer();
  const prefs = usePrefs();
  const summary = useGetBankSummary();
  const stats = useGetPlayerStats(playerId, { query: { queryKey: getGetPlayerStatsQueryKey(playerId) } });
  const skillList = useListSkills();
  const { launch, pending } = useLaunch();
  const [b, setB] = useState<Builder>(() => {
    const last = load<Last>(LAST_KEY, {});
    return { ...defaultConfig("custom", player.nickname), ...howFor("custom", loadHow()), ...lastCount(), mixOn: false, mix: {}, picked: last.picked ?? [], sets: last.sets ?? [], skills: last.skills ?? [] };
  });
  const [presets, setPresets] = useState<Preset[]>(() => load(PRESET_KEY, []));
  const [presetName, setPresetName] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [everySubtopic, setEverySubtopic] = useState(false);
  const [topicsOpen, setTopicsOpen] = useState<boolean | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const set = (patch: Partial<Builder>) => setB((x) => ({ ...x, ...patch }));
  const setMode = (mode: MatchConfigMode) =>
    setB((x) => ({ ...defaultConfig(mode, player.nickname), ...howFor(mode, loadHow()), ...(mode === "custom" && lastCount()), picked: x.picked, mixOn: x.mixOn, mix: x.mix, topics: x.topics, subtopics: x.subtopics, sets: x.sets, rounds: x.rounds, skills: skillModes.includes(mode) ? x.skills : [] }));
  // The number of questions is remembered for a practice of one's own; the other kinds have a usual length.
  useEffect(() => localStorage.setItem(LAST_KEY, JSON.stringify({ picked: b.picked, sets: b.sets, skills: b.skills, count: b.mode === "custom" ? b.questionCount : load<Last>(LAST_KEY, {}).count })), [b.picked, b.sets, b.skills, b.mode, b.questionCount]);
  useEffect(() => saveHow({ mode: b.mode, presentation: b.presentation, answerMethod: b.answerMethod, answerSeconds: b.answerSeconds, audioEnabled: b.audioEnabled }), [b.mode, b.presentation, b.answerMethod, b.answerSeconds, b.audioEnabled]);

  const subjects = summary.data?.subjects ?? NONE;
  const names = subjects.map((s) => s.name);
  const kind = b.mode === "bonuses" ? "bonuses" : OFFICIAL.includes(b.mode) ? "official" : b.mode !== "tossups" && (b.mode === "review" || b.status === "missed") ? "both" : "tossups";
  // A subject with a share of 0% is not asked, so its topics are not offered.
  const asked = JSON.stringify(shares(b, names).map((s) => s.name));
  const shown = useMemo(() => topicsFor(subjects, JSON.parse(asked) as string[], b.sets, kind), [subjects, asked, b.sets, kind]);
  // A preset or another mode can bring topics with no questions here. They stay in sight, so they can be taken off.
  const strays = subjects.length ? (b.topics ?? []).filter((n) => !shown.some((s) => s.topics.some((t) => t.name === n))) : [];
  const allSubtopics = useMemo(
    () => shown.flatMap((s) => s.topics.filter((t) => !b.topics?.length || b.topics.includes(t.name)).flatMap((t) => t.subtopics.map((st) => ({ subject: s.name, name: st.name, count: st.count })))),
    [shown, b.topics],
  );
  const foundSubtopics = allSubtopics.filter((s) => (s.name + s.subject).toLowerCase().includes(topicFilter.trim().toLowerCase()));
  const shownSubtopics = everySubtopic ? foundSubtopics : foundSubtopics.slice(0, SOME_SUBTOPICS);

  const toggleIn = <T,>(arr: T[] | undefined, v: T) => (arr?.includes(v) ? arr.filter((x) => x !== v) : [...(arr ?? []), v]);
  /** Topics with no question in the subjects and sets now chosen are let go, so they cannot empty the session unseen. */
  const keepTopics = (picked: string[], sets: number[]) => {
    const kept = topicsFor(subjects, picked, sets, kind).flatMap((s) => s.topics);
    return {
      topics: b.topics?.filter((t) => kept.some((x) => x.name === t)),
      subtopics: b.subtopics?.filter((t) => kept.some((x) => x.subtopics.some((y) => y.name === t))),
    };
  };
  const pickSets = (sets: number[]) => set({ sets, ...keepTopics(b.picked, sets) });
  const skillsOn = bySkill(b), chosenSkills = b.skills ?? [];
  // Toss-ups or bonuses only was chosen beside the skills, so it goes with them.
  const withoutSkills: Partial<Builder> = skillsOn ? { skills: [], mode: "custom" } : { skills: [] };
  const pickSubjects = (next: string[]) => {
    const picked = next.length === names.length ? [] : next;
    // A subject just added at 0% would light up and bring nothing.
    const added = (picked.length ? picked : names).filter((n) => !(b.picked.length ? b.picked : names).includes(n) || !picked.length);
    set({
      picked,
      ...withoutSkills,
      mix: b.mixOn ? { ...b.mix, ...Object.fromEntries(added.filter((n) => !b.mix[n]).map((n) => [n, 50])) } : b.mix,
      ...keepTopics(picked, b.sets ?? []),
    });
  };
  const choices = skillChoices(skillList.data ?? [], b.sets);
  /** Skills reach every subject, so the subjects and topics chosen before are let go. */
  const startSkills = () => {
    if (skillsOn) set(withoutSkills);
    else setB((x) => ({ ...(skillModes.includes(x.mode) ? x : { ...defaultConfig("custom", player.nickname), ...howFor("custom", loadHow()), ...lastCount(), mix: x.mix, sets: x.sets, rounds: x.rounds }), skills: BALANCED, picked: [], mixOn: false, topics: [], subtopics: [] }));
  };
  /** Likewise the subtopics outside the chosen topics. */
  const pickTopics = (topics: string[]) => {
    const kept = shown.flatMap((s) => s.topics).filter((t) => !topics.length || topics.includes(t.name));
    set({ topics, subtopics: b.subtopics?.filter((n) => kept.some((t) => t.subtopics.some((y) => y.name === n))) });
  };
  const plain = (mode: MatchConfigMode) => toConfig({ ...defaultConfig(mode, player.nickname), ...howFor(mode, loadHow()), picked: [], mixOn: false, mix: {} }, []);
  const savePresets = (p: Preset[]) => {
    setPresets(p);
    localStorage.setItem(PRESET_KEY, JSON.stringify(p));
  };
  const updateSeat = (code: string, patch: Partial<SeatRow>) =>
    set({ seatRows: b.seatRows.map((r) => (r.code === code ? { ...r, ...patch } : r)) });

  // What the choices above come to, asked of the server so it always matches what Start will do.
  const config = toConfig(b, names);
  const { seats: _seats, teamAName: _a, teamBName: _b, answerSeconds: _s, ...choice } = config;
  // Against another team, skill practice asks toss-ups only, so the count has to know about the seats.
  const rivals = skillsOn && b.mode === "custom" && !!config.seats?.some((s) => s.code.startsWith("B"));
  const key = JSON.stringify(rivals ? { ...choice, seats: config.seats } : choice);
  const [settled, setSettled] = useState(key);
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(key), 200);
    return () => clearTimeout(t);
  }, [key]);
  const preview = useQuery({
    queryKey: ["preview", playerId, settled],
    queryFn: () => previewMatch({ playerId, config: JSON.parse(settled) as MatchConfig }),
    enabled: names.length > 0,
  });
  // A count is shown only while it belongs to the choices on screen.
  const checking = !names.length || settled !== key || preview.isFetching;
  const found = checking ? undefined : preview.data;
  const nothing = found?.available === 0;
  const unit = b.mode === "bonuses" ? "bonus question" : b.mode === "review" || b.status === "missed" || (skillsOn && b.mode === "custom" && !rivals) ? "question" : "toss-up";
  const official = OFFICIAL.includes(b.mode);
  // A chosen subject that cannot fill its share.
  const short = found && b.picked.length > 1 ? shares(b, names).map((s) => ({ ...s, has: found.subjects.find((x) => x.name === s.name)?.count ?? 0 })).filter((s) => s.has < Math.floor((s.share / 100) * found.selected)) : [];
  // Likewise a chosen skill. Scientific method and variables are one button, so only the first has a number.
  const shortSkills = found && skillsOn ? found.skills.filter((s) => s.id !== 2 && s.selected < Math.floor(found.selected / found.skills.filter((x) => x.id !== 2).length)) : [];
  const used = shares(b, names).map((s) => s.name);
  const skillNames = [...(isBalanced(chosenSkills) ? ["Balanced skills"] : []), ...choices.filter((c) => c.ids.every((id) => chosenSkills.includes(id)) && !(isBalanced(chosenSkills) && BALANCED.includes(c.ids[0]!))).map((c) => c.name)];
  const places = [
    skillsOn ? (skillNames.length > 2 ? `${skillNames.length} skills` : skillNames.join(" + ")) : used.length < names.length ? used.join(" + ") : "All subjects",
    b.sets?.length ? `${b.sets.length > 1 ? "Sets" : "Set"} ${ranges(b.sets)}` : "All sets",
    ...(b.rounds?.length ? [`${b.rounds.length > 1 ? "Rounds" : "Round"} ${ranges(b.rounds)}`] : []),
    ...(b.topics?.length && !skillsOn ? [b.topics.length > 2 ? `${b.topics.length} topics` : b.topics.join(" + ")] : []),
    ...(b.subtopics?.length && !skillsOn ? [plural(b.subtopics.length, "subtopic")] : []),
  ];
  const changed = [
    b.mode !== "custom" && MODE_LABEL[b.mode],
    b.rounds?.length && "rounds", b.subtopics?.length && "subtopics", b.formats?.length === 1 && (b.formats[0] === "mc" ? "multiple choice" : "short answer"),
    b.status !== "any" && b.status, b.mixOn && "percentages", b.answerMethod !== "typed" && (b.answerMethod === "judge" ? "host judges" : "spoken answers"), b.presentation !== "voice" && "text shown",
  ].filter(Boolean);
  const showTopics = topicsOpen ?? (b.picked.length > 0 && b.picked.length < 3);
  const mistakes = stats.data?.missedCount;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <PageHeader title="Play" meta={`${player.nickname} · Level ${player.level} · ${player.xp} XP`} />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-8">
        <BigChoice
          data-testid="button-quick-practice"
          icon={<Zap className="w-6 h-6 shrink-0" />}
          title="Quick practice"
          text="10 toss-ups, mixed subjects"
          disabled={pending}
          onClick={() => launch(plain("quick"))}
        />
        <BigChoice
          data-testid="button-fix-mistakes"
          icon={<RotateCcw className="w-6 h-6 shrink-0" />}
          title="Fix my mistakes"
          text={mistakes === undefined ? "Questions you missed" : mistakes ? `${plural(mistakes, "question")} to try again` : "Nothing to fix yet. Play a few first."}
          disabled={pending || mistakes === 0}
          onClick={() => launch(plain("review"))}
        />
        <Link href="/daily" data-testid="link-play-daily" className={BIG}>
          <CalendarDays className="w-6 h-6 shrink-0" />
          <span className="min-w-0">
            <span className="block font-display text-xl font-semibold">Daily Challenge</span>
            <span className="block text-sm text-muted-foreground">A new set of questions every day</span>
          </span>
        </Link>
        <Link href="/multiplayer" data-testid="link-play-multiplayer" className={cn(BIG, "border-l-4 border-l-team-a")}>
          <Users className="w-6 h-6 shrink-0 text-team-a" />
          <span className="min-w-0">
            <span className="block font-display text-xl font-semibold">Play with friends</span>
            <span className="block text-sm text-muted-foreground">Everyone joins on their own device</span>
          </span>
        </Link>
      </div>

      <div className="grid lg:grid-cols-[1fr_300px] gap-6 items-start">
        <Panel title="Choose your questions">
          <div className="p-4 sm:p-5 grid gap-6">
            <section className="grid gap-2">
              <h3 className="text-sm font-semibold">Subjects</h3>
              {summary.isLoading ? (
                <Skeleton className="h-10" />
              ) : summary.isError ? (
                <ErrorRow onRetry={() => summary.refetch()} what="subjects" />
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Pick on={!b.picked.length && !skillsOn} data-testid="pick-subject-all" onClick={() => pickSubjects([])}>All</Pick>
                  {names.map((n) => (
                    <Pick key={n} on={b.picked.includes(n)} data-testid={`pick-subject-${n}`} onClick={() => pickSubjects(toggleIn(b.picked, n))}>
                      {n}
                    </Pick>
                  ))}
                </div>
              )}
            </section>

            <section className="grid gap-3" data-testid="section-skills">
              <h3 className="text-sm font-semibold">Cross-subject practice</h3>
              <div><Pick on={skillsOn} data-testid="pick-skills" onClick={startSkills}>General Science & Scientific Skills</Pick></div>
              {skillsOn && (
                <div className="grid gap-3 border-l-2 pl-4">
                  <p className="text-sm text-muted-foreground max-w-[70ch]">These questions come from several subjects. Each one needs a general science skill, such as changing units or reading a graph.</p>
                  {skillList.isError ? <ErrorRow onRetry={() => void skillList.refetch()} what="the skills" /> : (
                    <div className="flex flex-wrap gap-1.5">
                      <Pick data-testid="chip-skill-balanced" on={isBalanced(chosenSkills)} onClick={() => set({ skills: [...BALANCED, ...chosenSkills.filter((id) => id === HISTORY)] })}>Balanced practice</Pick>
                      {choices.map((c) => (
                        <Pick key={c.ids[0]} data-testid={`chip-skill-${c.ids[0]}`} on={c.ids.every((id) => chosenSkills.includes(id)) && !(isBalanced(chosenSkills) && BALANCED.includes(c.ids[0]!))} onClick={() => set({ skills: pressSkill(chosenSkills, c.ids) })}>
                          {c.name} <span className="font-normal opacity-70 inline-block whitespace-nowrap">{plural(c.tossups, "toss-up")}, {c.bonuses === 1 ? "1 bonus" : `${c.bonuses} bonuses`}</span>
                        </Pick>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground max-w-[70ch]">Balanced practice takes turns between six skills. The history of science joins only when you choose it.</p>
                  {rivals && <p className="text-sm" data-testid="text-skill-rivals">Team B has players, so only toss-ups are asked.</p>}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <Seg testid="seg-skill-kind" value={b.mode as "custom" | "tossups" | "bonuses"} onChange={(mode) => set({ mode, ...howFor(mode, loadHow()), answerMethod: b.answerMethod })}
                      options={[{ value: "custom", label: "Both" }, { value: "tossups", label: "Toss-ups" }, { value: "bonuses", label: "Bonuses" }]} />
                    <Link href="/skills" className="text-sm underline underline-offset-4 py-1" data-testid="link-skills">Read the study cards</Link>
                  </div>
                </div>
              )}
            </section>

            <section className="grid gap-2">
              <h3 className="text-sm font-semibold">Question sets</h3>
              <div className="flex flex-wrap gap-2">
                <Pick on={!b.sets?.length} data-testid="pick-set-all" onClick={() => pickSets([])}>All</Pick>
                {(summary.data?.sets ?? []).map((s) => (
                  <Pick key={s} on={!!b.sets?.includes(s)} data-testid={`pick-set-${s}`} onClick={() => pickSets(toggleIn(b.sets, s))}>
                    Set {s}
                  </Pick>
                ))}
              </div>
            </section>

            {!skillsOn && <section className="grid gap-2">
              <Opener open={showTopics} onClick={() => setTopicsOpen(!showTopics)} testid="button-topics" title="Topics" note={b.topics?.length ? `${b.topics.length} chosen` : "All"} />
              {showTopics && (
                <div className="grid gap-3">
                  {shown.filter((s) => s.topics.length).map((s) => (
                    <div key={s.name} className="grid gap-1.5">
                      {shown.length > 1 && <div className="text-xs text-muted-foreground">{s.name}</div>}
                      <div className="flex flex-wrap gap-1.5">
                        {s.topics.map((t) => (
                          <Chip key={t.name} testid={`chip-topic-${t.name}`} on={!!b.topics?.includes(t.name)} onClick={() => pickTopics(toggleIn(b.topics, t.name))}>
                            {t.name}
                          </Chip>
                        ))}
                      </div>
                    </div>
                  ))}
                  {strays.length > 0 && (
                    <div className="grid gap-1.5" data-testid="topics-without-questions">
                      <div className="text-xs text-muted-foreground">Chosen, but no questions here</div>
                      <div className="flex flex-wrap gap-1.5">{strays.map((n) => <Chip key={n} on testid={`chip-topic-${n}`} onClick={() => pickTopics(toggleIn(b.topics, n))}>{n}</Chip>)}</div>
                    </div>
                  )}
                  {!!b.topics?.length && (
                    <button type="button" className="justify-self-start text-xs underline text-muted-foreground hover:text-foreground" onClick={() => pickTopics([])} data-testid="button-clear-topics">
                      Use all topics
                    </button>
                  )}
                </div>
              )}
            </section>}

            <section className="grid gap-4">
              <Opener open={moreOpen} onClick={() => setMoreOpen(!moreOpen)} testid="button-more-options" title="More options" note={changed.join(", ")} />
              {moreOpen && (
          <div className="grid gap-6 border-l-2 pl-4">
            <Field label="Mode">
              <NativeSelect data-testid="select-mode" value={b.mode} onChange={(e) => setMode(e.target.value as MatchConfigMode)} className="max-w-xs">
                {[...MODES].sort((x, y) => Number(y.value === "custom") - Number(x.value === "custom")).map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
              <Field label="Rounds">
                <div className="flex flex-wrap gap-1.5">
                  {(summary.data?.rounds ?? []).map((r) => (
                    <Chip key={r} testid={`chip-round-${r}`} on={!!b.rounds?.includes(r)} onClick={() => set({ rounds: toggleIn(b.rounds, r) })}>
                      {r}
                    </Chip>
                  ))}
                </div>
              </Field>

            {!skillsOn && <Field label="How much of each subject" hint={b.mixOn ? "The shares are adjusted for you, so they do not have to add up to 100." : undefined}>
              <div>
                <Seg
                  testid="seg-mix"
                  value={b.mixOn ? "custom" : "even"}
                  onChange={(v) => set({ mixOn: v === "custom", mix: Object.keys(b.mix).length ? b.mix : Object.fromEntries(names.map((n) => [n, 50])) })}
                  options={[
                    { value: "even", label: "Even" },
                    { value: "custom", label: "My own" },
                  ]}
                />
              </div>
              {b.mixOn && (
                <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 mt-1">
                  {subjects.filter((s) => !b.picked.length || b.picked.includes(s.name)).map((s) => (
                    <label key={s.name} className="flex items-center gap-3 text-sm">
                      <span className="flex-1 truncate">{s.name}</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={b.mix[s.name] ?? 0}
                        onChange={(e) => set({ mix: { ...b.mix, [s.name]: Number(e.target.value) } })}
                        className="w-28 accent-[hsl(var(--foreground))]"
                        data-testid={`range-subject-${s.name}`}
                      />
                      <span className="font-mono text-xs w-9 text-right" data-testid={`share-${s.name}`}>{shares(b, names).find((x) => x.name === s.name)?.share ?? 0}%</span>
                    </label>
                  ))}
                </div>
              )}
            </Field>}

            {!skillsOn && <Field label={`Subtopics${b.subtopics?.length ? ` · ${b.subtopics.length} selected` : " · all"}`}>
              <input
                data-testid="input-subtopic-filter"
                placeholder="Search subtopics"
                aria-label="Search subtopics"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="h-8 px-2 bg-card border border-input rounded-sm text-sm max-w-xs"
              />
              <div className={cn("flex flex-wrap gap-1.5 overflow-y-auto", everySubtopic ? "max-h-72" : "max-h-40")}>
                {(b.subtopics ?? []).filter((s) => !shownSubtopics.some((x) => x.name === s)).map((s) => (
                  <Chip key={s} on onClick={() => set({ subtopics: toggleIn(b.subtopics, s) })}>
                    {s}
                  </Chip>
                ))}
                {shownSubtopics.map((s) => (
                  <Chip
                    key={s.subject + s.name}
                    testid={`chip-subtopic-${s.name}`}
                    on={!!b.subtopics?.includes(s.name)}
                    onClick={() => set({ subtopics: toggleIn(b.subtopics, s.name) })}
                  >
                    {s.name} <span className="opacity-60">{s.count}</span>
                  </Chip>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground" data-testid="text-subtopics-shown">
                {foundSubtopics.length ? `Showing ${shownSubtopics.length} of ${plural(foundSubtopics.length, "subtopic")}` : "No subtopic matches."}
                {foundSubtopics.length > SOME_SUBTOPICS && (
                  <button type="button" className="underline underline-offset-4 py-1 hover:text-foreground" onClick={() => setEverySubtopic(!everySubtopic)} data-testid="button-all-subtopics">
                    {everySubtopic ? "Show fewer" : "Show all"}
                  </button>
                )}
              </div>
            </Field>}

            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
              <Field label="Format">
                <div className="flex gap-1.5">
                  {(["mc", "short"] as const).map((f) => (
                    <Chip
                      key={f}
                      testid={`chip-format-${f}`}
                      on={!!b.formats?.includes(f)}
                      onClick={() => {
                        const next = toggleIn(b.formats, f);
                        if (next.length) set({ formats: next });
                      }}
                    >
                      {f === "mc" ? "Multiple choice" : "Short answer"}
                    </Chip>
                  ))}
                </div>
              </Field>
              <Field label="Question status">
                <Seg
                  testid="seg-status"
                  value={b.status ?? "any"}
                  onChange={(v) => set({ status: v })}
                  options={[
                    { value: "any", label: "Any" },
                    { value: "unseen", label: "Unseen" },
                    { value: "missed", label: "Missed" },
                    { value: "unanswered", label: "Unanswered" },
                  ]}
                />
              </Field>
              {mayShowText(b.mode) ? (
              <Field label="Presentation">
                <Seg
                  testid="seg-presentation"
                  value={b.presentation}
                  onChange={(v) => set({ presentation: v })}
                  options={[
                    { value: "voice", label: "Voice" },
                    { value: "text", label: "Text" },
                    { value: "both", label: "Both" },
                  ]}
                />
              </Field>
              ) : (
                <Field label="Presentation">
                  <p className="text-xs text-muted-foreground">Listen only. Practice and missed-question review can show the question in writing.</p>
                </Field>
              )}
              <Field label="Answer method">
                <Seg
                  testid="seg-answer-method"
                  value={b.answerMethod}
                  onChange={(v) => set({ answerMethod: v })}
                  options={[
                    { value: "typed", label: "Typed" },
                    { value: "spoken", label: "Spoken" },
                    { value: "judge", label: "Host judges" },
                  ]}
                />
              </Field>
              <Field label="Computer difficulty">
                <Seg
                  testid="seg-difficulty"
                  value={b.difficulty ?? "varsity"}
                  onChange={(v) => set({ difficulty: v })}
                  options={[
                    { value: "rookie", label: "Rookie" },
                    { value: "varsity", label: "Varsity" },
                    { value: "champion", label: "Champion" },
                  ]}
                />
              </Field>
              <Field label="Typing time" hint="Training accommodation. Official answers are immediate.">
                <div className="flex items-center gap-2">
                  <input
                    data-testid="input-answer-seconds"
                    type="number"
                    min={2}
                    max={60}
                    value={b.answerSeconds}
                    onChange={(e) => set({ answerSeconds: Math.max(2, Math.min(60, Number(e.target.value) || 8)) })}
                    className="h-8 w-20 px-2 bg-card border border-input rounded-sm font-mono text-sm"
                  />
                  <span className="text-xs text-muted-foreground">seconds</span>
                </div>
              </Field>
              <Field label="Audio">
                <Seg
                  testid="seg-audio"
                  value={b.audioEnabled ? "on" : "off"}
                  onChange={(v) => set({ audioEnabled: v === "on" })}
                  options={[
                    { value: "on", label: "On" },
                    { value: "off", label: "Off" },
                  ]}
                />
              </Field>
            </div>

            <div>
              <div className="flex items-baseline justify-between mb-2">
                <div className="label-caps">Seats</div>
                <button
                  className="text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => set({ seatRows: defaultSeats(player.nickname, b.mode) })}
                  data-testid="button-reset-seats"
                >
                  Reset
                </button>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                {(["A", "B"] as const).map((team) => (
                  <div key={team} className="border">
                    <div className={cn("px-3 py-2 border-b border-l-4", team === "A" ? "border-l-team-a" : "border-l-team-b")}>
                      <input
                        data-testid={`input-team-${team}-name`}
                        value={team === "A" ? b.teamAName : b.teamBName}
                        onChange={(e) => set(team === "A" ? { teamAName: e.target.value } : { teamBName: e.target.value })}
                        className="w-full bg-transparent font-display font-semibold text-base focus:outline-none"
                      />
                    </div>
                    {b.seatRows
                      .filter((r) => r.code.startsWith(team))
                      .map((r) => {
                        const owner = r.code === "A-C";
                        return (
                          <div key={r.code} className={cn("flex items-center gap-2 px-3 h-10 border-b last:border-b-0 text-sm", !r.on && !owner && "opacity-55")}>
                            <input
                              type="checkbox"
                              checked={owner || r.on}
                              disabled={owner}
                              onChange={(e) => updateSeat(r.code, { on: e.target.checked })}
                              data-testid={`checkbox-seat-${r.code}`}
                              aria-label={`Seat ${r.code}`}
                            />
                            <span className="font-mono text-xs w-9">{r.code}</span>
                            <input
                              value={owner ? player.nickname : r.name}
                              disabled={owner}
                              onChange={(e) => updateSeat(r.code, { name: e.target.value })}
                              className="flex-1 min-w-0 bg-transparent focus:outline-none"
                              data-testid={`input-seat-name-${r.code}`}
                            />
                            {owner ? (
                              <span className="font-mono text-[11px] text-muted-foreground">You</span>
                            ) : (
                              <NativeSelect
                                value={r.type}
                                onChange={(e) => updateSeat(r.code, { type: e.target.value as "human" | "computer" })}
                                className="h-7 text-xs"
                                data-testid={`select-seat-type-${r.code}`}
                              >
                                <option value="human">Human</option>
                                <option value="computer">Computer</option>
                              </NativeSelect>
                            )}
                            {(owner || r.type === "human") && (owner || r.on) && (
                              <kbd className="font-mono text-[11px] border px-1.5 min-w-[2.5rem] text-center">{keyLabel(prefs.keys[r.code])}</kbd>
                            )}
                          </div>
                        );
                      })}
                  </div>
                ))}
              </div>
              <div className="text-[11.5px] text-muted-foreground mt-2">
                Buzzer keys are set in Settings. {SEAT_LABEL["A-C"]} is the profile owner.
              </div>
            </div>


            <div className="flex flex-wrap items-center gap-2">
              <input
                data-testid="input-preset-name"
                placeholder="Name these choices"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                className="h-9 px-2 bg-card border border-input rounded-sm text-sm w-44"
              />
              <Btn
                variant="line"
                data-testid="button-save-preset"
                disabled={!presetName.trim()}
                onClick={() => {
                  savePresets([...presets.filter((p) => p.name !== presetName.trim()), { name: presetName.trim(), b }]);
                  setPresetName("");
                }}
              >
                <Save className="w-3.5 h-3.5" /> Save
              </Btn>
            </div>
          </div>
              )}
            </section>
          </div>

          <div className="border-t bg-muted/40 p-4 sm:p-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex-1 min-w-[220px] text-sm" aria-live="polite" data-testid="text-session-summary">
              <div className="font-medium">
                {official ? "Full match" : plural(b.questionCount ?? 10, unit)} · {places.join(" · ")}
              </div>
              {checking ? (
                <div className="mt-0.5 text-muted-foreground" data-testid="text-checking">Checking…</div>
              ) : preview.isError ? (
                <div className="mt-0.5 text-muted-foreground">
                  Could not check these choices. <button type="button" className="underline underline-offset-4" onClick={() => preview.refetch()}>Try again</button>
                </div>
              ) : nothing ? (
                <div className="text-destructive mt-0.5" data-testid="text-no-match">
                  {b.mode === "review" || b.status === "missed" ? "You have no missed questions here." : "No questions match."} {skillsOn ? "Try another skill or set." : "Try another subject, set or topic."}
                </div>
              ) : (
                found && (
                  <div className="mt-0.5 text-muted-foreground">
                    {!official && found.selected < (b.questionCount ?? 10) ? (
                      <span className="text-foreground" data-testid="text-few-match">
                        Only {plural(found.available, unit)} {found.available === 1 ? "matches" : "match"}, so this will be a short practice. {skillsOn ? "Add a skill or a set for more." : "Add a set, topic or subject for more."}
                      </span>
                    ) : (
                      <>
                        {found.available.toLocaleString()} to choose from.
                        {short.map((s) => ` ${s.name} has only ${s.has} here, so the others fill in.`)}
                        {shortSkills.map((s) => ` ${s.name} has only ${plural(s.tossups + s.bonuses, "question")} here, so the other skills fill in.`)}
                      </>
                    )}
                  </div>
                )
              )}
            </div>
            {!official && (
              <label className="flex items-center gap-2 text-sm">
                How many
                <input
                  data-testid="input-question-count"
                  type="number"
                  min={1}
                  max={100}
                  value={b.questionCount}
                  onChange={(e) => set({ questionCount: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })}
                  className="h-10 w-20 px-2 bg-card border border-input rounded-sm font-mono text-sm"
                />
              </label>
            )}
            <Btn data-testid="button-start-session" disabled={pending || nothing || !names.length} onClick={() => launch(config)} className="h-12 px-8 text-base">
              {pending ? "Starting…" : "Start"} <ArrowRight className="w-4 h-4" />
            </Btn>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel title="Other ways to play">
            <ul>
              {MODES.filter((m) => !["custom", "quick", "review"].includes(m.value)).map((m) => (
                <li key={m.value} className="border-b last:border-b-0">
                  <button
                    data-testid={`button-launch-${m.value}`}
                    disabled={pending}
                    onClick={() => launch(plain(m.value))}
                    className="w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-muted group disabled:opacity-50"
                  >
                    <div className="flex-1">
                      <div className="text-sm font-medium">{m.label}</div>
                      <div className="text-xs text-muted-foreground">{m.desc}</div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Saved presets">
            {presets.length === 0 ? (
              <div className="px-4 py-4 text-sm text-muted-foreground">Save your choices under More options to use them again.</div>
            ) : (
              <ul>
                {presets.map((p, i) => (
                  <li key={p.name + i} className="border-b last:border-b-0 flex items-center">
                    <button
                      data-testid={`button-load-preset-${i}`}
                      disabled={!names.length}
                      onClick={() => setB(fromPreset(p, names, player.nickname))}
                      className="flex-1 text-left px-4 py-2 hover:bg-muted"
                    >
                      <div className="text-sm font-medium">{p.name}</div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {MODE_LABEL[p.b.mode]} · {p.b.questionCount} TU · {mayShowText(p.b.mode) ? p.b.presentation : "voice"}
                      </div>
                    </button>
                    <button
                      data-testid={`button-launch-preset-${i}`}
                      disabled={pending || !names.length}
                      onClick={() => launch(toConfig(fromPreset(p, names, player.nickname), names))}
                      className="w-9 h-9 grid place-items-center text-muted-foreground hover:text-foreground"
                      aria-label="Launch preset"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      data-testid={`button-delete-preset-${i}`}
                      onClick={() => savePresets(presets.filter((_, j) => j !== i))}
                      className="w-9 h-9 grid place-items-center text-muted-foreground hover:text-destructive"
                      aria-label="Delete preset"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Opener({ open, onClick, title, note, testid }: { open: boolean; onClick: () => void; title: string; note?: string; testid: string }) {
  return (
    <button type="button" aria-expanded={open} onClick={onClick} data-testid={testid} className="flex items-center gap-2 text-left min-h-8 justify-self-start hover:underline underline-offset-4">
      <ChevronDown className={cn("w-4 h-4 transition-transform", !open && "-rotate-90")} />
      <span className="text-sm font-semibold">{title}</span>
      {note && <span className="text-sm text-muted-foreground">{note}</span>}
    </button>
  );
}
