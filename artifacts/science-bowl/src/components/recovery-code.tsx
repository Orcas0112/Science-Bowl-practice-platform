import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetRecoveryCodeQueryKey, useMakeRecoveryCode } from "@workspace/api-client-react";
import { Btn } from "./kit";
import { Mark } from "./mark";

/** Makes a code and shows it, this once. `replaces`: the player has one already, which would stop working. */
export function MakeCode({ playerId, replaces = false, onMade }: { playerId: string; replaces?: boolean; onMade?: () => void }) {
  const make = useMakeRecoveryCode();
  const qc = useQueryClient();
  const [sure, setSure] = useState(false);
  const start = () => make.mutate({ playerId }, {
    onSuccess: () => {
      setSure(false);
      onMade?.();
    },
    // Also after an error: the code may have been made and only the answer lost.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: getGetRecoveryCodeQueryKey(playerId) });
    },
  });
  const made = make.data;
  if (made && !make.isPending)
    return (
      <div role="status" className="border bg-plate p-4 grid gap-3" data-testid="panel-new-code">
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Nickname</dt>
            <dd className="text-lg font-medium break-words">{made.nickname}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Recovery code</dt>
            <dd className="font-mono text-3xl font-semibold tracking-wider" data-testid="text-recovery-code">{`${made.code.slice(0, 3)} ${made.code.slice(3)}`}</dd>
          </div>
        </dl>
        <p className="text-sm">Write both down now. The code is shown only this once. Anyone who has both can open your profile, so keep them to yourself.</p>
      </div>
    );
  return (
    <div className="grid gap-3 justify-items-start">
      {sure ? (
        <>
          <p className="text-sm">Your old code will stop working right away.</p>
          <div className="flex flex-wrap gap-2">
            <Btn disabled={make.isPending} onClick={start} data-testid="button-replace-code">{make.isPending ? "Making it…" : "Replace my code"}</Btn>
            <Btn variant="line" disabled={make.isPending} onClick={() => setSure(false)}>Keep the old one</Btn>
          </div>
        </>
      ) : (
        <Btn variant={replaces ? "line" : undefined} disabled={make.isPending} onClick={() => (replaces ? setSure(true) : start())} data-testid="button-make-code">
          {make.isPending ? "Making it…" : replaces ? "Make a new code" : "Create my code"}
        </Btn>
      )}
      {make.isError && <p role="alert" className="text-sm text-destructive">{(make.error as { data?: { error?: string } } | null)?.data?.error ?? (replaces ? "The server did not answer, so your old code may no longer work. Make a new one." : "Could not make a code. Try again.")}</p>}
    </div>
  );
}

/** Offered once, right after a profile is made. */
export function OfferCode({ playerId, onDone }: { playerId: string; onDone: () => void }) {
  const [made, setMade] = useState(false);
  return (
    <div className="min-h-[100dvh] grid place-items-center p-6">
      <div className="w-full max-w-md grid gap-5">
        <Mark className="w-7 h-7" />
        <div>
          <h1 className="text-3xl font-semibold mb-2">Keep your profile safe</h1>
          <p className="text-muted-foreground">With a recovery code you can get your results and badges back on a new phone or computer.</p>
        </div>
        <MakeCode playerId={playerId} onMade={() => setMade(true)} />
        <button type="button" className="justify-self-start underline underline-offset-4 py-1" onClick={onDone} data-testid="button-offer-done">{made ? "I wrote it down, continue" : "Skip for now"}</button>
        <p className="text-xs text-muted-foreground">{made ? "You can make a new code in Settings." : "You can also do this later in Settings."}</p>
      </div>
    </div>
  );
}
