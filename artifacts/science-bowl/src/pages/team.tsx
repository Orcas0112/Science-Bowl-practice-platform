import { useEffect, useRef, useState, type ReactNode } from "react";
import { Copy } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetMyTeamQueryKey, useCreateTeam, useGetMyTeam, useJoinTeam, useLeaveTeam, useLookUpTeam, useRemoveTeammate, useReplaceTeamCode,
  type MyTeam, type Team, type Teammate,
} from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { Btn, ErrorRow, Panel } from "@/components/kit";
import { InviteFirst, TeamNumbers } from "@/components/team-summary";
import { FlairBadge } from "@/components/flair";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { useToast } from "@/hooks/use-toast";
import { apiErrorMessage } from "./multiplayer";

const SHARED = "Your teammates will see your nickname and badge, how much you practiced, and your first-chance results, including practice and rooms from before you joined. The page also shows how many players find a topic weak, which topics nobody has practiced lately, how long ago someone last did, and on which topics nobody buzzed when you played rooms together, all without names. They never see which questions you missed.";
const INPUT = "h-11 w-full min-w-0 px-3 bg-background border border-input rounded-sm text-base focus:outline-none focus:ring-2 focus:ring-ring";
const Wrong = ({ error }: { error: unknown }) => (error ? <p role="alert" className="text-sm text-destructive">{apiErrorMessage(error)}</p> : null);

/** The answer to every change is the team as it is now. */
function useTeamCache() {
  const { playerId } = usePlayer();
  const qc = useQueryClient();
  const key = getGetMyTeamQueryKey(playerId);
  return {
    playerId,
    show: async (team: Team | null) => {
      await qc.cancelQueries({ queryKey: key }); // an older answer still on its way must not replace this one
      qc.setQueryData<MyTeam>(key, { team });
    },
    /** After an error, what is on screen may be out of date. */
    refresh: () => void qc.invalidateQueries({ queryKey: key }),
  };
}

function Create() {
  const { playerId, show, refresh } = useTeamCache();
  const create = useCreateTeam();
  const [name, setName] = useState("");
  return (
    <Panel title="Create a team">
      <form
        className="p-5 grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && !create.isPending) create.mutate({ data: { playerId, name: name.trim() } }, { onSuccess: show, onError: refresh });
        }}
      >
        <p className="text-sm text-muted-foreground">You get a code for your teammates to join with.</p>
        <label className="grid gap-1.5 text-sm font-medium">
          Team name
          <input data-testid="input-team-name" value={name} maxLength={30} autoComplete="off" onChange={(e) => setName(e.target.value)} className={INPUT} />
        </label>
        <p className="text-sm">{SHARED}</p>
        <Wrong error={create.error} />
        <Btn type="submit" className="h-11" disabled={!name.trim() || create.isPending} data-testid="button-create-team">{create.isPending ? "Creating…" : "Create team"}</Btn>
      </form>
    </Panel>
  );
}

