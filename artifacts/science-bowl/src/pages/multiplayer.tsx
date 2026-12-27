import { useState } from "react";
import { useLocation } from "wouter";
import { ArrowRight, Plus } from "lucide-react";
import { useCreateRoom, useJoinRoom } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shell";
import { Btn, Panel } from "@/components/kit";
import { usePlayer } from "@/lib/player";
import { unlockAudio } from "@/lib/speech";
import { useToast } from "@/hooks/use-toast";

export function apiErrorMessage(e: unknown) {
  const err = e as { data?: { error?: string } | null; message?: string };
  return err?.data?.error ?? err?.message ?? "Something went wrong";
}

export default function MultiplayerPage() {
  const { playerId, player } = usePlayer();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [code, setCode] = useState(() => (new URLSearchParams(window.location.search).get("code") ?? "").toUpperCase().slice(0, 6));
  const create = useCreateRoom();
  const join = useJoinRoom();
  const valid = /^[A-Z0-9]{6}$/.test(code);

  const onCreate = () => {
    unlockAudio();
    create.mutate(
      { data: { playerId } },
      {
        onSuccess: (room) => navigate(`/multiplayer/${room.code}`),
        onError: (e) => toast({ title: "Could not create room", description: apiErrorMessage(e), variant: "destructive" }),
      },
    );
  };
  const onJoin = () => {
    if (!valid) return;
    unlockAudio();
    join.mutate(
      { code, data: { playerId } },
      {
        onSuccess: (room) => navigate(`/multiplayer/${room.code}`),
        onError: (e) => toast({ title: "Could not join", description: apiErrorMessage(e), variant: "destructive" }),
      },
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <PageHeader title="Multiplayer" meta={`Live rooms · playing as ${player.nickname}`} />
      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-6">
        <Panel title="Join a room">
          <div className="p-5 grid grid-cols-[minmax(0,1fr)] gap-4">
            <p className="text-sm text-muted-foreground">Enter the 6-character code your host shared.</p>
            <input
              data-testid="input-room-code"
              value={code}
              autoFocus={!!code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              onKeyDown={(e) => e.key === "Enter" && onJoin()}
              placeholder="ABC123"
              maxLength={6}
              className="h-16 w-full min-w-0 px-4 bg-background border border-input rounded-sm font-mono text-3xl tracking-[0.35em] uppercase text-center focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <Btn data-testid="button-join-room" disabled={!valid || join.isPending} onClick={onJoin} className="h-11">
              {join.isPending ? "Joining…" : "Join room"} <ArrowRight className="w-4 h-4" />
            </Btn>
          </div>
        </Panel>
        <Panel title="Host a room">
          <div className="p-5 grid grid-cols-[minmax(0,1fr)] gap-4">
            <p className="text-sm text-muted-foreground">
              Open a lobby, invite friends, assign seats on two teams of up to four, and run a server-moderated match. Computer players can fill
              empty seats.
            </p>
            <ul className="text-[12.5px] font-mono text-muted-foreground grid gap-1 border-l-2 border-team-a pl-3">
              <li>Friendly, regional or national format</li>
              <li>Automatic or human moderator</li>
              <li>Every device hears the same moderator in step</li>
            </ul>
            <Btn data-testid="button-create-room" disabled={create.isPending} onClick={onCreate} className="h-11 mt-auto">
              <Plus className="w-4 h-4" /> {create.isPending ? "Creating…" : "Create room"}
            </Btn>
          </div>
        </Panel>
      </div>
    </div>
  );
}
