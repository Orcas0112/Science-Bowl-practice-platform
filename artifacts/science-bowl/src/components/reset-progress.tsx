import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetPlayerQueryKey, useResetProgress } from "@workspace/api-client-react";
import { Btn, Field, Panel } from "@/components/kit";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { usePlayer } from "@/lib/player";
import { useToast } from "@/hooks/use-toast";

const WORD = "RESET";

export function ResetProgress() {
  const { playerId } = usePlayer();
  const qc = useQueryClient();
  const { toast } = useToast();
  const reset = useResetProgress();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const show = (o: boolean) => {
    if (reset.isPending) return;
    setOpen(o);
    setTyped("");
  };
  return (
    <Panel title="Reset progress">
      <div className="p-4 grid gap-4 justify-items-start max-w-[70ch]">
        <p className="text-sm text-muted-foreground">Start your results over from zero. You keep every badge, card, frame, banner, title, buzzer and name color you have earned.</p>
        <Btn variant="line" onClick={() => show(true)} data-testid="button-reset-progress">Reset progress</Btn>
      </div>
      <Dialog open={open} onOpenChange={show}>
        <DialogContent className="max-w-lg">
          <DialogTitle className="font-display text-2xl">Reset your progress?</DialogTitle>
          <DialogDescription className="text-sm">You can't undo this yourself.</DialogDescription>
          <div className="grid gap-3 text-sm">
            <section>
              <h3 className="font-medium">Starts over</h3>
              <ul className="mt-1 list-disc pl-5 grid gap-1 text-muted-foreground">
                <li>Level, XP, accuracy, question history and missed questions</li>
                <li>Daily Challenge streak, and your numbers on the team page</li>
                <li>Progress toward badges you have not earned yet</li>
                <li>A practice or match you have begun will not count, and will not list its questions at the end</li>
              </ul>
            </section>
            <section>
              <h3 className="font-medium">Stays</h3>
              <ul className="mt-1 list-disc pl-5 grid gap-1 text-muted-foreground">
                <li>Badges and everything they gave you</li>
                <li>Your profile, team, recovery code and settings</li>
                <li>Your friends' results from games with you</li>
                <li>Today's Daily Challenge, if you have begun it. You cannot start it again</li>
              </ul>
            </section>
          </div>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (typed.trim().toUpperCase() !== WORD || reset.isPending) return;
              reset.mutate({ playerId }, {
                onSuccess: (p) => {
                  qc.setQueryData(getGetPlayerQueryKey(playerId), p);
                  void qc.invalidateQueries();
                  setOpen(false);
                  setTyped("");
                  toast({ title: "Progress reset", description: "Your badges are still here." });
                },
                onError: () => toast({ title: "Could not reset your progress", description: "Nothing was changed. Try again.", variant: "destructive" }),
              });
            }}
          >
            <Field label={`Type ${WORD} to confirm`}>
              <input autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} className="h-9 px-2 bg-card border border-input rounded-sm font-mono uppercase" data-testid="input-reset-confirm" />
            </Field>
            <div className="flex flex-wrap justify-end gap-2">
              <Btn type="button" variant="line" disabled={reset.isPending} onClick={() => show(false)}>Keep my progress</Btn>
              <Btn type="submit" disabled={typed.trim().toUpperCase() !== WORD || reset.isPending} data-testid="button-reset-confirm">{reset.isPending ? "Resetting…" : "Reset progress"}</Btn>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