function Join() {
  const { playerId, show, refresh } = useTeamCache();
  const look = useLookUpTeam();
  const join = useJoinTeam();
  const [code, setCode] = useState("");
  const found = look.data;
  const clear = () => { look.reset(); join.reset(); };
  if (found)
    return (
      <Panel title="Join a team">
        <div className="p-5 grid gap-4" data-testid="panel-confirm-join">
          <div>
            <h2 className="font-display text-2xl font-semibold break-words">{found.name}</h2>
            <p className="text-sm text-muted-foreground">{found.size === 1 ? "1 player" : `${found.size} players`}</p>
          </div>
          <p>{SHARED}</p>
          <p className="text-sm text-muted-foreground">You can leave at any time. Your own record stays with you. <a href={`${import.meta.env.BASE_URL}settings#privacy`} target="_blank" rel="noreferrer" className="underline underline-offset-4">What others can see</a></p>
          <Wrong error={join.error} />
          <div className="flex flex-wrap gap-2">
            <Btn className="h-11" disabled={join.isPending} data-testid="button-confirm-join" onClick={() => join.mutate({ data: { playerId, code } }, { onSuccess: show, onError: refresh })}>
              {join.isPending ? "Joining…" : "Agree and join"}
            </Btn>
            <Btn className="h-11" variant="line" disabled={join.isPending} data-testid="button-cancel-join" onClick={clear}>Do not join</Btn>
          </div>
        </div>
      </Panel>
    );
  return (
    <Panel title="Join a team">
      <form
        className="p-5 grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 6 && !look.isPending) look.mutate({ data: { playerId, code } });
        }}
      >
        <label className="grid gap-3 text-sm text-muted-foreground">
          Enter the 6-character code from your teammate.
          <input
            data-testid="input-team-code"
            value={code}
            autoComplete="off"
            autoCapitalize="characters"
            onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)); if (look.isError) look.reset(); }}
            className="h-16 w-full min-w-0 px-4 bg-background text-foreground border border-input rounded-sm font-mono text-3xl tracking-[0.35em] text-center focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
        <Wrong error={look.error} />
        <Btn type="submit" className="h-11" disabled={code.length !== 6 || look.isPending} data-testid="button-find-team">{look.isPending ? "Looking…" : "Find team"}</Btn>
        <p className="text-xs text-muted-foreground">You see the team before you join it.</p>
      </form>
    </Panel>
  );
}

/** Asks once more before something that cannot be taken back. */
function Sure({ ask, yes, busy, onYes, onNo, testid }: { ask: ReactNode; yes: string; busy: boolean; onYes: () => void; onNo: () => void; testid: string }) {
  return (
    <div className="grid gap-3 basis-full">
      <p className="text-sm">{ask}</p>
      <div className="flex flex-wrap gap-2">
        <Btn disabled={busy} onClick={onYes} data-testid={testid}>{busy ? "One moment…" : yes}</Btn>
        <Btn variant="line" disabled={busy} onClick={onNo}>Cancel</Btn>
      </div>
    </div>
  );
}

function Mate({ m, manage }: { m: Teammate; manage: boolean }) {
  const { playerId, show, refresh } = useTeamCache();
  const remove = useRemoveTeammate();
  const [asking, setAsking] = useState(false);
  return (
    <li className="px-4 py-2.5 border-b last:border-b-0 flex flex-wrap items-center gap-3" data-testid={`teammate-${m.id}`}>
      <span className="w-8 h-8 shrink-0 grid place-items-center font-display font-semibold text-sm text-background" style={{ background: m.color }} aria-hidden>{m.initials}</span>
      <FlairBadge flair={m.flair} className="w-8 h-8" />
      <span className="flex-1 min-w-0">
        <span className="block font-medium break-words">{m.nickname}{m.you && <span className="font-normal text-muted-foreground"> (you)</span>}</span>
        {m.leader && <span className="block text-xs text-muted-foreground">Leader</span>}
      </span>
      {manage && !m.you && !asking && <Btn variant="ghost" onClick={() => setAsking(true)} aria-label={`Remove ${m.nickname}`} data-testid="button-remove-teammate">Remove</Btn>}
      {asking && (
        <Sure
          ask={<>Remove {m.nickname} from the team? The team code changes too, so the old one cannot be used to come back.</>}
          yes="Remove" busy={remove.isPending} testid="button-confirm-remove" onNo={() => setAsking(false)}
          onYes={() => remove.mutate({ data: { playerId, memberId: m.id } }, { onSuccess: show, onError: refresh })}
        />
      )}
      <Wrong error={remove.error} />
    </li>
  );
}

