import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  useCreatePlayer,
  useGetPlayer,
  useRecordProfileEvent,
  getGetPlayerQueryKey,
  getListAchievementsQueryKey,
  isRefusal,
  type Player,
  type UnlockNotice,
  type ProfileEventInput,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { forgetId, savedId, saveId } from "@/lib/identity";
import { switchedAway } from "@/lib/switched";
import { setPrefs } from "@/lib/prefs";
import { plateName } from "@/lib/plates";
import { element } from "@/lib/elements";
import { Onboarding } from "@/components/onboarding";
import { OfferCode } from "@/components/recovery-code";
import { Skeleton } from "@/components/ui/skeleton";

interface Ctx {
  player: Player;
  playerId: string;
  notify: (list: UnlockNotice[] | undefined) => void;
  recordEvent: (e: ProfileEventInput) => void;
  /** Puts another profile in place of this one. `isNew`: it was made just now and has no recovery code. */
  switchTo: (p: Player, isNew: boolean) => void;
}

const PlayerCtx = createContext<Ctx | null>(null);

export function usePlayer() {
  const c = useContext(PlayerCtx);
  if (!c) throw new Error("usePlayer outside provider");
  return c;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [playerId, setPlayerId] = useState<string | null>(savedId);
  /** A profile made a moment ago, which has no recovery code yet. */
  const [fresh, setFresh] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreatePlayer();
  const record = useRecordProfileEvent();
  const q = useGetPlayer(playerId ?? "", {
    query: { enabled: !!playerId, queryKey: getGetPlayerQueryKey(playerId ?? ""), retry: (n, err) => (err as { status?: number })?.status !== 404 && !isRefusal(err) && n < 2 },
  });

  const [, navigate] = useLocation();
  const switchTo = useCallback((p: Player, isNew: boolean) => {
    saveId(p.id);
    qc.clear(); // nothing of the old profile may show in the new one
    qc.setQueryData(getGetPlayerQueryKey(p.id), p);
    setPrefs({ calKey: false, calMic: false, calibratedSent: false }); // each player tests the buzzer and microphone themself
    setFresh(isNew);
    setPlayerId(p.id);
    navigate("/", { replace: true });
  }, [qc, navigate]);

  /** Another tab switched to a different profile. This one stops, so that two profiles never mix. */
  const [away, setAway] = useState(false);
  useEffect(() => {
    const look = () => setAway(switchedAway(playerId, savedId()));
    window.addEventListener("storage", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.removeEventListener("storage", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [playerId]);

  useEffect(() => {
    const status = (q.error as { status?: number } | null)?.status;
    if (status === 404) {
      if (savedId() === playerId) forgetId();
      setPlayerId(null);
    }
  }, [q.error, playerId]);

  const notify = useCallback(
    (list: UnlockNotice[] | undefined) => {
      for (const a of list ?? []) {
        const gets = [a.plate && plateName(a.plate), a.reward?.name].filter(Boolean);
        toast({ title: "Award earned", description: `${a.title}${gets.length ? ` · You got: ${gets.join(" and ")}` : a.card ? ` · New card: ${element(a.card.element).name}` : ""}` });
      }
      if (list?.length && playerId) void qc.invalidateQueries({ queryKey: getListAchievementsQueryKey(playerId) });
    },
    [toast, qc, playerId],
  );

  const recordFn = record.mutate;
  const recordEvent = useCallback(
    (e: ProfileEventInput) => {
      if (!playerId) return;
      recordFn({ playerId, data: e }, { onSuccess: (r) => notify(r.newAchievements) });
    },
    [playerId, recordFn, notify],
  );

  if (away)
    return (
      <div className="min-h-[100dvh] grid place-items-center p-6" data-testid="panel-switched-away">
        <div className="max-w-sm">
          <h1 className="text-2xl font-semibold mb-2">This device now uses another profile</h1>
          <p className="mb-5 text-muted-foreground">You switched profiles in another tab.</p>
          <button className="h-11 px-4 bg-primary text-primary-foreground rounded-sm font-medium" onClick={() => window.location.assign(import.meta.env.BASE_URL)}>Continue with that profile</button>
        </div>
      </div>
    );

  if (!playerId) {
    const enter = (p: Player) => {
      saveId(p.id);
      qc.setQueryData(getGetPlayerQueryKey(p.id), p);
      setPlayerId(p.id);
    };
    return (
      <Onboarding
        onRecovered={enter}
        pending={create.isPending}
        error={create.isError ? "Could not create profile. Try again." : null}
        onSubmit={(nickname, initials) =>
          create.mutate(
            { data: { nickname, initials } },
            {
              onSuccess: (p) => {
                setFresh(true);
                enter(p);
              },
            },
          )
        }
      />
    );
  }

  if (!q.data) {
    if (q.isError && (q.error as { status?: number })?.status !== 404) {
      return (
        <div className="min-h-[100dvh] grid place-items-center p-6">
          <div className="max-w-sm text-sm">
            <div className="label-caps mb-2">Connection</div>
            <p className="mb-4">{(isRefusal(q.error) && (q.error as { data?: { error?: string } }).data?.error) || "The practice server did not respond."}</p>
            <button data-testid="button-retry-player" className="h-9 px-4 bg-primary text-primary-foreground rounded-sm" onClick={() => q.refetch()}>
              Retry
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-[100dvh] p-6 space-y-3 max-w-5xl mx-auto">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (fresh) return <OfferCode playerId={playerId} onDone={() => setFresh(false)} />;

  return (
    <PlayerCtx.Provider key={playerId} value={{ player: q.data, playerId, notify, recordEvent, switchTo }}>{children}</PlayerCtx.Provider>
  );
}
