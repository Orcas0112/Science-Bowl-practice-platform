import { previewMatch, type MatchConfig } from "@workspace/api-client-react";
import { usePlayer } from "./player";
import { useLaunch } from "./use-launch";

/** Sessions that start from what a player has already done. */
export function usePractice() {
  const { playerId, player } = usePlayer();
  const { launch, pending } = useLaunch();
  const base = {
    presentation: "voice" as const, answerMethod: "typed" as const, answerSeconds: 8, audioEnabled: true,
    seats: [{ code: "A-C" as const, type: "human" as const, name: player.nickname }], teamAName: `${player.nickname}'s team`,
  };
  /** Exactly these questions again. */
  const review = (ids: string[]) => {
    const questionIds = [...new Set(ids)].slice(0, 100);
    launch({ ...base, mode: "review", questionIds, questionCount: questionIds.length });
  };
  const onTopics = (topics: string[], status: MatchConfig["status"], questionCount: number): MatchConfig => ({ ...base, mode: "custom", topics: [...new Set(topics)], status, questionCount });
  /** How many toss-ups on these topics are new to the player, and how many are not. */
  const countOn = async (topics: string[]) => {
    const { available, heard } = await previewMatch({ playerId, config: onTopics(topics, "any", 5) });
    return { fresh: available - heard, heard };
  };
  /** New questions only, or heard ones only: which of the two is always the player's choice. */
  const practiceOn = (topics: string[], heard: boolean, count: number) => launch(onTopics(topics, heard ? "heard" : "unseen", count));
  /** Questions like this one. What it will be made of is asked first, so the player can be told. */
  const likeConfig = (questionId: string, heard = false, questionCount = 5): MatchConfig => ({ ...base, mode: "custom", similarTo: { questionId, heard }, questionCount });
  const planLike = async (questionId: string) => (await previewMatch({ playerId, config: likeConfig(questionId) })).similar ?? null;
  const like = (questionId: string, heard: boolean, count: number) => launch(likeConfig(questionId, heard, count));
  /** One new question on the same concept, from the sets of the session it was missed in. */
  const onConcept = (questionId: string, sets: number[]) => launch({ ...base, mode: "custom", similarTo: { questionId, concept: true }, sets, questionCount: 1 });
  return { review, countOn, practiceOn, planLike, like, onConcept, pending };
}