function MyTeamView({ team, onLeave }: { team: Team; onLeave: (leaving: boolean) => void }) {
  const { playerId, show, refresh } = useTeamCache();
  const { toast } = useToast();
  const replace = useReplaceTeamCode();
  const leave = useLeaveTeam();
  const [asking, setAsking] = useState<"code" | "leave" | null>(null);
  const alone = team.members.length === 1;
  const copy = () =>
    navigator.clipboard.writeText(team.code).then(() => toast({ title: "Team code copied" }), () => toast({ title: "Copy failed", description: `The code is ${team.code}` }));
  return (
    <>
      <PageHeader title={team.name} meta={`${team.members.length} of ${team.max} players`} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 mb-6">
        {alone ? <InviteFirst /> : <TeamNumbers members={team.members.map((m) => m.id).sort().join()} onGone={() => void show(null).then(refresh)} />}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-6 items-start">
        <Panel title="Players">
          <ul>{team.members.map((m) => <Mate key={m.id} m={m} manage={team.leader} />)}</ul>
        </Panel>
        <div className="grid gap-6">
          <Panel title="Team code">
            <div className="p-5 grid gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-3xl font-semibold tracking-[0.2em]" data-testid="text-team-code">{team.code}</span>
                <Btn variant="line" onClick={() => void copy()} data-testid="button-copy-code"><Copy className="w-4 h-4" /> Copy</Btn>
              </div>
              <p className="text-sm text-muted-foreground">Teammates open Team, then Join a team, and enter this code. Share it only with people you want in the team.</p>
              {team.leader && (asking === "code" ? (
                <Sure
                  ask="Replace the code? The old one stops working right away. Everyone in the team stays."
                  yes="Replace the code" busy={replace.isPending} testid="button-confirm-code" onNo={() => setAsking(null)}
                  onYes={() => replace.mutate({ data: { playerId } }, { onSuccess: (t) => show(t).then(() => setAsking(null)), onError: refresh })}
                />
              ) : (
                <Btn variant="line" className="justify-self-start" onClick={() => setAsking("code")} data-testid="button-replace-team-code">Replace the code</Btn>
              ))}
              <Wrong error={replace.error} />
            </div>
          </Panel>
          <Panel title="Leave">
            <div className="p-5 grid gap-4">
              {asking === "leave" ? (
                <Sure
                  ask={alone ? "Leave the team? Nobody else is in it, so the team is deleted." : team.leader ? "Leave the team? The player who has been here longest after you becomes the leader. Your own record stays with you." : "Leave the team? Your own record stays with you."}
                  yes="Leave the team" busy={leave.isPending} testid="button-confirm-leave" onNo={() => setAsking(null)}
                  onYes={() => {
                    onLeave(true);
                    leave.mutate({ data: { playerId } }, { onSuccess: () => show(null), onError: () => { onLeave(false); refresh(); } });
                  }}
                />
              ) : (
                <Btn variant="line" className="justify-self-start" onClick={() => setAsking("leave")} data-testid="button-leave-team">Leave the team</Btn>
              )}
              <Wrong error={leave.error} />
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

export default function TeamPage() {
  const { playerId } = usePlayer();
  const q = useGetMyTeam(playerId, { query: { queryKey: getGetMyTeamQueryKey(playerId), refetchOnMount: "always", refetchInterval: 30_000, refetchOnWindowFocus: true } });
  // A player who is taken out of the team while looking at it is told so. One who leaves by the button knows.
  const last = useRef<{ name: string; alone: boolean } | null>(null), leaving = useRef(false);
  const [lost, setLost] = useState<{ name: string; alone: boolean } | null>(null);
  const team = q.data?.team;
  useEffect(() => {
    if (team) { last.current = { name: team.name, alone: team.members.length === 1 }; setLost(null); }
    else if (team === null && last.current) { if (!leaving.current) setLost(last.current); last.current = null; leaving.current = false; }
  }, [team]);
  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {q.isLoading ? (
        <><PageHeader title="Team" /><Skeleton className="h-64" /></>
      ) : !q.data ? (
        <><PageHeader title="Team" /><Panel><ErrorRow onRetry={() => q.refetch()} what="your team" error={q.error} /></Panel></>
      ) : q.data.team ? (
        <MyTeamView key={q.data.team.members.find((m) => m.you)?.id} team={q.data.team} onLeave={(x) => (leaving.current = x)} />
      ) : (
        <>
          <PageHeader title="Team" meta="Practice together with the people you compete with." />
          {lost && <p role="status" className="border bg-card px-4 py-3 mb-6 break-words" data-testid="text-team-lost">You are no longer in the team {lost.name}. Your own record stays with you.{!lost.alone && " To come back, ask for the newest team code."}</p>}
          <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-6 items-start"><Join /><Create /></div>
        </>
      )}
    </div>
  );
}
