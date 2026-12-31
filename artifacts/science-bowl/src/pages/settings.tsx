import { useEffect, useRef, useState } from "react";
import { Check, Mic, Play, Square } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useUpdatePlayer, getGetPlayerQueryKey, useListVoices, getListVoicesQueryKey, useGetRecoveryCode, getGetRecoveryCodeQueryKey, type Voice } from "@workspace/api-client-react";
import { PageHeader, useToggleTheme } from "@/components/shell";
import { Btn, Empty, ErrorRow, Field, Panel, Seg } from "@/components/kit";
import { ResetProgress } from "@/components/reset-progress";
import { WhoSees } from "@/components/who-sees";
import { SwitchProfile } from "@/components/switch-profile";
import { MakeCode } from "@/components/recovery-code";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { SEAT_CODES, SEAT_LABEL, keyFromEvent, keyLabel, resetKeys, setPrefs, usePrefs, type SeatCode } from "@/lib/prefs";
import { playClip, stopSpeech } from "@/lib/speech";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const COLORS = ["#2f5d6e", "#9a5b1f", "#7a3b3b", "#3f5a3c", "#3c4470", "#5b4a63", "#2b2f36"];

export default function SettingsPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <PageHeader title="Settings" />
      <div className="grid gap-6">
        <Profile />
        <Recovery />
        <SwitchProfile />
        <WhoSees />
        <VoicePicker />
        <Controls />
        <Calibration />
        <Preferences />
        <ResetProgress />
      </div>
    </div>
  );
}

function Profile() {
  const { player, playerId } = usePlayer();
  const update = useUpdatePlayer();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [nickname, setNickname] = useState(player.nickname);
  const [initials, setInitials] = useState(player.initials);
  const [color, setColor] = useState(player.color);
  const dirty = nickname !== player.nickname || initials !== player.initials || color !== player.color;

  return (
    <Panel title="Profile">
      <form
        className="p-4 grid sm:grid-cols-[1fr_120px_auto] gap-4 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate(
            { playerId, data: { nickname: nickname.trim(), initials: initials.toUpperCase(), color } },
            {
              onSuccess: (p) => {
                qc.setQueryData(getGetPlayerQueryKey(playerId), p);
                toast({ title: "Profile saved" });
              },
              onError: () => toast({ title: "Could not save profile", variant: "destructive" }),
            },
          );
        }}
      >
        <Field label="Nickname">
          <input data-testid="input-profile-nickname" maxLength={24} value={nickname} onChange={(e) => setNickname(e.target.value)} className="h-9 px-2 bg-card border border-input rounded-sm text-sm" />
        </Field>
        <Field label="Initials">
          <input
            data-testid="input-profile-initials"
            maxLength={3}
            value={initials}
            onChange={(e) => setInitials(e.target.value.replace(/[^a-zA-Z0-9]/g, ""))}
            className="h-9 px-2 bg-card border border-input rounded-sm font-mono uppercase tracking-widest"
          />
        </Field>
        <Field label="Marker">
          <div className="flex gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                data-testid={`button-color-${c}`}
                onClick={() => setColor(c)}
                className={cn("w-7 h-9 border-2", color === c ? "border-foreground" : "border-transparent")}
                style={{ background: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
        </Field>
        <div className="sm:col-span-3 flex items-center gap-3">
          <Btn type="submit" disabled={!dirty || !nickname.trim() || !initials || update.isPending} data-testid="button-save-profile">
            {update.isPending ? "Saving…" : "Save profile"}
          </Btn>
          <span className="font-mono text-xs text-muted-foreground">
            Level {player.level} · {player.xp} XP · ID {player.id.slice(0, 8)}
          </span>
        </div>
      </form>
    </Panel>
  );
}

