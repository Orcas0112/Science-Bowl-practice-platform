import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  useCreatePlayer,
  useGetPlayer,
  useRecordProfileEvent,
  getGetPlayerQueryKey,
  getListAchievementsQueryKey,
  type Player,
  type UnlockNotice,
  type ProfileEventInput,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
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
}

const PlayerCtx = createContext<Ctx | null>(null);
const ID_KEY = "sb.playerId";

export function usePlayer() {
  const c = useContext(PlayerCtx);
  if (!c) throw new Error("usePlayer outside provider");
  return c;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [playerId, setPlayerId] = useState<string | null>(() => localStorage.getItem(ID_KEY));
  /** A profile made a moment ago, which has no recovery code yet. */
  const [fresh, setFresh] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreatePlayer();
  const record = useRecordProfileEvent();
  const q = useGetPlayer(playerId ?? "", {
    query: { enabled: !!playerId, queryKey: getGetPlayerQueryKey(playerId ?? ""), retry: (n, err) => (err as { status?: number })?.status !== 404 && n < 2 },
  });

  useEffect(() => {
    const status = (q.error as { status?: number } | null)?.status;
    if (status === 404) {
      localStorage.removeItem(ID_KEY);
      setPlayerId(null);
    }
  }, [q.error]);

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

  if (!playerId) {
    const enter = (p: Player) => {
      localStorage.setItem(ID_KEY, p.id);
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
            <p className="mb-4">The practice server did not respond.</p>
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
    <PlayerCtx.Provider value={{ player: q.data, playerId, notify, recordEvent }}>{children}</PlayerCtx.Provider>
  );
}
