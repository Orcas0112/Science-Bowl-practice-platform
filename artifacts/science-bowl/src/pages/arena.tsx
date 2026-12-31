import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Eye, Mic, Square, Volume2, Wrench, X } from "lucide-react";
import {
  isRefusal,
  useGetMatch,
  useMatchAction,
  getGetMatchQueryKey,
  type MatchAction,
  type MatchState,
  type Seat,
  type Flair,
  type NameFrame as FrameData,
} from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { AchievementIcon } from "@/components/achievement-icon";
import { FlairBadge, FlairTitle } from "@/components/flair";
import { NameFrame, NameWithTitle } from "@/components/name-frame";
import { element } from "@/lib/elements";
import { Btn } from "@/components/kit";
import { usePlayer } from "@/lib/player";
import { useLaunch } from "@/lib/use-launch";
import { SEAT_LABEL, keyFromEvent, keyLabel, usePrefs, getPrefs } from "@/lib/prefs";
import { estimateMs, playClip, playLine, stopSpeech, unlockAudio, withVoice, WORD_MS } from "@/lib/speech";
import { playBuzzer, unlockBuzzers } from "@/lib/buzzers";
import { DailyResult } from "@/components/daily-result";
import { Unlocks } from "@/components/rewards";
import { MatchReview, QuestionReplay } from "@/components/question-review";
import { NoStudyCard, StudyCard } from "@/components/study-card";
import { SymbolBar } from "@/components/symbol-bar";
import { JudgeReason } from "@/components/judge-reason";
import { counter, outOf, resultTitle } from "@/lib/result";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { apiErrorMessage } from "./multiplayer";

interface Timer {
  label: string;
  endsAt: number;
  total: number;
  urgent?: boolean;
}

const fmtClock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Whether there is another team. Without one there is no score to keep. */
const opposed = (s: MatchState) => s.seats.some((x) => x.team === "B");

function useNow(active: boolean, every = 100) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const i = window.setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(i);
  }, [active, every]);
  return now;
}

type SR = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};
function getSR(): (new () => SR) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Steps that move a match along. Answers, rulings and score changes are never sent twice. */
const REPEATABLE = new Set<MatchAction["type"]>(["start_reading", "reading_finished", "buzz", "bot_answer", "timeout", "next"]);
const BUSY_WAITS_MS = [500, 1000, 2000, 4000, 8000, 8000, 8000];

/** Asking again would not help: not this player's session, or no session at all. */
const REFUSED = new Set([401, 403, 404]);