function Recovery() {
  const { player, playerId } = usePlayer();
  const info = useGetRecoveryCode(playerId, { query: { queryKey: getGetRecoveryCodeQueryKey(playerId) } });
  const has = info.data?.nickname;
  return (
    <Panel title="Recovery code">
      {info.isError && !info.data ? (
        <ErrorRow onRetry={() => info.refetch()} what="your recovery code" error={info.error} />
      ) : (
        <div className="p-4 grid gap-4 max-w-[70ch]">
          <p className="text-sm text-muted-foreground">
            Lost or changed your device? With your nickname and a 6-digit code you can get your results, badges and frames back on another one.
          </p>
          {has && (
            <p className="text-sm" data-testid="text-code-status">
              You have a code for the nickname <span className="font-medium">{has}</span>
              {info.data?.createdAt && <>, made on {new Date(info.data.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</>}.
              {has !== player.nickname && " It still goes with that nickname. Make a new one to use your nickname of today."}
            </p>
          )}
          {info.isLoading ? <Skeleton className="h-9 w-36" /> : <MakeCode playerId={playerId} replaces={!!has} />}
        </div>
      )}
    </Panel>
  );
}

function VoicePicker() {
  const prefs = usePrefs();
  const voices = useListVoices({ query: { queryKey: getListVoicesQueryKey() } });
  const [preview, setPreview] = useState<{ id: string; state: "preparing" | "playing" | "error" } | null>(null);
  const token = useRef(0);
  useEffect(() => () => stopSpeech(), []);

  const list = voices.data ?? [];
  const selected = prefs.voiceURI ?? list.find((v) => v.isDefault)?.id ?? null;

  const play = (v: Voice) => {
    if (preview && preview.id === v.id && preview.state !== "error") {
      stopSpeech();
      setPreview(null);
      return;
    }
    const t = ++token.current;
    setPreview({ id: v.id, state: "preparing" });
    const h = playClip(v.previewUrl, {
      onProgress: (f) => {
        if (f > 0 && token.current === t) setPreview((p) => (p && p.id === v.id && p.state === "preparing" ? { id: v.id, state: "playing" } : p));
      },
    });
    void h.done.then((r) => {
      if (token.current !== t) return;
      setPreview(r === "error" ? { id: v.id, state: "error" } : null);
    });
  };

  return (
    <Panel title="Moderator voice" action={<span className="font-mono text-[11px] text-muted-foreground">{list.length ? `${list.length} voices` : ""}</span>}>
      <div className="p-4 border-b text-[12.5px] text-muted-foreground">
        Heart is recorded ahead, so it starts right away. The other voices are made during play and can pause before a question. All are AI voices; nothing is sent to an outside speech service.
      </div>
      {voices.isLoading ? (
        <div className="p-4 grid sm:grid-cols-2 gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : voices.isError ? (
        <ErrorRow onRetry={() => voices.refetch()} what="voices" />
      ) : list.length === 0 ? (
        <Empty title="No voices installed.">Questions will display as text with timed reading.</Empty>
      ) : (
        <div className="grid sm:grid-cols-2" role="radiogroup">
          {list.map((v, i) => {
            const on = selected === v.id;
            const st = preview?.id === v.id ? preview.state : null;
            return (
              <div
                key={v.id}
                className={cn("flex items-start gap-3 p-4 border-b", i % 2 === 0 && "sm:border-r", on && "bg-muted/50")}
                data-testid={`row-voice-${v.id}`}
              >
                <button
                  role="radio"
                  aria-checked={on}
                  onClick={() => setPrefs({ voiceURI: v.id })}
                  data-testid={`button-select-voice-${v.id}`}
                  className="flex-1 min-w-0 text-left flex gap-3"
                >
                  <span className={cn("mt-0.5 w-4 h-4 rounded-full border-2 shrink-0 grid place-items-center", on ? "border-foreground" : "border-input")}>
                    {on && <span className="w-2 h-2 rounded-full bg-foreground" />}
                  </span>
                  <span className="min-w-0">
                    <span className="text-sm font-medium">
                      {v.name}
                      {v.isDefault && <span className="ml-2 font-mono text-[10px] uppercase text-muted-foreground border px-1">Default</span>}
                    </span>
                    <span className="block text-xs text-muted-foreground mt-0.5">{v.description}</span>
                    {st === "error" && <span className="block text-xs text-destructive mt-1">Preview is unavailable right now.</span>}
                  </span>
                </button>
                <Btn variant="line" onClick={() => play(v)} data-testid={`button-preview-voice-${v.id}`} className="shrink-0">
                  {st === "playing" ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {st === "preparing" ? "Preparing…" : st === "playing" ? "Stop" : "Preview"}
                </Btn>
              </div>
            );
          })}
        </div>
      )}
      <div className="p-4 grid sm:grid-cols-2 gap-6">
        <Field label={`Speed · ${prefs.rate.toFixed(2)}×`}>
          <input data-testid="range-rate" type="range" min={0.7} max={1.4} step={0.05} value={Math.min(1.4, Math.max(0.7, prefs.rate))} onChange={(e) => setPrefs({ rate: Number(e.target.value) })} className="accent-[hsl(var(--foreground))]" />
        </Field>
        <Field label={`Volume · ${Math.round(prefs.volume * 100)}`}>
          <input data-testid="range-volume" type="range" min={0} max={1} step={0.05} value={prefs.volume} onChange={(e) => setPrefs({ volume: Number(e.target.value) })} className="accent-[hsl(var(--foreground))]" />
        </Field>
      </div>
    </Panel>
  );
}

function Controls() {
  const prefs = usePrefs();
  const [capturing, setCapturing] = useState<SeatCode | null>(null);
  useEffect(() => {
    if (!capturing) return;
    const on = (e: KeyboardEvent) => {
      e.preventDefault();
      if (e.key === "Escape") return setCapturing(null);
      const k = keyFromEvent(e);
      const keys = { ...prefs.keys };
      (Object.keys(keys) as SeatCode[]).forEach((c) => {
        if (keys[c] === k) keys[c] = prefs.keys[capturing];
      });
      keys[capturing] = k;
      setPrefs({ keys });
      setCapturing(null);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [capturing, prefs.keys]);

  return (
    <Panel
      title="Buzzer keys"
      action={
        <button className="text-xs text-muted-foreground hover:text-foreground" onClick={resetKeys} data-testid="button-reset-keys">
          Restore defaults
        </button>
      }
    >
      <div className="p-4">
        <div className="grid sm:grid-cols-2 gap-x-8">
          {(["A", "B"] as const).map((t) => (
            <div key={t}>
              {SEAT_CODES.filter((c) => c.startsWith(t)).map((c) => (
                <div key={c} className="flex items-center h-10 border-b gap-3 text-sm">
                  <span className="font-mono text-xs w-10">{c}</span>
                  <span className="flex-1 text-muted-foreground">{SEAT_LABEL[c]}</span>
                  <button
                    data-testid={`button-key-${c}`}
                    onClick={() => setCapturing(c)}
                    className={cn("min-w-[72px] h-8 px-2 border rounded-sm font-mono text-xs", capturing === c && "border-signal text-signal sb-pulse")}
                  >
                    {capturing === c ? "Press key" : keyLabel(prefs.keys[c])}
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
        <p className="text-[11.5px] text-muted-foreground mt-3">USB buzzer systems that emulate a keyboard work the same way: press a buzzer while a seat is waiting for a key. Esc cancels.</p>
      </div>
    </Panel>
  );
}

function Calibration() {
  const prefs = usePrefs();
  const { recordEvent } = usePlayer();
  const [waitingKey, setWaitingKey] = useState(false);
  const [lastSeat, setLastSeat] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [micState, setMicState] = useState<"idle" | "listening" | "denied">("idle");
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!waitingKey) return;
    const on = (e: KeyboardEvent) => {
      const k = keyFromEvent(e);
      const seat = (Object.keys(prefs.keys) as SeatCode[]).find((c) => prefs.keys[c] === k);
      if (seat) {
        e.preventDefault();
        setLastSeat(seat);
        setWaitingKey(false);
        setPrefs({ calKey: true });
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [waitingKey, prefs.keys]);

  useEffect(() => {
    if (prefs.calKey && prefs.calMic && !prefs.calibratedSent) {
      setPrefs({ calibratedSent: true });
      recordEvent({ type: "calibrated" });
    }
  }, [prefs.calKey, prefs.calMic, prefs.calibratedSent, recordEvent]);

  useEffect(() => () => stopRef.current(), []);

  const micTest = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      setMicState("listening");
      let heard = 0;
      let raf = 0;
      const stop = () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        setMicState("idle");
        setLevel(0);
      };
      stopRef.current = stop;
      const loop = () => {
        an.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        const l = peak / 128;
        setLevel(l);
        if (l > 0.12) heard++;
        if (heard > 12) {
          setPrefs({ calMic: true });
          stop();
          return;
        }
        raf = requestAnimationFrame(loop);
      };
      loop();
      window.setTimeout(() => stopRef.current === stop && stop(), 10000);
    } catch {
      setMicState("denied");
    }
  };

  return (
    <Panel title="Calibration">
      <div className="grid md:grid-cols-2">
        <div className="p-4 border-b md:border-b-0 md:border-r">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm font-medium flex-1">Buzzer test</span>
            {prefs.calKey && <Check className="w-4 h-4 text-ok" />}
          </div>
          <p className="text-xs text-muted-foreground mb-3">Press any configured buzzer key.</p>
          <div className="flex items-center gap-3">
            <Btn variant="line" data-testid="button-test-buzzer" onClick={() => setWaitingKey(true)}>
              {waitingKey ? "Waiting…" : "Start"}
            </Btn>
            {lastSeat && (
              <span className="font-mono text-sm" data-testid="text-buzzer-result">
                {lastSeat} · {SEAT_LABEL[lastSeat]}
              </span>
            )}
          </div>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm font-medium flex-1">Microphone test</span>
            {prefs.calMic && <Check className="w-4 h-4 text-ok" />}
          </div>
          <p className="text-xs text-muted-foreground mb-3">Say a short answer aloud, for example "mitochondria".</p>
          <div className="flex items-center gap-3">
            <Btn variant="line" data-testid="button-test-mic" disabled={micState === "listening"} onClick={() => void micTest()}>
              <Mic className="w-4 h-4" /> {micState === "listening" ? "Listening" : "Start"}
            </Btn>
            <div className="flex-1 h-2 bg-muted">
              <div className="h-full bg-foreground origin-left" style={{ transform: `scaleX(${Math.min(1, level * 3)})` }} />
            </div>
          </div>
          {micState === "denied" && <p className="text-xs text-destructive mt-2">Microphone access was blocked by the browser.</p>}
        </div>
      </div>
    </Panel>
  );
}

function Preferences() {
  const prefs = usePrefs();
  const toggle = useToggleTheme();
  return (
    <Panel title="Preferences">
      <div className="p-4 flex flex-wrap gap-8">
        <Field label="Appearance">
          <Seg
            testid="seg-theme"
            value={prefs.theme}
            onChange={(v) => v !== prefs.theme && toggle()}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </Field>
      </div>
    </Panel>
  );
}
