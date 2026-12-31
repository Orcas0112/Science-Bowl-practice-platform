import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft, Copy, Crown, Mic, Share2, Volume2, VolumeX, WifiOff } from "lucide-react";
import {
  isRefusal,
  useGetBankSummary,
  useJoinRoom,
  useListVoices,
  useRoomAction,
  useSyncRoom,
  type Room,
  type RoomAction,
  type RoomSettings,
} from "@workspace/api-client-react";
import { Shell } from "@/components/shell";
import { SymbolBar } from "@/components/symbol-bar";
import { FlairBadge } from "@/components/flair";
import { NameFrame, NameWithTitle } from "@/components/name-frame";
import { Btn, Chip, Field, NativeSelect, Panel, Seg } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { SEAT_CODES } from "@/lib/prefs";
import { follow, serverClock, type ServerClock } from "@/lib/follow";
import { playClip, stopSpeech, unlockAudio, withVoice } from "@/lib/speech";
import { playBuzzer } from "@/lib/buzzers";
import { Unlocks } from "@/components/rewards";
import { JudgeReason } from "@/components/judge-reason";
import { MatchReview, QuestionReplay } from "@/components/question-review";
import { resultTitle } from "@/lib/result";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { apiErrorMessage } from "@/pages/multiplayer";

type ActionInput = Omit<RoomAction, "playerId">;
type Act = (a: ActionInput) => void;

const PHASE_LABEL: Record<string, string> = {
  ready: "Get ready",
  tossup: "Toss-up",
  recognized: "Recognized",
  judging: "Judging",
  bonus: "Bonus",
  result: "Result",
  halftime: "Halftime",
  finished: "Final",
};

function seatName(code: string) {
  const [t, s] = code.split("-");
  return `${t} ${s === "C" ? "Captain" : s}`;
}

/* ------------------------------------------------------------------ */

const LEFT = "You left this room.";

export default function MultiplayerRoomPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? "").toUpperCase();
  const { playerId, player } = usePlayer();
  const { toast } = useToast();
  const [room, setRoom] = useState<Room | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [streamDown, setStreamDown] = useState(false);
  const versionRef = useRef(-1);
  const [clock] = useState(() => serverClock());

  const join = useJoinRoom();
  const sync = useSyncRoom();
  const action = useRoomAction();
  const joinRef = useRef(join.mutate);
  joinRef.current = join.mutate;
  const syncRef = useRef(sync.mutateAsync);
  syncRef.current = sync.mutateAsync;
  const actionRef = useRef(action.mutate);
  actionRef.current = action.mutate;

  const apply = useCallback((r: Room) => {
    clock.heard(r.serverNow);
    if (r.version < versionRef.current) return;
    versionRef.current = r.version;
    setRoom(r);
  }, [clock]);

  const doJoin = useCallback(() => {
    setJoinError(null);
    joinRef.current(
      { code, data: { playerId } },
      { onSuccess: apply, onError: (e) => setJoinError(apiErrorMessage(e)) },
    );
  }, [code, playerId, apply]);

  useEffect(() => {
    versionRef.current = -1;
    doJoin();
  }, [doJoin]);

  const joined = !!room;
  // Joining again refreshes how you look and sound to the others, so a reward used here shows at once.
  const look = JSON.stringify([player.flair?.id, player.frame?.id, player.banner, player.buzzer, player.nameStyle]);
  const sentLook = useRef(look);
  useEffect(() => {
    if (sentLook.current === look) return;
    sentLook.current = look;
    doJoin();
  }, [look, doJoin]);
  useEffect(() => {
    if (!joined) return;
    const line = follow(`/api/rooms/${code}/events?playerId=${encodeURIComponent(playerId)}`, {
      message: (data) => {
        try {
          apply(JSON.parse(data) as Room);
        } catch {
          /* ignore malformed frame */
        }
      },
      ping: (serverNow) => clock.heard(serverNow),
      down: setStreamDown,
    });
    const t = window.setInterval(line.check, 1000);
    // A phone that was locked finds out at once, not a second later.
    document.addEventListener("visibilitychange", line.check);
    window.addEventListener("online", line.check);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", line.check);
      window.removeEventListener("online", line.check);
      line.close();
    };
  }, [joined, code, playerId, apply, clock]);

  useEffect(() => {
    if (!streamDown) return;
    let pausedUntil = 0, asking = false, over = false;
    const ask = () => {
      if (asking || Date.now() < pausedUntil) return;
      asking = true;
      syncRef.current({ code, data: { playerId } }).then((r) => { if (!over) apply(r); }).catch((e: { status?: number; headers?: Headers }) => {
        if (over) return;
        // Our server asked for a pause: say so, and wait as long as it said.
        if (isRefusal(e)) {
          pausedUntil = Date.now() + 1000 * (Number(e.headers?.get("retry-after")) || 30);
          return void toast({ title: "Not connected", description: apiErrorMessage(e) });
        }
        if (e.status !== 403) return;
        // Left in another tab. Joining again is up to the player.
        setRoom(null);
        setStreamDown(false);
        setJoinError(LEFT);
      }).finally(() => { asking = false; });
    };
    ask();
    const t = window.setInterval(ask, 2000);
    return () => {
      over = true;
      clearInterval(t);
    };
  }, [streamDown, code, playerId, apply, toast]);

  useEffect(() => () => stopSpeech(), []);

  const act: Act = useCallback(
    (a) => {
      actionRef.current(
        { code, data: { ...a, playerId } },
        {
          onSuccess: apply,
          onError: (e) => toast({ title: apiErrorMessage(e), variant: "destructive" }),
        },
      );
    },
    [code, playerId, apply, toast],
  );

  if (!room) {
    return (
      <Shell>
        <div className="max-w-5xl mx-auto px-4 py-8">
          {joinError ? (
            <Panel title={`Room ${code}`}>
              <div className="p-6 grid gap-3 text-sm">
                <div className="text-destructive" data-testid="text-join-error">{joinError}</div>
                <div className="flex gap-2">
                  <Btn data-testid="button-retry-join" onClick={doJoin}>{joinError === LEFT ? "Join again" : "Try again"}</Btn>
                  <Link href="/multiplayer" className="inline-flex items-center h-9 px-3.5 border border-input rounded-sm text-[13.5px] hover:bg-muted">
                    Back to Multiplayer
                  </Link>
                </div>
              </div>
            </Panel>
          ) : (
            <div className="grid gap-4">
              <Skeleton className="h-24" />
              <div className="grid md:grid-cols-2 gap-4">
                <Skeleton className="h-64" />
                <Skeleton className="h-64" />
              </div>
            </div>
          )}
        </div>
      </Shell>
    );
  }

  const playing = room.status !== "lobby" && !!room.match;
  if (playing) return <LiveMatch room={room} act={act} clock={clock} streamDown={streamDown} />;
  return (
    <Shell>
      <Lobby room={room} act={act} streamDown={streamDown} />
    </Shell>
  );
}

