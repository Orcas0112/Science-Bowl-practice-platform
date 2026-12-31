import { useQueryClient } from "@tanstack/react-query";
import { getGetPlayerQueryKey, useUpdatePlayer, type PlayerUpdate, type Reward } from "@workspace/api-client-react";
import { usePlayer } from "./player";
import { useToast } from "@/hooks/use-toast";

export type Look = Pick<PlayerUpdate, "flair" | "frame" | "banner" | "buzzer" | "nameStyle">;

/** Changes what a player shows or sounds like: badge, frame, banner, buzzer, name color. */
export function useWear() {
  const { playerId, player } = usePlayer();
  const qc = useQueryClient();
  const { toast } = useToast();
  const update = useUpdatePlayer();
  const wear = (look: Look, done?: string) =>
    update.mutate({ playerId, data: look }, {
      onSuccess: (p) => {
        qc.setQueryData(getGetPlayerQueryKey(playerId), p);
        if (done) toast({ title: done });
      },
      onError: () => toast({ title: "Could not change that", variant: "destructive" }),
    });
  const using = (r: Reward) => (r.kind === "buzzer" ? player.buzzer : player.nameStyle) === r.id;
  const toggle = (r: Reward) => {
    const id = using(r) ? null : r.id;
    wear(r.kind === "buzzer" ? { buzzer: id } : { nameStyle: id });
  };
  return { wear, using, toggle, pending: update.isPending };
}
