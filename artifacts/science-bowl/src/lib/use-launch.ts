import { useCreateMatch, getGetMatchQueryKey, type MatchConfig } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { usePlayer } from "./player";
import { getPrefs } from "./prefs";
import { unlockAudio } from "./speech";
import { useToast } from "@/hooks/use-toast";

export function useLaunch() {
  const create = useCreateMatch();
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const { playerId } = usePlayer();
  const { toast } = useToast();
  const launch = (config: MatchConfig) => {
    unlockAudio(); // inside the click, so the moderator may speak once the arena opens
    create.mutate(
      { data: { playerId, config: { ...config, voice: getPrefs().voiceURI ?? undefined } } },
      {
        onSuccess: (m) => {
          qc.setQueryData(getGetMatchQueryKey(m.id), m);
          navigate(`/arena/${m.id}`);
        },
        onError: (e) => toast({ title: "Could not start session", description: (e as Error).message, variant: "destructive" }),
      },
    );
  };
  return { launch, pending: create.isPending };
}
