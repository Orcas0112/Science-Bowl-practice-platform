import { useMemo, useState } from "react";
import { ArrowRight, Save, Trash2, Users } from "lucide-react";
import { Link } from "wouter";
import { useGetBankSummary, type MatchConfig, type MatchConfigMode } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { Btn, Chip, Field, NativeSelect, Panel, Seg, ErrorRow } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { useLaunch } from "@/lib/use-launch";
import { MODES, MODE_LABEL, defaultConfig, defaultSeats, toSeats, type SeatRow } from "@/lib/match-config";
import { SEAT_LABEL, keyLabel, usePrefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";

type Builder = ReturnType<typeof defaultConfig> & { mixOn: boolean; mix: Record<string, number> };
interface Preset {
  name: string;
  b: Builder;
}
const PRESET_KEY = "sb.presets";

function loadPresets(): Preset[] {
  try {
    return JSON.parse(localStorage.getItem(PRESET_KEY) || "[]") as Preset[];
  } catch {
    return [];
  }
}

function toConfig(b: Builder): MatchConfig {
  const { seatRows, mixOn, mix, ...rest } = b;
  const cfg: MatchConfig = { ...rest, seats: toSeats(seatRows) };
  if (mixOn) cfg.subjects = Object.entries(mix).filter(([, p]) => p > 0).map(([name, percent]) => ({ name, percent }));
  else delete cfg.subjects;
  if (!cfg.subtopics?.length) delete cfg.subtopics;
  if (!cfg.sets?.length) delete cfg.sets;
  if (!cfg.rounds?.length) delete cfg.rounds;
  return cfg;
}

export default function PlayPage() {
  const { player } = usePlayer();
  const prefs = usePrefs();
  const summary = useGetBankSummary();
  const { launch, pending } = useLaunch();
  const [b, setB] = useState<Builder>(() => ({ ...defaultConfig("custom", player.nickname), mixOn: false, mix: {} }));
  const [presets, setPresets] = useState<Preset[]>(loadPresets);
  const [presetName, setPresetName] = useState("");
  const [topicFilter, setTopicFilter] = useState("");

  const set = (patch: Partial<Builder>) => setB((x) => ({ ...x, ...patch }));
  const setMode = (mode: MatchConfigMode) =>
    setB((x) => ({ ...defaultConfig(mode, player.nickname), mixOn: x.mixOn, mix: x.mix, subtopics: x.subtopics, sets: x.sets, rounds: x.rounds }));

  const subjects = summary.data?.subjects ?? [];
  const mixTotal = Object.values(b.mix).reduce((a, c) => a + c, 0);
  const allSubtopics = useMemo(
    () =>
      subjects.flatMap((s) => s.topics.flatMap((t) => t.subtopics.map((st) => ({ subject: s.name, name: st.name, count: st.count })))),
    [subjects],
  );
  const shownSubtopics = allSubtopics.filter((s) => (s.name + s.subject).toLowerCase().includes(topicFilter.toLowerCase())).slice(0, 60);

  const toggleIn = <T,>(arr: T[] | undefined, v: T) => (arr?.includes(v) ? arr.filter((x) => x !== v) : [...(arr ?? []), v]);
  const savePresets = (p: Preset[]) => {
    setPresets(p);
    localStorage.setItem(PRESET_KEY, JSON.stringify(p));
  };
  const updateSeat = (code: string, patch: Partial<SeatRow>) =>
    set({ seatRows: b.seatRows.map((r) => (r.code === code ? { ...r, ...patch } : r)) });

  const mixInvalid = b.mixOn && mixTotal !== 100;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <PageHeader title="Play" meta={`${player.nickname} · Level ${player.level} · ${player.xp} XP`} />
      <div className="grid lg:grid-cols-[300px_1fr] gap-6">
        <div className="space-y-6">
          <Link
            href="/multiplayer"
            data-testid="link-play-multiplayer"
            className="block border border-l-4 border-l-team-a bg-card px-4 py-3.5 hover:bg-muted group"
          >
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5 text-team-a" />
              <div className="flex-1">
                <div className="font-display font-semibold">Multiplayer room</div>
                <div className="text-xs text-muted-foreground">Play live against friends on their own devices. Create a room or join with a code.</div>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />
            </div>
          </Link>
          <Panel title="Quick launch">
            <ul>
              {MODES.filter((m) => m.value !== "custom").map((m) => (
                <li key={m.value} className="border-b last:border-b-0">
                  <button
                    data-testid={`button-launch-${m.value}`}
                    disabled={pending}
                    onClick={() => launch(toConfig({ ...defaultConfig(m.value, player.nickname), mixOn: false, mix: {} }))}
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
              <div className="px-4 py-4 text-sm text-muted-foreground">Save a session configuration to reuse it.</div>
            ) : (
              <ul>
                {presets.map((p, i) => (
                  <li key={p.name + i} className="border-b last:border-b-0 flex items-center">
                    <button
                      data-testid={`button-load-preset-${i}`}
                      onClick={() => setB(p.b)}
                      className="flex-1 text-left px-4 py-2 hover:bg-muted"
                    >
                      <div className="text-sm font-medium">{p.name}</div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {MODE_LABEL[p.b.mode]} · {p.b.questionCount} TU · {p.b.mode === "custom" ? p.b.presentation : "voice"}
                      </div>
                    </button>
                    <button
                      data-testid={`button-launch-preset-${i}`}
                      onClick={() => launch(toConfig(p.b))}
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

        <Panel title="Session builder" action={<span className="font-mono text-[11px] text-muted-foreground">{summary.data ? `${summary.data.total} questions in bank` : ""}</span>}>
          <div className="p-4 grid gap-6">
            <div className="grid sm:grid-cols-[1fr_auto] gap-4">
              <Field label="Mode">
                <NativeSelect data-testid="select-mode" value={b.mode} onChange={(e) => setMode(e.target.value as MatchConfigMode)}>
                  {MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Toss-ups">
                <input
                  data-testid="input-question-count"
                  type="number"
                  min={1}
                  max={100}
                  value={b.questionCount}
                  onChange={(e) => set({ questionCount: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })}
                  className="h-8 w-24 px-2 bg-card border border-input rounded-sm font-mono text-sm"
                />
              </Field>
            </div>

            <div className="grid gap-2">
              <div className="flex items-center gap-3">
                <div className="label-caps">Subjects</div>
                <Seg
                  testid="seg-mix"
                  value={b.mixOn ? "custom" : "even"}
                  onChange={(v) => {
                    if (v === "custom" && !Object.keys(b.mix).length && subjects.length) {
                      const even = Math.floor(100 / subjects.length);
                      const mix: Record<string, number> = {};
                      subjects.forEach((s, i) => (mix[s.name] = i === 0 ? 100 - even * (subjects.length - 1) : even));
                      set({ mixOn: true, mix });
                    } else set({ mixOn: v === "custom" });
                  }}
                  options={[
                    { value: "even", label: "Bank mix" },
                    { value: "custom", label: "Custom %" },
                  ]}
                />
                {b.mixOn && (
                  <span className={cn("font-mono text-xs", mixInvalid ? "text-destructive" : "text-muted-foreground")}>
                    total {mixTotal}%
                  </span>
                )}
              </div>
              {summary.isLoading ? (
                <Skeleton className="h-16" />
              ) : summary.isError ? (
                <ErrorRow onRetry={() => summary.refetch()} what="subjects" />
              ) : (
                b.mixOn && (
                  <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
                    {subjects.map((s) => (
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
                        <span className="font-mono text-xs w-9 text-right">{b.mix[s.name] ?? 0}%</span>
                      </label>
                    ))}
                  </div>
                )
              )}
            </div>

            <Field label={`Subtopics${b.subtopics?.length ? ` · ${b.subtopics.length} selected` : " · all"}`}>
              <input
                data-testid="input-subtopic-filter"
                placeholder="Filter subtopics"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="h-8 px-2 bg-card border border-input rounded-sm text-sm max-w-xs"
              />
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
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
            </Field>

            <div className="grid sm:grid-cols-2 gap-6">
              <Field label="Sets">
                <div className="flex flex-wrap gap-1.5">
                  {(summary.data?.sets ?? []).map((s) => (
                    <Chip key={s} testid={`chip-set-${s}`} on={!!b.sets?.includes(s)} onClick={() => set({ sets: toggleIn(b.sets, s) })}>
                      Set {s}
                    </Chip>
                  ))}
                </div>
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
            </div>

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
              {b.mode === "custom" ? (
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
                  <p className="text-xs text-muted-foreground">Listen only. Written questions are a Custom practice option.</p>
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

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t">
              <Btn data-testid="button-start-session" disabled={pending || mixInvalid} onClick={() => launch(toConfig(b))} className="h-10 px-5">
                {pending ? "Starting…" : "Start session"} <ArrowRight className="w-4 h-4" />
              </Btn>
              <div className="flex items-center gap-2 ml-auto">
                <input
                  data-testid="input-preset-name"
                  placeholder="Preset name"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  className="h-9 px-2 bg-card border border-input rounded-sm text-sm w-40"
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
          </div>
        </Panel>
      </div>
    </div>
  );
}
