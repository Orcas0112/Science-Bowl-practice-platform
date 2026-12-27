import { useRef, useState } from "react";
import { previewMatch, type MatchConfig } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { usePlayer } from "./player";
import { unlockAudio } from "./speech";
import { useLaunch } from "./use-launch";

/** Sessions that start from what a player has already done. */
export function usePractice() {
  const { playerId, player } = usePlayer();
  const { launch, pending } = useLaunch();
  const { toast } = useToast();
  const [looking, setLooking] = useState(false);
  const busy = useRef(false);
  const base = {
    presentation: "voice" as const, answerMethod: "typed" as const, answerSeconds: 8, audioEnabled: true,
    seats: [{ code: "A-C" as const, type: "human" as const, name: player.nickname }], teamAName: `${player.nickname}'s team`,
  };
  /** Exactly these questions again. */
  const review = (ids: string[]) => {
    const questionIds = [...new Set(ids)].slice(0, 100);
    launch({ ...base, mode: "review", questionIds, questionCount: questionIds.length });
  };
  /** Questions not heard before, on the same topics, from every set. */
  const similar = async (topics: string[], questionCount = 5) => {
    if (busy.current) return;
    busy.current = true;
    setLooking(true);
    unlockAudio(); // still inside the click
    const config: MatchConfig = { ...base, mode: "custom", topics: [...new Set(topics)], status: "unseen", questionCount };
    const fresh = await previewMatch({ playerId, config }).catch(() => null);
    if (fresh?.available === 0) {
      toast({ title: "You have heard every question on this topic", description: "Here are some of them again." });
      config.status = "any";
    }
    launch(config);
    busy.current = false;
    setLooking(false);
  };
  /** Questions like this one. What it will be made of is asked first, so the player can be told. */
  const likeConfig = (questionId: string, heard = false, questionCount = 5): MatchConfig => ({ ...base, mode: "custom", similarTo: { questionId, heard }, questionCount });
  const planLike = async (questionId: string) => (await previewMatch({ playerId, config: likeConfig(questionId) })).similar ?? null;
  const like = (questionId: string, heard: boolean, count: number) => launch(likeConfig(questionId, heard, count));
  return { review, similar, planLike, like, pending: pending || looking };
}
