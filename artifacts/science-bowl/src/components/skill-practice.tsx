import { useQuery } from "@tanstack/react-query";
import { Btn } from "@/components/kit";
import { usePlayer } from "@/lib/player";
import { usePractice } from "@/lib/practice";

/** Practice on one scientific skill: new questions while there are any, then heard ones. `left` and `total` are asked for when the page does not have them. */
export function SkillPractice({ skill, name, known }: { skill: number; name: string; known?: { left: number; total: number } }) {
  const { playerId } = usePlayer();
  const { countSkill, practiceSkill, pending } = usePractice();
  const q = useQuery({ queryKey: ["skill-left", playerId, skill], queryFn: () => countSkill(skill), enabled: !known, refetchOnMount: "always" });
  const have = known ?? q.data;
  if (q.isError) return <span role="alert" className="text-sm">Could not count the questions. <button type="button" className="underline underline-offset-4" onClick={() => void q.refetch()}>Try again</button></span>;
  if (!have) return <span className="text-xs text-muted-foreground">Counting questions…</span>;
  if (!have.total) return null;
  const fresh = have.left > 0, n = Math.min(5, fresh ? have.left : have.total);
  return (
    <Btn variant="line" disabled={pending} aria-label={`${name}: practice ${n} ${fresh ? "new" : "heard"} questions`} data-testid={`button-practice-skill-${skill}`} onClick={() => practiceSkill(skill, !fresh, n)}>
      {fresh ? (n === 1 ? "Try the last new question" : `Try ${n} new questions`) : `Practice ${n} you have heard before`}
    </Btn>
  );
}