function StreamBanner({ down }: { down: boolean }) {
  if (!down) return null;
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 text-xs font-mono border border-destructive/40 text-destructive bg-destructive/5" data-testid="status-reconnecting">
      <WifiOff className="w-3.5 h-3.5" /> Connection lost. Reconnecting…
    </div>
  );
}

/* ------------------------------- Lobby ------------------------------ */

function Lobby({ room, act, streamDown }: { room: Room; act: Act; streamDown: boolean }) {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const you = room.you;
  const me = room.members.find((m) => m.id === you.memberId);
  const invite = `${window.location.origin}${import.meta.env.BASE_URL}multiplayer?code=${room.code}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite);
      toast({ title: "Invite link copied" });
    } catch {
      toast({ title: "Copy failed", description: invite });
    }
  };
  const share = () => {
    void navigator.share?.({ title: "Science Bowl Arena", text: `Join my Science Bowl room: ${room.code}`, url: invite }).catch(() => {});
  };
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 grid gap-6">
      <StreamBanner down={streamDown} />
      <div className="flex flex-wrap items-end gap-6 justify-between border-b pb-6">
        <div>
          <div className="label-caps">Room code</div>
          <div className="font-mono text-5xl sm:text-6xl font-semibold tracking-[0.2em]" data-testid="text-room-code">{room.code}</div>
          <div className="text-sm text-muted-foreground mt-1">
            {room.members.length} {room.members.length === 1 ? "member" : "members"} · {you.isHost ? "You are the host" : "Waiting for the host"}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="line" data-testid="button-copy-invite" onClick={copy}>
            <Copy className="w-3.5 h-3.5" /> Invite friends
          </Btn>
          {canShare && (
            <Btn variant="line" data-testid="button-share-invite" onClick={share}>
              <Share2 className="w-3.5 h-3.5" /> Share
            </Btn>
          )}
          <Btn
            variant="danger"
            data-testid="button-leave-room"
            onClick={() => {
              act({ type: "leave" });
              navigate("/multiplayer");
            }}
          >
            Leave
          </Btn>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_360px] gap-6">
        <div className="grid gap-6 content-start">
          <div className="grid md:grid-cols-2 gap-4">
            {(["A", "B"] as const).map((team) => (
              <TeamSeats key={team} team={team} room={room} act={act} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 border p-4 bg-card">
            <Btn
              variant={me?.ready ? "line" : "solid"}
              className="h-11 px-5"
              data-testid="button-ready"
              onClick={() => {
                unlockAudio();
                act({ type: "ready", ready: !me?.ready });
              }}
            >
              {me?.ready ? "Not ready" : "I'm ready"}
            </Btn>
            {you.isHost && (
              <Btn
                className="h-11 px-5"
                data-testid="button-start-match"
                disabled={!!room.startBlocker}
                onClick={() => {
                  unlockAudio();
                  act({ type: "start" });
                }}
              >
                Start match
              </Btn>
            )}
            <div className="text-xs text-muted-foreground flex-1 min-w-[200px]">
              {room.startBlocker ? <span className="text-destructive" data-testid="text-start-blocker">{room.startBlocker}</span> : "Ready to start."}
              <div className="flex items-center gap-1.5 mt-1">
                <Volume2 className="w-3 h-3" /> Pressing Ready enables moderator sound on this device.
              </div>
            </div>
          </div>
          <SettingsPanel room={room} act={act} />
        </div>
        <Members room={room} act={act} />
      </div>
    </div>
  );
}

function TeamSeats({ team, room, act }: { team: "A" | "B"; room: Room; act: Act }) {
  const name = team === "A" ? room.settings.teamAName : room.settings.teamBName;
  return (
    <div className="border bg-card">
      <div className={cn("px-3 h-10 flex items-center border-b border-l-4 font-display font-semibold", team === "A" ? "border-l-team-a" : "border-l-team-b")}>
        {name || `Team ${team}`}
      </div>
      {SEAT_CODES.filter((c) => c.startsWith(team)).map((c) => {
        const m = room.members.find((x) => x.seat === c);
        const mine = room.you.seat === c;
        return (
          <button
            key={c}
            type="button"
            data-testid={`button-seat-${c}`}
            disabled={!!m}
            onClick={() => {
              unlockAudio();
              act({ type: "seat", seat: c });
            }}
            className={cn(
              "w-full flex items-center gap-3 px-3 h-11 border-b last:border-b-0 text-sm text-left",
              m ? "cursor-default" : "hover:bg-muted",
              mine && "bg-muted",
            )}
          >
            <span className="font-mono text-xs w-9 text-muted-foreground">{c}</span>
            {c.endsWith("C") && <Crown className="w-3.5 h-3.5 text-muted-foreground" />}
            {m ? (
              <>
                <span className="flex-1 min-w-0 flex"><NameFrame frame={m.frame} banner={m.banner} nameStyle={m.nameStyle} className="font-medium">{m.nickname}{mine && " (you)"}</NameFrame></span>
                <FlairBadge flair={m.flair} />
                <span className={cn("font-mono text-[11px]", m.ready ? "text-team-a" : "text-muted-foreground")}>{m.ready ? "READY" : "not ready"}</span>
              </>
            ) : (
              <span className="flex-1 text-muted-foreground italic">
                {room.settings.fillBots ? "Computer player · take seat" : "Empty · take seat"}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Members({ room, act }: { room: Room; act: Act }) {
  return (
    <Panel title="Members" className="content-start self-start">
      <ul>
        {room.members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 px-4 py-2.5 border-b last:border-b-0" data-testid={`row-member-${m.id}`}>
            <span className="w-8 h-8 grid place-items-center font-display font-semibold text-xs bg-muted">{m.initials}</span>
            <FlairBadge flair={m.flair} className="w-8 h-8" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium min-w-0 max-w-64">
                <NameWithTitle frame={m.frame} banner={m.banner} nameStyle={m.nameStyle} flair={m.flair}>{m.nickname}</NameWithTitle>
              </div>
              <div className="text-[11px] font-mono text-muted-foreground">
                {m.id === room.you.memberId ? "YOU · " : ""}
                {m.isHost ? "HOST · " : ""}
                {m.seat ? seatName(m.seat) : m.role}
                {m.ready ? " · ready" : ""}
              </div>
            </div>
            {room.you.isHost && (
              <NativeSelect
                aria-label={`Move ${m.nickname}`}
                data-testid={`select-move-${m.id}`}
                value={m.seat ?? ""}
                onChange={(e) => act({ type: "seat", memberId: m.id, seat: e.target.value })}
                className="h-7 text-xs w-24"
              >
                <option value="">No seat</option>
                {SEAT_CODES.map((c) => (
                  <option key={c} value={c} disabled={room.members.some((x) => x.seat === c && x.id !== m.id)}>
                    {c}
                  </option>
                ))}
              </NativeSelect>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Whether the topic has enough toss-ups for this match. */
function topicNote(n: number, s: RoomSettings) {
  const all = `It has ${n} ${n === 1 ? "toss-up" : "toss-ups"}`;
  if (s.format !== "friendly") return n < 60 ? `${all}, so the match can end before the clock does.` : `${all}.`;
  return n < s.questionCount ? `${all}, fewer than the ${s.questionCount} you asked for, so the match ends after ${n}.` : `${all}.`;
}

function SettingsPanel({ room, act }: { room: Room; act: Act }) {
  const s = room.settings;
  const host = room.you.isHost;
  const summary = useGetBankSummary();
  const voices = useListVoices();
  const [names, setNames] = useState({ A: s.teamAName, B: s.teamBName });
  useEffect(() => setNames({ A: s.teamAName, B: s.teamBName }), [s.teamAName, s.teamBName]);
  const update = (patch: Partial<RoomSettings>) => act({ type: "settings", settings: { ...s, ...patch } });
  const subjects = summary.data?.subjects.map((x) => x.name) ?? [];
  const voiceList = voices.data ?? [];
  const selVoice = voiceList.find((v) => v.id === s.voice);

  if (!host) {
    const rows: [string, string][] = [
      ["Format", s.format + (s.format === "friendly" ? ` · ${s.questionCount} toss-ups` : "")],
      ["Subjects", s.subjects.length ? s.subjects.join(", ") : "All six"],
      ...(s.topic ? [["Topic", s.topic] as [string, string]] : []),
      ["Answers", `${s.answerMethod} · ${s.answerSeconds}s`],
      ["Computer players", s.fillBots ? `fill empty seats · ${s.difficulty}` : "off"],
      ["Moderator", s.moderator === "human" ? "Host moderates" : "Automatic"],
      ["Voice", `${selVoice?.name ?? s.voice} · ${s.speed.toFixed(2)}x`],
    ];
    return (
      <Panel title="Match settings" action={<span className="text-[11px] font-mono text-muted-foreground">set by host</span>}>
        <dl className="grid sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="px-4 py-2.5 border-b">
              <dt className="label-caps">{k}</dt>
              <dd className="text-sm capitalize-first">{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    );
  }

  return (
    <Panel title="Match settings">
      <div className="p-4 grid gap-5">
        <div className="grid sm:grid-cols-2 gap-5">
          <Field label="Format">
            <Seg
              testid="seg-room-format"
              value={s.format}
              onChange={(v) => update({ format: v })}
              options={[
                { value: "friendly", label: "Friendly" },
                { value: "regional", label: "Regional" },
                { value: "national", label: "National" },
              ]}
            />
          </Field>
          {s.format === "friendly" && (
            <Field label="Toss-ups">
              <input
                type="number"
                min={1}
                max={40}
                data-testid="input-room-question-count"
                defaultValue={s.questionCount}
                key={s.questionCount}
                onBlur={(e) => {
                  const n = Math.max(1, Math.min(40, Number(e.target.value) || s.questionCount));
                  if (n !== s.questionCount) update({ questionCount: n });
                }}
                className="h-8 w-24 px-2 bg-card border border-input rounded-sm font-mono text-sm"
              />
            </Field>
          )}
        </div>
        {s.topic && (
          <div className="border p-4 grid gap-3 justify-items-start" data-testid="panel-room-topic">
            <div>
              <h3 className="font-medium">Topic: {s.topic}</h3>
              <p className="text-sm text-muted-foreground">
                {topicNote(room.topicTossups ?? 0, s)} Bonuses stay on the topic too, so some toss-ups have none.
              </p>
            </div>
            <Btn variant="line" onClick={() => update({ topic: undefined })} data-testid="button-widen-room">Use all of {s.subjects[0]}</Btn>
          </div>
        )}
        <Field label={`Subjects · ${s.subjects.length ? s.subjects.length + " selected" : "all six"}`}>
          <div className="flex flex-wrap gap-1.5">
            {subjects.map((n) => (
              <Chip
                key={n}
                testid={`chip-room-subject-${n}`}
                on={s.subjects.includes(n)}
                onClick={() => update({ subjects: s.subjects.includes(n) ? s.subjects.filter((x) => x !== n) : [...s.subjects, n] })}
              >
                {n}
              </Chip>
            ))}
          </div>
        </Field>
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
          <Field label="Answer method">
            <Seg
              testid="seg-room-answer"
              value={s.answerMethod}
              onChange={(v) => update({ answerMethod: v })}
              options={[
                { value: "typed", label: "Typed" },
                { value: "spoken", label: "Spoken" },
              ]}
            />
          </Field>
          <Field label="Answer time">
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={3}
                max={30}
                data-testid="input-room-answer-seconds"
                defaultValue={s.answerSeconds}
                key={s.answerSeconds}
                onBlur={(e) => {
                  const n = Math.max(3, Math.min(30, Number(e.target.value) || s.answerSeconds));
                  if (n !== s.answerSeconds) update({ answerSeconds: n });
                }}
                className="h-8 w-20 px-2 bg-card border border-input rounded-sm font-mono text-sm"
              />
              <span className="text-xs text-muted-foreground">seconds</span>
            </div>
          </Field>
          <Field label="Moderator" hint={s.moderator === "human" ? "You will not play; you see each question privately and rule on answers." : undefined}>
            <Seg
              testid="seg-room-moderator"
              value={s.moderator}
              onChange={(v) => update({ moderator: v })}
              options={[
                { value: "auto", label: "Automatic" },
                { value: "human", label: "Host" },
              ]}
            />
          </Field>
          <Field label="Computer players">
            <Seg
              testid="seg-room-bots"
              value={s.fillBots ? "on" : "off"}
              onChange={(v) => update({ fillBots: v === "on" })}
              options={[
                { value: "on", label: "Fill seats" },
                { value: "off", label: "Off" },
              ]}
            />
          </Field>
          <Field label="Computer difficulty">
            <Seg
              testid="seg-room-difficulty"
              value={s.difficulty}
              onChange={(v) => update({ difficulty: v })}
              options={[
                { value: "rookie", label: "Rookie" },
                { value: "varsity", label: "Varsity" },
                { value: "champion", label: "Champion" },
              ]}
            />
          </Field>
          <Field label={`Reading speed · ${s.speed.toFixed(2)}x`}>
            <input
              type="range"
              min={0.7}
              max={1.4}
              step={0.05}
              defaultValue={s.speed}
              key={s.speed}
              data-testid="range-room-speed"
              onMouseUp={(e) => update({ speed: Number((e.target as HTMLInputElement).value) })}
              onTouchEnd={(e) => update({ speed: Number((e.target as HTMLInputElement).value) })}
              onKeyUp={(e) => update({ speed: Number((e.target as HTMLInputElement).value) })}
              className="accent-[hsl(var(--foreground))]"
            />
          </Field>
        </div>
        <div className="grid sm:grid-cols-2 gap-5">
          {(["A", "B"] as const).map((t) => (
            <Field key={t} label={`Team ${t} name`}>
              <input
                data-testid={`input-room-team-${t}`}
                value={names[t]}
                maxLength={32}
                onChange={(e) => setNames((n) => ({ ...n, [t]: e.target.value }))}
                onBlur={() => {
                  const v = names[t].trim() || `Team ${t}`;
                  if (v !== (t === "A" ? s.teamAName : s.teamBName)) update(t === "A" ? { teamAName: v } : { teamBName: v });
                }}
                className={cn("h-8 px-2 bg-card border border-input border-l-4 rounded-sm text-sm", t === "A" ? "border-l-team-a" : "border-l-team-b")}
              />
            </Field>
          ))}
        </div>
        <Field label="Moderator voice">
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect data-testid="select-room-voice" value={s.voice} onChange={(e) => update({ voice: e.target.value })} className="min-w-[200px]">
              {!selVoice && <option value={s.voice}>{s.voice || "Default"}</option>}
              {voiceList.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </NativeSelect>
            <Btn variant="line" data-testid="button-preview-voice" disabled={!selVoice} onClick={() => selVoice && playClip(selVoice.previewUrl)}>
              <Volume2 className="w-3.5 h-3.5" /> Preview
            </Btn>
            {selVoice && <span className="text-xs text-muted-foreground">{selVoice.description}</span>}
          </div>
        </Field>
      </div>
    </Panel>
  );
}

/* ----------------------------- Live match ---------------------------- */

function useServerNow(clock: ServerClock) {
  const [now, setNow] = useState(() => clock.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(clock.now()), 100);
    return () => clearInterval(t);
  }, [clock]);
  return now;
}

type AudioState = "idle" | "playing" | "blocked" | "error";

function useRoomAudio(room: Room, clock: ServerClock) {
  const [state, setState] = useState<AudioState>("idle");
  const clip = room.clip;
  const clipKey = clip ? `${clip.url}|${clip.startAt}` : "";
  const clipRef = useRef(clip);
  clipRef.current = clip;
  const run = useRef(0);

  /** Loads the clip at once, so that it is there when its time comes. A failed one is tried again a few times before asking the listener. */
  const start = useCallback(async () => {
    const mine = ++run.current;
    const c = clipRef.current;
    if (!c) return;
    /** Seconds of the clip the room has heard by now. Below zero, it has not begun. */
    const live = () => ((clock.now() - c.startAt) / 1000) * c.rate;
    const joining = live() > 1;
    for (let tries = 1; ; tries++) {
      const result = await playClip(c.url, { rate: c.rate, live, joining, onPlaying: () => mine === run.current && setState("playing") }).done;
      if (mine !== run.current) return;
      if (result !== "error" || tries > 4) return setState(result === "ok" ? "idle" : result);
      await new Promise((resolve) => window.setTimeout(resolve, 1000 * tries));
      if (mine !== run.current) return;
    }
  }, [clock]);

  useEffect(() => {
    stopSpeech();
    setState((s) => (s === "blocked" && clipKey ? s : "idle"));
    if (!clipKey) return;
    void start();
    return () => {
      run.current++;
      stopSpeech();
    };
  }, [clipKey, start]);

  const dl = room.deadline;
  const bonusKey = dl && dl.label === "Bonus" ? dl.at : 0;
  useEffect(() => {
    if (!bonusKey) return;
    const delay = bonusKey - 5000 - clock.now();
    if (delay < -500) return;
    const t = window.setTimeout(() => {
      if (!clipRef.current) playClip(withVoice("/api/voices/phrase/five-seconds"));
    }, Math.max(0, delay));
    return () => clearTimeout(t);
  }, [bonusKey, clock]);

  return { state, retry: () => void start(), speaking: !!clip && state === "playing" };
}

function LiveMatch({ room, act, clock, streamDown }: { room: Room; act: Act; clock: ServerClock; streamDown: boolean }) {
  const m = room.match!;
  const you = room.you;
  const { player } = usePlayer();
  const now = useServerNow(clock);
  const audio = useRoomAudio(room, clock);
  const mySeat = you.seat;
  const myTeam = mySeat?.[0] ?? null;
  // Same rule as the server: open while the question is being read and during the five-second window, not while its title is announced.
  const buzzersOpen =
    room.deadline?.label === "Buzz window" || (!!room.clip && room.clip.url.includes("/audio/question") && now >= room.clip.startAt);
  // Whoever saw the official answer to rule on it may not buzz on that question. The server refuses it too.
  const iReviewed = !!mySeat && room.reviewer?.seat === mySeat;
  const canBuzz = !!mySeat && m.phase === "tossup" && buzzersOpen && !!myTeam && m.eligibleTeams.includes(myTeam) && !iReviewed;
  const mayAnswer = !!mySeat && (m.phase === "recognized" || m.phase === "bonus") && m.recognizedSeat === mySeat;
  const finished = room.status === "finished" || m.phase === "finished";

  const buzz = useCallback(() => {
    if (!canBuzz) return;
    unlockAudio();
    playBuzzer(player.buzzer);
    act({ type: "buzz" });
  }, [canBuzz, act, player.buzzer]);

  // Everyone hears the buzzer of whoever was recognized. Your own already sounded when you pressed.
  const buzzed = m.phase === "recognized" ? m.recognizedSeat : null;
  const buzzer = buzzed && buzzed !== mySeat ? memberAt(room, buzzed)?.buzzer : null;
  const joinedDuring = useRef(buzzed && m.questionNumber);
  useEffect(() => {
    if (joinedDuring.current !== m.questionNumber) playBuzzer(buzzer);
  }, [buzzed, m.questionNumber]); // eslint-disable-line react-hooks/exhaustive-deps

  const actRef = useRef(act);
  actRef.current = act;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      // Between questions, a focused button keeps its own Space. It keeps Enter only where the buttons are about the result.
      if (tag === "BUTTON" && (m.phase === "finished" || (m.phase === "result" && (e.key !== "Enter" || (e.target as HTMLElement).closest('[role="dialog"], [data-testid="panel-result"]'))))) return;
      if (e.code === "Space") {
        e.preventDefault();
        buzz();
      } else if (e.key === "Enter" && m.phase === "result" && you.isHost) {
        e.preventDefault();
        actRef.current({ type: "next" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [buzz, m.phase, you.isHost]);

  const recognizedName = m.recognizedSeat ? m.seats.find((s) => s.code === m.recognizedSeat)?.name ?? m.recognizedSeat : null;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <header className="border-b bg-sidebar">
        <div className="max-w-7xl mx-auto px-4 h-12 flex items-center gap-4">
          <span className="font-mono text-sm tracking-[0.2em]" data-testid="text-live-room-code">{room.code}</span>
          <span className="label-caps hidden sm:inline">
            {m.tiebreaker ? "Tiebreaker" : `Half ${m.half}`} · Q {m.questionNumber}/{m.totalQuestions}
          </span>
          <div className="flex-1" />
          <SpeakingIndicator speaking={audio.speaking} />
          <span className="text-xs font-mono text-muted-foreground">{mySeat ? seatName(mySeat) : you.role}</span>
        </div>
      </header>
      <Scoreboard room={room} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5 grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-5 content-start">
          <StreamBanner down={streamDown} />
          {audio.state === "blocked" && (
            <Btn className="h-12 text-base" data-testid="button-enable-sound" onClick={() => { unlockAudio(); audio.retry(); }}>
              <Volume2 className="w-4 h-4" /> Tap to enable sound
            </Btn>
          )}
          {audio.state === "error" && (
            <div className="flex items-center gap-3 border border-destructive/40 px-3 py-2 text-sm">
              <VolumeX className="w-4 h-4 text-destructive" />
              <span className="flex-1">Moderator audio unavailable</span>
              <Btn variant="line" data-testid="button-retry-audio" onClick={audio.retry}>Retry</Btn>
            </div>
          )}

          {finished ? (
            <FinishedCard room={room} act={act} />
          ) : m.phase === "halftime" ? (
            <Panel title="Halftime">
              <div className="p-8 text-center grid gap-3">
                <div className="font-display text-3xl font-semibold">Halftime</div>
                <div className="text-sm text-muted-foreground">{m.announcement || "The second half begins shortly."}</div>
                {you.isHost && (
                  <Btn className="mx-auto" data-testid="button-next-half" onClick={() => act({ type: "next" })}>Start second half</Btn>
                )}
              </div>
            </Panel>
          ) : (
            <>
              <QuestionCard room={room} now={now} recognizedName={recognizedName} />
              {room.privateQuestion && (
                <section className="border-2 border-dashed border-team-b bg-card p-4 grid gap-2" data-testid="panel-private-question">
                  <div className="label-caps !text-team-b">Moderator only · do not share</div>
                  <p className="text-[15px] leading-relaxed">{room.privateQuestion.text}</p>
                  <div className="text-sm"><span className="label-caps mr-2">Answer</span><span className="font-semibold">{room.privateQuestion.answer}</span></div>
                </section>
              )}
              {m.phase === "judging" && <JudgeCard room={room} act={act} />}
              {room.reviewer && !iReviewed && m.phase !== "result" && (
                <div className="border bg-card px-4 py-3 text-sm text-muted-foreground" data-testid="text-reviewer">
                  {playerName(room, room.reviewer.seat)} reviewed the answer and cannot buzz on this question.
                </div>
              )}
              {mayAnswer ? (
                <AnswerBox key={`${m.questionNumber}-${m.phase}`} room={room} act={act} />
              ) : (
                (m.phase === "tossup" || m.phase === "ready") && mySeat && (
                  <button
                    type="button"
                    data-testid="button-buzz"
                    disabled={!canBuzz}
                    onPointerDown={buzz}
                    className={cn(
                      "h-44 sm:h-52 w-full rounded-sm border-4 font-display text-4xl font-semibold tracking-wide select-none touch-manipulation active:scale-[0.98] transition-transform",
                      canBuzz ? "bg-primary text-primary-foreground border-primary" : "bg-muted text-muted-foreground border-border",
                    )}
                  >
                    BUZZ
                    <span className="block text-xs font-mono font-normal mt-2 opacity-80">
                      {canBuzz ? "Tap or press Space" : iReviewed ? "You reviewed the answer, so you cannot buzz on this question." : myTeam && m.phase === "tossup" && !m.eligibleTeams.includes(myTeam) ? "Your team is locked out" : "Wait for the question"}
                    </span>
                  </button>
                )
              )}
              {m.phase === "result" && <ResultCard room={room} act={act} />}
            </>
          )}
        </div>
        <aside className="grid gap-5 content-start">
          <SeatBoard room={room} />
          {you.isHost && !finished && <HostTools room={room} act={act} />}
          <EventLog room={room} />
        </aside>
      </main>
    </div>
  );
}

function SpeakingIndicator({ speaking }: { speaking: boolean }) {
  return (
    <span className="flex items-center gap-2 text-xs font-mono" data-testid="status-moderator-speaking">
      <span className="flex items-end gap-[2px] h-3.5">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn("w-[3px] h-full bg-foreground origin-bottom", speaking ? "sb-pulse" : "opacity-30")}
            style={{ transform: speaking ? undefined : "scaleY(0.3)", animationDelay: `${i * 120}ms` }}
          />
        ))}
      </span>
      <span className={speaking ? "text-foreground" : "text-muted-foreground"}>{speaking ? "Moderator reading" : "Moderator"}</span>
    </span>
  );
}

function Scoreboard({ room }: { room: Room }) {
  const m = room.match!;
  return (
    <div className="border-b bg-card">
      <div className="max-w-7xl mx-auto grid grid-cols-2">
        {(["A", "B"] as const).map((t) => (
          <div
            key={t}
            className={cn(
              "flex items-center justify-between gap-3 px-4 py-3 border-l-4",
              t === "A" ? "border-l-team-a" : "border-l-team-b border-l",
              m.bonusTeam === t && m.phase === "bonus" && "bg-muted",
            )}
          >
            <div className="min-w-0">
              <div className="font-display font-semibold truncate">{m.teamNames[t]}</div>
              {m.phase === "tossup" && <div className="text-[11px] font-mono text-muted-foreground">{m.eligibleTeams.includes(t) ? "eligible" : "locked out"}</div>}
            </div>
            <div className="font-mono text-4xl font-semibold tabular-nums" data-testid={`text-score-${t}`}>{m.scores[t]}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Countdown({ room, now }: { room: Room; now: number }) {
  const d = room.deadline;
  if (!d) return null;
  const remaining = Math.max(0, Math.min(d.totalMs, d.at - now));
  const frac = d.totalMs ? remaining / d.totalMs : 0;
  return (
    <div className="grid gap-1" data-testid="timer-deadline">
      <div className="flex justify-between text-xs font-mono">
        <span className="label-caps">{d.label}</span>
        <span className={cn("tabular-nums", remaining < 3000 && "text-destructive")}>{(remaining / 1000).toFixed(1)}s</span>
      </div>
      <div className="h-2 bg-muted">
        <div className={cn("h-full origin-left", remaining < 3000 ? "bg-destructive" : "bg-foreground/80")} style={{ transform: `scaleX(${frac})` }} />
      </div>
    </div>
  );
}

function QuestionCard({ room, now, recognizedName }: { room: Room; now: number; recognizedName: string | null }) {
  const m = room.match!;
  const q = m.question;
  return (
    <section className="border bg-card">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 border-b">
        <span className="label-caps !text-foreground">{PHASE_LABEL[m.phase] ?? m.phase}</span>
        <span className="text-xs font-mono text-muted-foreground">Question {m.questionNumber} of {m.totalQuestions}</span>
      </div>
      <div className="p-5 grid gap-4">
        {q ? (
          <div className="grid gap-1">
            <div className="font-display text-2xl sm:text-3xl font-semibold" data-testid="text-question-subject">{q.subject}</div>
            <div className="flex gap-2 text-xs font-mono">
              <span className="border px-1.5 py-0.5">{q.kind === "tossup" ? "TOSS-UP" : "BONUS"}</span>
              <span className="border px-1.5 py-0.5">{q.format === "mc" ? "MULTIPLE CHOICE" : "SHORT ANSWER"}</span>
            </div>
          </div>
        ) : (
          <div className="text-muted-foreground text-sm">{m.announcement || "Next question coming up."}</div>
        )}
        {recognizedName && (m.phase === "recognized" || m.phase === "bonus" || m.phase === "judging") && (
          <div className="border-l-4 border-l-team-b bg-muted px-3 py-2 text-sm" data-testid="banner-recognized">
            <span className="font-semibold">{recognizedName}</span>
            <span className="text-muted-foreground"> · {m.recognizedSeat} {m.phase === "bonus" ? "answering the bonus" : "recognized"}</span>
          </div>
        )}
        {m.announcement && q && <div className="text-sm text-muted-foreground">{m.announcement}</div>}
        <Countdown room={room} now={now} />
      </div>
    </section>
  );
}

type SR = { lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };

function AnswerBox({ room, act }: { room: Room; act: Act }) {
  const m = room.match!;
  const mc = m.question?.format === "mc";
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const recRef = useRef<SR | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const spoken = room.settings.answerMethod === "spoken";
  const Ctor = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;

  const listen = () => {
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "en-US";
    r.interimResults = true;
    r.onresult = (e) => setText(Array.from(e.results).map((x) => x[0].transcript).join(" "));
    r.onend = () => setListening(false);
    recRef.current = r;
    setListening(true);
    r.start();
  };
  useEffect(() => () => recRef.current?.stop(), []);
  const send = (a: string) => a.trim() && act({ type: "answer", answer: a.trim() });

  return (
    <section className="border-2 border-primary bg-card p-4 grid gap-3" data-testid="panel-answer">
      <div className="label-caps !text-foreground">Your answer</div>
      {mc && (
        <div className="grid grid-cols-4 gap-2">
          {["W", "X", "Y", "Z"].map((l) => (
            <Btn key={l} className="h-16 text-2xl font-mono" data-testid={`button-choice-${l}`} onClick={() => send(l)}>
              {l}
            </Btn>
          ))}
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input
          ref={inputRef}
          autoFocus
          autoComplete="off"
          data-testid="input-answer"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={spoken ? "Speak, then confirm" : mc ? "Or type the choice" : "Type your answer"}
          className="flex-1 min-w-0 h-11 px-3 bg-background border border-input rounded-sm text-base focus:outline-none focus:ring-2 focus:ring-ring"
        />
        {spoken && Ctor && (
          <Btn type="button" variant="line" className="h-11" data-testid="button-speak-answer" onClick={listen} disabled={listening}>
            <Mic className={cn("w-4 h-4", listening && "sb-pulse")} /> {listening ? "Listening" : "Speak"}
          </Btn>
        )}
        <Btn type="submit" className="h-11" data-testid="button-submit-answer" disabled={!text.trim()}>
          Submit
        </Btn>
      </form>
      <SymbolBar input={inputRef} />
    </section>
  );
}

function JudgeCard({ room, act }: { room: Room; act: Act }) {
  const m = room.match!;
  if (!room.you.canJudge) {
    return <div className="border bg-card px-4 py-3 text-sm text-muted-foreground" data-testid="text-waiting-judge">Waiting for the judge…</div>;
  }
  return (
    <section className="border-2 border-team-b bg-card p-4 grid gap-3" data-testid="panel-judge">
      <div className="label-caps !text-team-b">Rule on this answer</div>
      <div className="grid sm:grid-cols-2 gap-3 text-sm">
        <div><div className="label-caps">Given</div><div className="text-lg font-semibold">{m.pendingAnswer || "(no answer)"}</div></div>
        <div><div className="label-caps">Official</div><div className="text-lg">{m.officialAnswer}</div></div>
      </div>
      <JudgeReason note={m.judgeNote} />
      <div className="flex gap-2">
        <Btn className="flex-1 h-11" data-testid="button-judge-correct" onClick={() => act({ type: "judge", correct: true })}>Correct</Btn>
        <Btn variant="danger" className="flex-1 h-11" data-testid="button-judge-incorrect" onClick={() => act({ type: "judge", correct: false })}>Incorrect</Btn>
      </div>
    </section>
  );
}

const playerName = (room: Room, seat: string) => room.match?.seats.find((s) => s.code === seat)?.name ?? seat;

function ResultCard({ room, act }: { room: Room; act: Act }) {
  const r = room.match!.lastResult;
  return (
    <section className={cn("border bg-card border-l-4", r?.correct ? "border-l-team-a" : "border-l-destructive")} data-testid="panel-result">
      <div className="p-4 grid gap-2">
        <div className="font-display text-xl font-semibold">{r ? resultTitle(r) : "Question complete"}</div>
        {room.reviewer?.nobodyLeft && (
          <p className="text-sm" data-testid="text-nobody-left">
            {room.reviewer.seat === room.you.seat ? "You" : playerName(room, room.reviewer.seat)} reviewed the answer, and nobody else was left to buzz, so the question ended.
          </p>
        )}
        {/* Optional while a deploy is under way: an older server does not send it. */}
        {!!room.rulings?.length && (
          <ul className="grid gap-1 text-sm" data-testid="list-rulings">
            {room.rulings.map((x, i) => (
              <li key={i} className="flex flex-wrap gap-x-2">
                <span className="text-muted-foreground">{x.seat === room.you.seat ? "My answer" : playerName(room, x.seat)}:</span>
                <span>{x.blurt ? "Blurt" : x.answer === "" ? "No answer in time" : x.answer ?? "Not recorded"}</span>
                <span className={cn("font-semibold", x.correct ? "text-team-a" : "text-destructive")}>{x.correct ? "Correct" : "Incorrect"}</span>
              </li>
            ))}
          </ul>
        )}
        {r?.correctAnswer && <div className="text-sm"><span className="label-caps mr-2">Answer</span><span className="font-semibold">{r.correctAnswer}</span></div>}
        {r?.explanation && <p className="text-sm text-muted-foreground leading-relaxed">{r.explanation}</p>}
        {r?.note && <p className="text-xs text-muted-foreground italic">{r.note}</p>}
        {r && <QuestionReplay key={r.questionId} questionId={r.questionId} listen={room.settings.moderator !== "auto"} />}
        {room.you.isHost && (
          <div className="pt-1">
            <Btn data-testid="button-next" onClick={() => act({ type: "next" })}>Next <kbd className="font-mono text-[10px] opacity-70 ml-1">Enter</kbd></Btn>
          </div>
        )}
      </div>
    </section>
  );
}

function FinishedCard({ room, act }: { room: Room; act: Act }) {
  const m = room.match!;
  const winner = m.winner === "A" || m.winner === "B" ? m.teamNames[m.winner] : null;
  const ranked = [...m.seats].sort((a, b) => b.points - a.points);
  return (
    <div className="grid gap-5">
    <Panel title="Final">
      <div className="p-6 grid gap-5">
        <div>
          <div className="font-display text-3xl font-semibold" data-testid="text-winner">{winner ? `${winner} win` : "Tied match"}</div>
          <div className="font-mono text-lg text-muted-foreground">{m.teamNames.A} {m.scores.A} · {m.scores.B} {m.teamNames.B}</div>
        </div>
        <ol className="border">
          {ranked.map((s, i) => (
            <li key={s.code} className="flex items-center gap-3 px-3 h-9 border-b last:border-b-0 text-sm">
              <span className="font-mono text-xs w-5 text-muted-foreground">{i + 1}</span>
              <span className={cn("w-1 h-4", s.team === "A" ? "bg-team-a" : "bg-team-b")} />
              <span className="flex-1 min-w-0 flex"><NameFrame frame={memberAt(room, s.code)?.frame} banner={memberAt(room, s.code)?.banner} nameStyle={memberAt(room, s.code)?.nameStyle}>{s.name}</NameFrame></span>
              <FlairBadge flair={memberAt(room, s.code)?.flair} />
              <span className="font-mono text-xs text-muted-foreground">{s.tossupsCorrect} TU</span>
              <span className="font-mono w-10 text-right">{s.points}</span>
            </li>
          ))}
        </ol>
        <Unlocks list={m.newAchievements} />
        <div className="flex gap-2">
          {room.you.isHost ? (
            <Btn data-testid="button-back-lobby" onClick={() => act({ type: "lobby" })}><ArrowLeft className="w-4 h-4" /> Back to lobby</Btn>
          ) : (
            <span className="text-sm text-muted-foreground">The host can return everyone to the lobby.</span>
          )}
        </div>
      </div>
    </Panel>
    {room.you.seat && <MatchReview matchId={m.id} note="Practicing opens a session of your own. Come back to the room any time with its code." />}
    </div>
  );
}

const memberAt = (room: Room, seat: string) => room.members.find((m) => m.seat === seat);

function SeatBoard({ room }: { room: Room }) {
  const m = room.match!;
  return (
    <Panel title="Seats">
      {(["A", "B"] as const).map((t) => (
        <div key={t} className="border-b last:border-b-0">
          {m.seats.filter((s) => s.team === t).map((s) => (
            <div
              key={s.code}
              data-testid={`row-seat-${s.code}`}
              className={cn(
                "flex items-center gap-2 px-3 h-9 text-sm border-l-4",
                t === "A" ? "border-l-team-a" : "border-l-team-b",
                m.recognizedSeat === s.code && "bg-muted font-semibold",
                room.you.seat === s.code && "underline underline-offset-4",
              )}
            >
              <span className="font-mono text-[11px] w-8 text-muted-foreground">{s.code}</span>
              <span className="flex-1 min-w-0 flex"><NameFrame frame={memberAt(room, s.code)?.frame} banner={memberAt(room, s.code)?.banner} nameStyle={memberAt(room, s.code)?.nameStyle}>{s.name}</NameFrame></span>
              <FlairBadge flair={memberAt(room, s.code)?.flair} />
              {s.type === "computer" && <span className="font-mono text-[10px] text-muted-foreground">CPU</span>}
              <span className="font-mono tabular-nums w-8 text-right">{s.points}</span>
            </div>
          ))}
        </div>
      ))}
    </Panel>
  );
}

function HostTools({ room, act }: { room: Room; act: Act }) {
  const m = room.match!;
  const [seat, setSeat] = useState(m.seats[0]?.code ?? "A-C");
  const [team, setTeam] = useState<"A" | "B">("A");
  const [points, setPoints] = useState("4");
  return (
    <Panel title="Host tools">
      <div className="p-3 grid gap-3 text-sm">
        <Row>
          <NativeSelect data-testid="select-host-seat" value={seat} onChange={(e) => setSeat(e.target.value)} className="flex-1">
            {m.seats.map((s) => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}
          </NativeSelect>
          <Btn variant="line" className="h-8" data-testid="button-blurt" onClick={() => act({ type: "blurt", seat })}>Blurt</Btn>
          <Btn variant="line" className="h-8" data-testid="button-violation" onClick={() => act({ type: "violation", seat })}>Violation</Btn>
        </Row>
        <Row>
          <Seg value={team} onChange={(v) => setTeam(v as "A" | "B")} testid="seg-correct-team" options={[{ value: "A", label: "A" }, { value: "B", label: "B" }]} />
          <input
            type="number"
            data-testid="input-correct-points"
            value={points}
            onChange={(e) => setPoints(e.target.value)}
            className="h-8 w-16 px-2 bg-card border border-input rounded-sm font-mono text-sm"
          />
          <Btn variant="line" className="h-8" data-testid="button-correct-score" onClick={() => act({ type: "correct_score", team, points: Number(points) || 0 })}>
            Adjust score
          </Btn>
        </Row>
        <Row>
          <Btn variant="line" className="h-8 flex-1" data-testid="button-skip-question" onClick={() => act({ type: "skip_question" })}>Skip question</Btn>
          <Btn
            variant="danger"
            className="h-8 flex-1"
            data-testid="button-end-match"
            onClick={() => window.confirm("End the match for everyone?") && act({ type: "end" })}
          >
            End match
          </Btn>
        </Row>
      </div>
    </Panel>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

function EventLog({ room }: { room: Room }) {
  const log = room.match?.log ?? [];
  return (
    <Panel title="Event log">
      <ol className="max-h-72 overflow-y-auto text-xs font-mono" data-testid="list-event-log">
        {log.length === 0 && <li className="px-3 py-3 text-muted-foreground">Nothing yet.</li>}
        {[...log].reverse().map((e, i) => (
          <li key={i} className="px-3 py-1.5 border-b last:border-b-0 flex gap-2">
            <span className="text-muted-foreground shrink-0">{e.at}</span>
            <span>{e.text}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