export default function ArenaPage() {
  const { matchId } = useParams<{ matchId: string }>();
  const qc = useQueryClient();
  const key = getGetMatchQueryKey(matchId);
  const match = useGetMatch(matchId, { query: { queryKey: key, refetchOnWindowFocus: false, staleTime: Infinity, retry: (n, e) => !REFUSED.has((e as { status?: number }).status ?? 0) && !isRefusal(e) && n < 3 } });
  const state = match.data;
  const action = useMatchAction();
  const { player, recordEvent } = usePlayer();
  const { toast } = useToast();
  const prefs = usePrefs();

  const mutateRef = useRef(action.mutateAsync);
  mutateRef.current = action.mutateAsync;
  const stateRef = useRef<MatchState | undefined>(state);
  stateRef.current = state;
  const ownVersion = useRef(-1);
  const gen = useRef(0);
  const timers = useRef<number[]>([]);
  const speech = useRef<{ cancel: () => void } | null>(null);
  const readFrac = useRef(0);
  const reading = useRef(false);
  const readEndedAt = useRef<number | null>(null);
  const firedBots = useRef<Set<string>>(new Set());
  const buzzLock = useRef(false);
  const answerRef = useRef("");
  const bonusEnds = useRef<number | null>(null);
  const voiceReported = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [timer, setTimer] = useState<Timer | null>(null);
  const [buzzOpen, setBuzzOpen] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [answerOpen, setAnswerOpen] = useState(false);
  const [answer, setAnswer] = useState("");
  const [typed, setTyped] = useState(false);
  const [listening, setListening] = useState(false);
  const [audioProblem, setAudioProblem] = useState<"blocked" | "error" | null>(null);
  const retryAudio = useRef<(() => void) | null>(null);
  const [peek, setPeek] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [clockBase, setClockBase] = useState<{ ms: number; at: number } | null>(null);

  const apply = useCallback(
    (s: MatchState) => {
      const cur = qc.getQueryData<MatchState>(key);
      if (cur && s.version < cur.version) return;
      qc.setQueryData(key, s);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc, matchId],
  );

  const sends = useRef(0);
  const send = useCallback(
    async (a: MatchAction, own = false): Promise<MatchState | null> => {
      const n = ++sends.current, g = gen.current;
      for (let i = 0; ; i++) try {
        const s = await mutateRef.current({ matchId, data: a });
        if (own) ownVersion.current = s.version;
        apply(s);
        return s;
      } catch (e) {
        // 429: the host was too busy to pass this on. Repeat it only while nothing else has happened in the match.
        if ((e as { status?: number }).status === 429 && !isRefusal(e) && REPEATABLE.has(a.type) && i < BUSY_WAITS_MS.length) {
          await new Promise((resolve) => setTimeout(resolve, BUSY_WAITS_MS[i]));
          if (n === sends.current && g === gen.current) continue;
          return null;
        }
        toast({ title: "Action rejected", description: apiErrorMessage(e), variant: "destructive" });
        return null;
      }
    },
    [matchId, apply, toast],
  );

  const speakOn = () => {
    const s = stateRef.current;
    return !!s && s.config.audioEnabled !== false && s.config.presentation !== "text";
  };

  const cancelScript = () => {
    gen.current++;
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
    speech.current?.cancel();
    speech.current = null;
    stopSpeech();
    reading.current = false;
    setIsReading(false);
    setTimer(null);
    setAudioProblem(null);
    retryAudio.current = null;
  };

  const alive = (g: number) => g === gen.current;
  const later = (ms: number, g: number, fn: () => void) => {
    const t = window.setTimeout(() => {
      if (alive(g)) fn();
    }, ms);
    timers.current.push(t);
  };
  const sleep = (ms: number, g: number) => new Promise<boolean>((res) => later(ms, g, () => res(true)));

  const clipUrl = (kind: "announce" | "question") => {
    const s = stateRef.current!;
    return withVoice(`/api/matches/${s.id}/audio/${kind}?v=${s.audioKey}`);
  };

  /** Play a moderator clip. A failed clip holds the match until it is retried; nothing is skipped. */
  const voice = async (url: string, g: number, onProgress?: (f: number) => void): Promise<boolean> => {
    while (alive(g)) {
      const h = playLine(url, { onProgress });
      speech.current = h;
      const r = await h.done;
      if (!alive(g)) return false;
      if (r === "ok") {
        if (!voiceReported.current) {
          voiceReported.current = true;
          recordEvent({ type: "voice_used", value: getPrefs().voiceURI ?? "af_heart" });
        }
        return true;
      }
      setAudioProblem(r);
      await new Promise<void>((resolve) => (retryAudio.current = resolve));
      setAudioProblem(null);
    }
    return false;
  };

  /** Text-only practice: pace the reading without sound. */
  const silentRead = async (text: string, g: number, onProgress: (f: number) => void) => {
    const total = estimateMs(text);
    const start = Date.now();
    const tick = () => {
      if (!alive(g)) return;
      const f = Math.min(1, (Date.now() - start) / total);
      onProgress(f);
      if (f < 1) later(WORD_MS / 2, g, tick);
    };
    tick();
    return sleep(total, g);
  };

  const announce = (text: string, g: number) => (speakOn() ? voice(clipUrl("announce"), g) : sleep(Math.min(1400, 500 + text.length * 15), g));
  const call = (phrase: "five-seconds" | "time") => {
    if (speakOn()) speech.current = playClip(withVoice(`/api/voices/phrase/${phrase}`));
  };

  const seatOf = (code: string | null | undefined) => stateRef.current?.seats.find((s) => s.code === code);

  const doBuzz = (seat: string, g: number) => {
    if (!alive(g) || buzzLock.current) return;
    const s = stateRef.current;
    const st = seatOf(seat);
    if (!s || !st || !s.eligibleTeams.includes(st.team)) return;
    buzzLock.current = true;
    if (seat === "A-C" && st.type === "human") playBuzzer(player.buzzer);
    const frac = reading.current ? readFrac.current : 1;
    const msAfter = readEndedAt.current && !reading.current ? Date.now() - readEndedAt.current : 0;
    cancelScript();
    setBuzzOpen(false);
    void send({ type: "buzz", seat, readFraction: Math.max(0, Math.min(1, frac)), msAfterRead: Math.round(msAfter) });
  };

  const checkFractionBots = (f: number, g: number) => {
    const s = stateRef.current;
    if (!s) return;
    for (const b of s.botBuzzes) {
      if (b.atFraction != null && f >= b.atFraction && !firedBots.current.has(b.seat)) {
        firedBots.current.add(b.seat);
        doBuzz(b.seat, g);
        return;
      }
    }
  };

  const scheduleAfterReadBots = (g: number) => {
    const s = stateRef.current;
    if (!s) return;
    const ended = readEndedAt.current ?? Date.now();
    for (const b of s.botBuzzes) {
      if (b.afterReadMs != null && !firedBots.current.has(b.seat)) {
        const delay = Math.max(0, b.afterReadMs - (Date.now() - ended));
        later(delay, g, () => {
          firedBots.current.add(b.seat);
          doBuzz(b.seat, g);
        });
      }
    }
  };

  const readQuestion = async (g: number, withBots: boolean) => {
    const q = stateRef.current?.question;
    if (!q) return false;
    readFrac.current = 0;
    readEndedAt.current = null;
    reading.current = true;
    setIsReading(true);
    const progress = (f: number) => {
      readFrac.current = f;
      if (withBots) checkFractionBots(f, g);
    };
    const ok = speakOn() ? await voice(clipUrl("question"), g, progress) : await silentRead(q.speechText ?? "", g, progress);
    if (!ok) return false;
    reading.current = false;
    setIsReading(false);
    readFrac.current = 1;
    readEndedAt.current = Date.now();
    return true;
  };

  const tossupWindow = (g: number) => {
    if (readEndedAt.current == null) readEndedAt.current = Date.now();
    setBuzzOpen(true);
    scheduleAfterReadBots(g);
    setTimer({ label: "Buzz window", endsAt: Date.now() + 5000, total: 5000 });
    later(5000, g, () => {
      setBuzzOpen(false);
      void send({ type: "timeout" });
    });
  };

  const tossupRead = async (g: number) => {
    setBuzzOpen(true);
    const ok = await readQuestion(g, true);
    if (!ok) return;
    const r = await send({ type: "reading_finished" }, true);
    if (!r || !alive(g)) return;
    tossupWindow(g);
  };

  const bonusRead = async (g: number) => {
    const ok = await readQuestion(g, false);
    if (!ok) return;
    const r = await send({ type: "reading_finished" }, true);
    if (!r || !alive(g)) return;
    const ends = Date.now() + 20000;
    bonusEnds.current = ends;
    setTimer({ label: "Bonus", endsAt: ends, total: 20000 });
    later(15000, g, () => {
      setTimer({ label: "Bonus", endsAt: ends, total: 20000, urgent: true });
      call("five-seconds");
    });
    later(20000, g, () => {
      call("time");
      void send({ type: "timeout" });
    });
    const s = stateRef.current;
    // The server names who answers; a team without a captain is represented by its first player.
    const captain = seatOf(s?.recognizedSeat);
    if (s?.botWillAnswer && captain?.type === "computer") {
      later(2000 + Math.random() * 6000, g, () => void send({ type: "bot_answer", seat: captain.code }));
    }
  };

  const submitAnswer = (text?: string) => {
    const s = stateRef.current;
    if (!s) return;
    const value = (text ?? answerRef.current).trim();
    if (!value) return;
    cancelScript();
    setAnswerOpen(false);
    if (s.phase === "bonus") {
      const remaining = bonusEnds.current ? Math.max(0, bonusEnds.current - Date.now()) : 20000;
      void send({ type: "answer", seat: s.recognizedSeat ?? undefined, answer: value, remainingMs: Math.round(remaining) });
    } else {
      void send({ type: "answer", seat: s.recognizedSeat ?? undefined, answer: value });
    }
  };

  const played = useRef("");
  const runPhase = async (s: MatchState, g: number) => {
    if (s.phase !== "finished") played.current = s.id;
    firedBots.current = new Set();
    buzzLock.current = false;
    setAnswerOpen(false);
    setAnswer("");
    answerRef.current = "";
    setTyped(false);
    setPeek(false);
    switch (s.phase) {
      case "ready": {
        setBuzzOpen(false);
        bonusEnds.current = null;
        if (!(await announce(s.announcement, g))) return;
        const r = await send({ type: "start_reading" }, true);
        if (!r || !alive(g)) return;
        if (r.question?.kind === "bonus" || r.phase === "bonus") {
          setAnswerOpen(true);
          await bonusRead(g);
        } else await tossupRead(g);
        return;
      }
      case "tossup":
        if (s.restartReading) await tossupRead(g);
        else tossupWindow(g);
        return;
      case "bonus":
        setAnswerOpen(true);
        await bonusRead(g);
        return;
      case "recognized": {
        setBuzzOpen(false);
        if (!(await announce(s.announcement, g))) return;
        const seat = seatOf(s.recognizedSeat);
        if (s.botWillAnswer || seat?.type === "computer") {
          later(1200, g, () => void send({ type: "bot_answer", seat: s.recognizedSeat ?? `${seat?.team ?? "A"}-C` }));
          return;
        }
        setAnswerOpen(true);
        if (s.config.answerMethod === "judge") return;
        window.setTimeout(() => inputRef.current?.focus(), 30);
        const secs = (s.config.answerSeconds ?? 8) * 1000;
        setTimer({ label: "Begin answer", endsAt: Date.now() + 2000, total: 2000 });
        if (!(await sleep(2000, g))) return;
        setTimer({ label: "Answer", endsAt: Date.now() + secs, total: secs, urgent: true });
        later(secs, g, () => {
          if (answerRef.current.trim()) submitAnswer();
          else void send({ type: "timeout" });
        });
        return;
      }
      case "result": {
        const msg = s.lastResult?.message ?? "";
        if (msg && speakOn()) await voice(clipUrl("announce"), g);
        return;
      }
      case "halftime": {
        setTimer({ label: "Halftime", endsAt: Date.now() + 120000, total: 120000 });
        later(120000, g, () => void send({ type: "next" }));
        return;
      }
      case "finished":
        // Only when the match ended here, not when an old result is opened.
        if (played.current === s.id && speakOn() && opposed(s)) await voice(clipUrl("announce"), g);
        return;
      default:
        return;
    }
  };

  // drive the protocol on every external version change
  useEffect(() => {
    if (!state) return;
    setClockBase(state.clockMs != null ? { ms: state.clockMs, at: Date.now() } : null);
    if (state.version === ownVersion.current) return;
    cancelScript();
    void runPhase(state, gen.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.version]);

  useEffect(() => () => cancelScript(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const humanBuzz = (code: string) => {
    const s = stateRef.current;
    if (!s || !buzzOpen || s.phase !== "tossup" && s.phase !== "ready") return;
    const st = seatOf(code);
    if (!st || st.type !== "human") return;
    unlockBuzzers();
    doBuzz(code, gen.current);
  };

  const next = () => {
    cancelScript();
    void send({ type: "next" });
  };

  // keyboard
  const handlersRef = useRef({ humanBuzz, next });
  handlersRef.current = { humanBuzz, next };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      const s = stateRef.current;
      if (!s) return;
      const between = s.phase === "result" || s.phase === "halftime";
      // Between questions, a focused button or link keeps its own Space. It keeps Enter only where the buttons are about the result.
      if (between && (t?.tagName === "BUTTON" || t?.tagName === "A") && (e.key !== "Enter" || t.closest('[role="dialog"], [data-testid="panel-result"]'))) return;
      if (e.key === "Enter" && between) {
        e.preventDefault();
        handlersRef.current.next();
        return;
      }
      const k = keyFromEvent(e);
      const keys = getPrefs().keys;
      const code = (Object.keys(keys) as (keyof typeof keys)[]).find((c) => keys[c] === k);
      if (code && s.seats.some((x) => x.code === code && x.type === "human")) {
        e.preventDefault();
        handlersRef.current.humanBuzz(code);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const recRef = useRef<SR | null>(null);
  const listen = () => {
    const C = getSR();
    if (!C) return;
    const r = new C();
    r.lang = "en-US";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      const txt = Array.from(e.results)
        .map((x) => x[0].transcript)
        .join(" ");
      setAnswer(txt);
      answerRef.current = txt;
      setTyped(true);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recRef.current = r;
    setListening(true);
    r.start();
  };

  const tickNow = useNow(!!timer || (!!clockBase && state?.phase !== "finished" && state?.phase !== "halftime"));

  if (match.isLoading) {
    return (
      <div className="min-h-[100dvh] p-4 space-y-3">
        <Skeleton className="h-20" />
        <Skeleton className="h-72" />
        <Skeleton className="h-24" />
      </div>
    );
  }
  if (!state) {
    const status = (match.error as { status?: number } | null)?.status;
    return (
      <div className="min-h-[100dvh] grid place-items-center p-6 text-sm">
        <div>
          <div className="label-caps mb-2">Match</div>
          <p className="mb-4">{status === 403 ? "This practice belongs to another player." : isRefusal(match.error) ? apiErrorMessage(match.error) : "This match could not be loaded."}</p>
          <div className="flex gap-2">
            {status !== 403 && (
              <Btn onClick={() => match.refetch()} data-testid="button-retry-match">
                Retry
              </Btn>
            )}
            <Link href="/" className="h-9 px-3.5 inline-flex items-center border rounded-sm text-sm">
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const s = state;
  const q = s.question;
  const cfg = s.config;
    const voiceOnly = cfg.presentation === "voice";
  const textPhase = ["ready", "tossup", "recognized", "bonus", "judging"].includes(s.phase);
  const imageVisible = !!q?.imageUrl && textPhase && (!voiceOnly || peek);
    const recognized = seatOf(s.recognizedSeat);
  const bonusCaptain = s.phase === "bonus" ? recognized : undefined;
  const answeringSeat = s.phase === "bonus" ? bonusCaptain : recognized;
  const humanAnswering = answerOpen && answeringSeat?.type !== "computer" && !s.botWillAnswer;
  const judgeMode = cfg.answerMethod === "judge";
  const clock = clockBase ? clockBase.ms - (s.phase === "finished" || s.phase === "halftime" ? 0 : tickNow - clockBase.at) : null;

  if (s.phase === "finished") return <Finished s={s} />;
  const owner = s.seats.find((x) => x.code === "A-C" && x.type === "human");
  const versus = opposed(s), teams = versus ? (["A", "B"] as const) : (["A"] as const);
  const humans = s.seats.filter((x) => x.type === "human").length;
  const mayBuzz = !!owner && buzzOpen && s.eligibleTeams.includes(owner.team);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      {/* top bar */}
      <div className="border-b bg-sidebar">
        <div className="px-3 sm:px-5 h-11 flex items-center gap-3 text-sm">
          <Link href="/" data-testid="link-leave-arena" className="text-muted-foreground hover:text-foreground flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Leave</span>
          </Link>
          <span className="font-mono text-xs text-muted-foreground truncate">
            {cfg.mode.toUpperCase()}{versus && ` · ${s.tiebreaker ? "TIEBREAKER" : `HALF ${s.half}`}`}
          </span>
          <span className="ml-auto font-mono text-xs" data-testid="text-question-number">
            {counter(s)}
          </span>
          {clock != null && (
            <span className="font-mono text-xs tabular-nums" data-testid="text-clock">
              {fmtClock(clock)}
            </span>
          )}
          <button
            data-testid="button-host-tools"
            onClick={() => setToolsOpen(true)}
            className="h-8 px-2 inline-flex items-center gap-1.5 border rounded-sm text-xs hover:bg-muted"
          >
            <Wrench className="w-3.5 h-3.5" /> Host
          </button>
        </div>
      </div>

      {/* scoreboard */}
      <div className={cn("grid border-b", versus ? "grid-cols-[1fr_auto_1fr]" : "grid-cols-[1fr_auto]")}>
        {versus ? (
          <TeamScore team="A" name={s.teamNames.A} score={s.scores.A} highlight={s.bonusTeam === "A" || recognized?.team === "A"} />
        ) : (
          <div className="px-3 sm:px-6 py-3 border-t-4 border-t-team-a font-display text-2xl sm:text-4xl font-bold tabular-nums" data-testid="text-tally">{outOf(s.tally)}</div>
        )}
        <div className={cn("px-3 sm:px-6 flex flex-col items-center justify-center min-w-[90px]", versus ? "border-x" : "border-l")}>
          <div className="label-caps">{q ? (q.kind === "bonus" ? "Bonus" : "Toss-up") : s.phase}</div>
          <div className="font-mono text-[11px] text-muted-foreground mt-0.5 text-center">{q?.subject ?? ""}</div>
        </div>
        {versus && <TeamScore team="B" name={s.teamNames.B} score={s.scores.B} highlight={s.bonusTeam === "B" || recognized?.team === "B"} right />}
      </div>

      <div className="flex-1 grid lg:grid-cols-[1fr_300px]">
        <div className="flex flex-col min-w-0">
          {/* stage */}
          <div className="flex-1 px-4 sm:px-8 py-6 max-w-4xl w-full mx-auto">
            <div className="flex items-start gap-4 mb-4 min-h-[44px]">
              <div className="flex-1">
                <div className="text-[13px] font-mono text-muted-foreground" data-testid="text-announcement">
                  {/* The result panel already says it. */}
                  {s.phase === "result" && s.announcement === s.lastResult?.message ? "" : s.announcement}
                </div>
                {isReading && <div className="label-caps mt-1 sb-pulse">Reading</div>}
                {s.phase === "recognized" && recognized && (
                  <div
                    className={cn(
                      "mt-2 inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium border-l-4",
                      recognized.team === "A" ? "border-team-a bg-team-a/10" : "border-team-b bg-team-b/10",
                    )}
                    data-testid="banner-recognized"
                  >
                    <span className="font-mono text-xs">{recognized.code}</span> {recognized.name}
                  </div>
                )}
              </div>
              {timer && <TimerDial t={timer} now={tickNow} typed={typed} />}
            </div>

            {audioProblem && (
              <div className="border border-signal p-3 mb-3 flex flex-wrap items-center gap-3 text-sm" role="alert">
                <span>{audioProblem === "blocked" ? "Your browser is holding the sound until you press play." : "The moderator audio could not be loaded."}</span>
                <Btn data-testid="button-retry-audio" onClick={() => { unlockAudio(); retryAudio.current?.(); }}>
                  <Volume2 className="w-4 h-4" /> {audioProblem === "blocked" ? "Play" : "Try again"}
                </Btn>
              </div>
            )}

            {q && textPhase && (
              <div className="mb-5">
                {imageVisible ? (
                  <div className="bg-plate border p-3 sm:p-4">
                    <img src={q.imageUrl ?? undefined} alt="Printed question" className="w-full h-auto" data-testid="img-question" />
                  </div>
                ) : (
                  <div className="border border-dashed h-28 grid place-items-center text-xs text-muted-foreground font-mono">
                    {isReading ? "Listen · moderator speaking" : "Question read aloud"}
                  </div>
                )}
                {voiceOnly && judgeMode && (
                  <button
                    data-testid="button-peek"
                    onPointerDown={() => setPeek(true)}
                    onPointerUp={() => setPeek(false)}
                    onPointerLeave={() => setPeek(false)}
                    className="mt-2 text-[11px] font-mono text-muted-foreground inline-flex items-center gap-1 hover:text-foreground"
                  >
                    <Eye className="w-3 h-3" /> Hold to peek (host)
                  </button>
                )}
              </div>
            )}

            {/* One large target for a thumb; the space bar and the seat cards still work. */}
            {owner && (s.phase === "ready" || s.phase === "tossup") && q?.kind === "tossup" && (
              <button
                type="button"
                data-testid="button-buzz"
                disabled={!mayBuzz}
                onPointerDown={(e) => {
                  e.preventDefault();
                  humanBuzz(owner.code);
                }}
                onClick={(e) => e.detail === 0 && humanBuzz(owner.code)}
                className={cn(
                  "h-40 w-full rounded-sm border-4 font-display text-4xl font-semibold tracking-wide select-none touch-manipulation active:scale-[0.98] transition-transform",
                  mayBuzz ? "bg-primary text-primary-foreground border-primary" : "bg-muted text-muted-foreground border-border",
                )}
              >
                BUZZ
                <span className="block text-xs font-mono font-normal mt-2 opacity-80">
                  {mayBuzz
                    ? `${humans > 1 ? `For ${owner.name}. ` : ""}Tap or press ${keyLabel(prefs.keys["A-C"])}`
                    : s.eligibleTeams.includes(owner.team) ? "Wait for the question" : "Your team has had its turn"}
                </span>
              </button>
            )}

            {/* answering */}
            {humanAnswering && answeringSeat && !judgeMode && (s.phase === "recognized" || s.phase === "bonus") && (
              <form
                className="sb-in border p-3 bg-card"
                onSubmit={(e) => {
                  e.preventDefault();
                  submitAnswer();
                }}
              >
                <div className="label-caps mb-2">
                  Answer · {answeringSeat.code} {answeringSeat.name}
                </div>
                <div className="flex gap-2">
                  <input
                    ref={inputRef}
                    data-testid="input-answer"
                    value={answer}
                    autoComplete="off"
                    onChange={(e) => {
                      setAnswer(e.target.value);
                      answerRef.current = e.target.value;
                      setTyped(true);
                    }}
                    className="flex-1 min-w-0 h-11 px-3 bg-background border border-input rounded-sm text-base focus:outline-none focus:ring-2 focus:ring-ring"
                    placeholder={cfg.answerMethod === "spoken" ? "Speak or type" : "Type answer"}
                  />
                  {cfg.answerMethod === "spoken" && getSR() && (
                    <button
                      type="button"
                      data-testid="button-mic"
                      onClick={() => (listening ? recRef.current?.stop() : listen())}
                      className={cn("w-11 h-11 grid place-items-center border rounded-sm", listening && "bg-signal text-background border-signal")}
                      aria-label="Speak answer"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                  )}
                  <Btn type="submit" className="h-11" data-testid="button-submit-answer" disabled={!answer.trim()}>
                    Submit
                  </Btn>
                </div>
                <div className="mt-2"><SymbolBar input={inputRef} /></div>
                {q?.format === "mc" && (
                  <div className="grid grid-cols-4 gap-2 mt-2">
                    {["W", "X", "Y", "Z"].map((l) => (
                      <button
                        key={l}
                        type="button"
                        data-testid={`button-mc-${l}`}
                        onClick={() => submitAnswer(l)}
                        className="h-11 border rounded-sm font-display text-lg font-semibold hover:bg-muted"
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                )}
              </form>
            )}

            {judgeMode && answerOpen && (s.phase === "recognized" || s.phase === "bonus") && answeringSeat?.type !== "computer" && (
              <div className="sb-in border p-3 bg-card">
                <div className="label-caps mb-2">Host ruling · {answeringSeat?.name}</div>
                <div className="flex gap-2">
                  <Btn
                    data-testid="button-judge-correct"
                    className="h-11 flex-1 bg-ok text-background"
                    onClick={() => submitAnswer("__correct__")}
                  >
                    <Check className="w-4 h-4" /> Correct
                  </Btn>
                  <Btn data-testid="button-judge-incorrect" variant="danger" className="h-11 flex-1" onClick={() => submitAnswer("__incorrect__")}>
                    <X className="w-4 h-4" /> Incorrect
                  </Btn>
                </div>
              </div>
            )}

            {(s.botWillAnswer || answeringSeat?.type === "computer") && (s.phase === "recognized" || s.phase === "bonus") && (
              <div className="text-sm text-muted-foreground font-mono">{answeringSeat?.name ?? "Computer"} is answering…</div>
            )}

            {s.phase === "judging" && (
              <div className="sb-in border p-4 bg-card">
                <div className="label-caps mb-3">Ruling required</div>
                <div className="grid sm:grid-cols-2 gap-4 mb-4 text-sm">
                  <div>
                    <div className="label-caps">{humans === 1 ? "Your answer" : "Given"}</div>
                    <div className="text-lg font-medium" data-testid="text-pending-answer">
                      {s.pendingAnswer}
                    </div>
                  </div>
                  <div>
                    <div className="label-caps">Official answer</div>
                    <div className="text-lg font-medium" data-testid="text-official-answer">
                      {s.officialAnswer}
                    </div>
                  </div>
                </div>
                {s.judgeNote && <div className="mb-4"><JudgeReason note={s.judgeNote} /></div>}
                {humans === 1 && s.question?.id && <div className="mb-4"><QuestionReplay key={`ruling-${s.question.id}`} questionId={s.question.id} print={!imageVisible} /></div>}
                <div className="flex flex-col sm:flex-row gap-2">
                  <Btn data-testid="button-rule-correct" className="min-h-11 sm:flex-1 bg-ok text-background" onClick={() => void send({ type: "judge", correct: true })}>
                    <Check className="w-4 h-4" /> {humans === 1 ? "Count my answer as correct" : "Accept"}
                  </Btn>
                  <Btn data-testid="button-rule-incorrect" variant="danger" className="min-h-11 sm:flex-1" onClick={() => void send({ type: "judge", correct: false })}>
                    <X className="w-4 h-4" /> {humans === 1 ? "Mark my answer incorrect" : "Reject"}
                  </Btn>
                </div>
              </div>
            )}

            {s.phase === "result" && s.lastResult && (
              <div className="sb-in border bg-card" data-testid="panel-result">
                <div className={cn("px-4 py-3 border-b border-l-4", s.lastResult.correct ? "border-l-ok" : "border-l-signal")}>
                  <div className="flex items-baseline gap-3">
                    <div className="text-lg font-display font-semibold flex-1" data-testid="text-result">{resultTitle(s.lastResult)}</div>
                    {versus && s.lastResult.points !== 0 && (
                      <div className="font-mono text-sm">
                        {s.lastResult.points > 0 ? "+" : ""}
                        {s.lastResult.points} {s.lastResult.pointsTeam ? s.teamNames[s.lastResult.pointsTeam as "A" | "B"] : ""}
                      </div>
                    )}
                  </div>
                </div>
                <div className="p-4 grid gap-3 text-sm">
                  {s.lastResult.answerGiven && (
                    <div>
                      <span className="label-caps mr-2">{s.lastResult.seat === "A-C" ? "My answer" : "Given"}</span>
                      {s.lastResult.answerGiven}
                    </div>
                  )}
                  {s.lastResult.correctAnswer && (
                    <div>
                      <span className="label-caps mr-2">Answer</span>
                      <span className="font-medium">{s.lastResult.correctAnswer}</span>
                    </div>
                  )}
                  {s.lastResult.explanation && <p className="text-muted-foreground leading-relaxed">{s.lastResult.explanation}</p>}
                  {s.lastResult.note && <p className="text-xs border-l-2 pl-2 text-muted-foreground">{s.lastResult.note}</p>}
                  <QuestionReplay key={s.lastResult.questionId} questionId={s.lastResult.questionId} shown={!voiceOnly} />
                  {s.lastResult.study && <StudyCard key={`study-${s.lastResult.questionId}`} study={s.lastResult.study} />}
                  {s.lastResult.noStudy && <NoStudyCard />}
                  <Unlocks list={s.newAchievements} />
                  <div className="flex justify-end">
                    <Btn data-testid="button-next" onClick={next} className="h-10 px-5">
                      Next <kbd className="font-mono text-[10px] opacity-70 border border-current/40 px-1">Enter</kbd>
                    </Btn>
                  </div>
                </div>
              </div>
            )}

            {s.phase === "halftime" && (
              <div className="sb-in border bg-card p-6 text-center">
                <div className="label-caps">Halftime</div>
                <div className="font-display text-5xl font-semibold my-3 tabular-nums">{timer ? fmtClock(timer.endsAt - tickNow) : "2:00"}</div>
                <Unlocks list={s.newAchievements} />
                <Btn data-testid="button-skip-halftime" onClick={next} className="mt-3">
                  Start second half
                </Btn>
              </div>
            )}
          </div>

          {/* seats */}
          <div className={cn("border-t grid", versus && "md:grid-cols-2")}>
            {teams.map((team) => (
              <div key={team} className={cn("p-2 sm:p-3 grid grid-cols-2 sm:grid-cols-4 gap-2", team === "A" ? versus && "md:border-r" : "border-t md:border-t-0")}>
                {s.seats
                  .filter((x) => x.team === team)
                  .map((seat) => (
                    <SeatCard
                      key={seat.code}
                      seat={seat}
                      points={versus}
                      flair={seat.code === "A-C" ? player.flair : null}
                      frame={seat.code === "A-C" ? player.frame : null}
                      banner={seat.code === "A-C" ? player.banner : null}
                      nameStyle={seat.code === "A-C" ? player.nameStyle : null}
                      keyName={prefs.keys[seat.code as keyof typeof prefs.keys]}
                      active={s.recognizedSeat === seat.code || (s.phase === "bonus" && bonusCaptain?.code === seat.code)}
                      canBuzz={buzzOpen && seat.type === "human" && s.eligibleTeams.includes(seat.team) && (s.phase === "tossup" || s.phase === "ready")}
                      onBuzz={() => humanBuzz(seat.code)}
                    />
                  ))}
              </div>
            ))}
          </div>
        </div>

        <aside className="hidden lg:flex flex-col border-l min-h-0">
          <div className="label-caps px-4 h-9 flex items-center border-b">Match log</div>
          <Log s={s} />
        </aside>
      </div>

      <Sheet open={toolsOpen} onOpenChange={setToolsOpen}>
        <SheetContent side="right" className="w-[340px] sm:max-w-[340px] p-0 flex flex-col">
          <SheetHeader className="px-4 py-3 border-b">
            <SheetTitle className="font-display">Host tools</SheetTitle>
          </SheetHeader>
          <div className="p-4 space-y-5 overflow-y-auto text-sm">
            <div className="flex gap-2">
              <Btn variant="line" data-testid="button-stop-audio" onClick={() => stopSpeech()}>
                <Square className="w-3.5 h-3.5" /> Stop audio
              </Btn>
              <Btn
                variant="line"
                data-testid="button-replay-audio"
                disabled={!q || isReading || !speakOn()}
                onClick={() => { unlockAudio(); speech.current = playLine(clipUrl("question")); }}
              >
                <Volume2 className="w-3.5 h-3.5" /> Replay
              </Btn>
            </div>
            {teams.map((team) => (
              <div key={team}>
                <div className="label-caps mb-1.5">{s.teamNames[team]}</div>
                <div className={cn("flex gap-1.5 mb-2", !versus && "hidden")}>
                  <Btn variant="line" className="h-8 px-2.5" data-testid={`button-score-plus-${team}`} onClick={() => void send({ type: "correct_score", team, points: 4 })}>
                    +4
                  </Btn>
                  <Btn variant="line" className="h-8 px-2.5" data-testid={`button-score-minus-${team}`} onClick={() => void send({ type: "correct_score", team, points: -4 })}>
                    −4
                  </Btn>
                  <Btn variant="line" className="h-8 px-2.5" data-testid={`button-score-plus10-${team}`} onClick={() => void send({ type: "correct_score", team, points: 10 })}>
                    +10
                  </Btn>
                  <Btn variant="line" className="h-8 px-2.5" data-testid={`button-score-minus10-${team}`} onClick={() => void send({ type: "correct_score", team, points: -10 })}>
                    −10
                  </Btn>
                </div>
                <div className="border">
                  {s.seats
                    .filter((x) => x.team === team)
                    .map((seat) => (
                      <div key={seat.code} className="flex items-center gap-2 px-2 h-9 border-b last:border-b-0">
                        <span className="font-mono text-xs w-9">{seat.code}</span>
                        <span className="flex-1 truncate">{seat.name}</span>
                        <button
                          className="text-xs px-2 h-7 border rounded-sm hover:bg-muted"
                          data-testid={`button-blurt-${seat.code}`}
                          onClick={() => {
                            cancelScript();
                            void send({ type: "blurt", seat: seat.code });
                          }}
                        >
                          Blurt
                        </button>
                        <button
                          className="text-xs px-2 h-7 border rounded-sm hover:bg-muted"
                          data-testid={`button-violation-${seat.code}`}
                          onClick={() => {
                            cancelScript();
                            void send({ type: "violation", seat: seat.code });
                          }}
                        >
                          Violation
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            ))}
            <div className="flex gap-2 pt-2 border-t">
              <Btn
                variant="line"
                data-testid="button-skip-question"
                onClick={() => {
                  cancelScript();
                  void send({ type: "skip_question" });
                }}
              >
                Replace question
              </Btn>
              <Btn
                variant="danger"
                data-testid="button-end-match"
                onClick={() => {
                  cancelScript();
                  setToolsOpen(false);
                  void send({ type: "end" });
                }}
              >
                End match
              </Btn>
            </div>
            <div className="lg:hidden">
              <div className="label-caps mb-1.5">Match log</div>
              <div className="border max-h-72 flex flex-col">
                <Log s={s} />
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function TeamScore({ team, name, score, highlight, right }: { team: "A" | "B"; name: string; score: number; highlight: boolean; right?: boolean }) {
  return (
    <div
      className={cn(
        "px-3 sm:px-6 py-3 flex items-center gap-3 sm:gap-5 border-t-4",
        team === "A" ? "border-t-team-a" : "border-t-team-b",
        right && "flex-row-reverse text-right",
        highlight && (team === "A" ? "bg-team-a/5" : "bg-team-b/5"),
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="label-caps">Team {team}</div>
        <div className="font-display font-semibold text-base sm:text-lg truncate" data-testid={`text-team-${team}-name`}>
          {name}
        </div>
      </div>
      <div className="font-display font-bold text-4xl sm:text-6xl tabular-nums leading-none" data-testid={`text-score-${team}`}>
        {score}
      </div>
    </div>
  );
}

function SeatCard({ seat, points, flair, frame, banner, nameStyle, keyName, active, canBuzz, onBuzz }: { seat: Seat; points: boolean; flair?: Flair | null; frame?: FrameData | null; banner?: string | null; nameStyle?: string | null; keyName?: string; active: boolean; canBuzz: boolean; onBuzz: () => void }) {
  const human = seat.type === "human";
  return (
    <button
      type="button"
      data-testid={`button-seat-${seat.code}`}
      // Keyboard and assistive-technology activation; pointer presses are handled below.
      onClick={(e) => {
        if (canBuzz && e.detail === 0) onBuzz();
      }}
      onPointerDown={(e) => {
        if (canBuzz) {
          e.preventDefault();
          onBuzz();
        }
      }}
      disabled={!human}
      className={cn(
        "text-left border px-2.5 py-2 min-h-[68px] flex flex-col bg-card select-none touch-manipulation",
        canBuzz && "hover:border-foreground cursor-pointer",
        active && (seat.team === "A" ? "border-team-a ring-2 ring-team-a" : "border-team-b ring-2 ring-team-b"),
        !human && "cursor-default",
      )}
    >
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-[11px] text-muted-foreground">{seat.code}</span>
        {!human && <span className="font-mono text-[9.5px] text-muted-foreground border px-1">CPU</span>}
        {banner && <FlairBadge flair={flair} className="w-5 h-5 md:hidden xl:inline-block" />}
        {human && keyName && (
          <kbd className={cn("ml-auto font-mono text-[10px] border px-1", canBuzz && "border-foreground")}>{keyLabel(keyName)}</kbd>
        )}
      </div>
      {banner ? (
        <span className="my-0.5 flex"><NameWithTitle banner={banner} frame={frame} nameStyle={nameStyle} flair={flair}>{seat.name}</NameWithTitle></span>
      ) : (
        <>
          <div className="flex items-center gap-1.5 mt-0.5">
            <FlairBadge flair={flair} />
            <NameFrame frame={frame} nameStyle={nameStyle} className="text-sm font-medium">{seat.name}</NameFrame>
          </div>
          <FlairTitle flair={flair} className="self-start" />
        </>
      )}
      <div className="mt-auto font-mono text-[11px] text-muted-foreground flex gap-2">
        <span>TU {seat.tossupsCorrect}</span>
        {points && <span>{seat.points} pts</span>}
      </div>
    </button>
  );
}

function TimerDial({ t, now, typed }: { t: Timer; now: number; typed: boolean }) {
  const left = Math.max(0, t.endsAt - now);
  const frac = t.total ? left / t.total : 0;
  const warn = t.urgent && !typed && t.label === "Answer";
  return (
    <div className="w-[120px] shrink-0" data-testid="timer">
      <div className="flex items-baseline justify-between">
        <span className={cn("label-caps", warn && "!text-signal")}>{warn ? "Answer now" : t.label}</span>
        <span className={cn("font-mono text-lg tabular-nums", t.urgent && left < 5000 && "text-signal")}>{(left / 1000).toFixed(1)}</span>
      </div>
      <div className="h-1 bg-muted mt-1">
        <div className={cn("h-full origin-left", t.urgent && left < 5000 ? "bg-signal" : "bg-foreground")} style={{ transform: `scaleX(${frac})` }} />
      </div>
    </div>
  );
}

function Log({ s }: { s: MatchState }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [s.log.length]);
  return (
    <div ref={ref} className="flex-1 overflow-y-auto max-h-[calc(100dvh-180px)] text-[12.5px]" data-testid="list-log">
      {s.log.length === 0 && <div className="px-4 py-3 text-muted-foreground">No events yet.</div>}
      {s.log.map((l, i) => (
        <div key={i} className="px-4 py-1.5 border-b border-border/60 flex gap-2">
          <span className="font-mono text-[10.5px] text-muted-foreground shrink-0 w-12">{l.at.length > 8 ? new Date(l.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : l.at}</span>
          <span>{l.text}</span>
        </div>
      ))}
    </div>
  );
}

function Finished({ s }: { s: MatchState }) {
  const { launch, pending } = useLaunch();
  const [, navigate] = useLocation();
  const winnerName = s.winner === "A" || s.winner === "B" ? s.teamNames[s.winner] : null;
  const daily = s.config.mode === "daily";
  const alone = !opposed(s);
  return (
    <div className="min-h-[100dvh] max-w-4xl mx-auto px-4 py-10">
      {!daily && !alone && <div className="label-caps">Final</div>}
      <h1 className={cn("text-3xl font-semibold", daily ? "sr-only" : alone ? "mb-1" : "mb-6")} data-testid="text-winner">
        {alone ? "Practice complete" : winnerName ? `${winnerName} wins` : s.winner === "tie" || !s.winner ? "Match complete" : s.winner}
      </h1>
      {alone && !daily && <p className="font-display text-5xl font-bold tabular-nums mb-6" data-testid="text-final-tally">{outOf(s.tally)}</p>}
      {daily && <div className="mb-8"><DailyResult matchId={s.id} /></div>}
      {s.newAchievements.length > 0 && (
        <section className="border-2 border-team-a bg-card p-4 mb-8" data-testid="panel-new-awards">
          <h2 className="font-display text-xl font-semibold mb-3">{s.newAchievements.length === 1 ? "You earned an award!" : `You earned ${s.newAchievements.length} awards!`}</h2>
          <Unlocks list={s.newAchievements} />
        </section>
      )}
      {alone && <div className="mb-8"><MatchReview matchId={s.id} /></div>}
      <div className={cn("grid grid-cols-2 border mb-8", (daily || alone) && "hidden")}>
        {(["A", "B"] as const).map((t) => (
          <div key={t} className={cn("p-5 border-t-4", t === "A" ? "border-t-team-a border-r" : "border-t-team-b", s.winner === t && "bg-muted")}>
            <div className="label-caps">Team {t}</div>
            <div className="font-display font-semibold text-lg">{s.teamNames[t]}</div>
            <div className="font-display font-bold text-6xl tabular-nums mt-2">{s.scores[t]}</div>
          </div>
        ))}
      </div>
      <div className={cn("grid md:grid-cols-2 gap-6 mb-8", (daily || (alone && !s.moments.length)) && "hidden")}>
        <div className={cn("border", alone && "hidden")}>
          <div className="label-caps px-4 h-9 flex items-center border-b">Players</div>
          <table className="w-full text-sm">
            <tbody>
              {[...s.seats]
                .sort((a, b) => b.points - a.points)
                .map((x) => (
                  <tr key={x.code} className="border-b last:border-b-0">
                    <td className="px-4 py-2 font-mono text-xs">{x.code}</td>
                    <td className="py-2">{x.name}</td>
                    <td className="py-2 font-mono text-xs text-right">TU {x.tossupsCorrect}</td>
                    <td className="px-4 py-2 font-mono text-right">{x.points}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="border">
          <div className="label-caps px-4 h-9 flex items-center border-b">Moments</div>
          {s.moments.length === 0 ? (
            <div className="px-4 py-4 text-sm text-muted-foreground">No standout moments this match.</div>
          ) : (
            s.moments.map((m, i) => (
              <div key={i} className="px-4 py-2 border-b last:border-b-0 text-sm">
                <div className="font-medium">{m.title}</div>
                <div className="text-muted-foreground text-xs">{m.detail}</div>
              </div>
            ))
          )}
        </div>
      </div>
      {!alone && <div className="mb-8"><MatchReview matchId={s.id} /></div>}
      <div className="flex gap-2">
        {/* Its concept may have no new question left. The review above offers one while there is. */}
        {!daily && !s.config.similarTo?.concept && (
          <Btn data-testid="button-rematch" disabled={pending} onClick={() => launch(s.config)} className="h-10 px-5">
            {alone ? "Play again" : "Rematch"}
          </Btn>
        )}
        <Btn variant="line" data-testid="button-home" onClick={() => navigate("/")} className="h-10 px-5">
          Home
        </Btn>
      </div>
    </div>
  );
}
