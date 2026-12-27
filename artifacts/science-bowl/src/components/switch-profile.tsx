import { useState } from "react";
import { getGetRecoveryCodeQueryKey, useCreatePlayer, useGetRecoveryCode } from "@workspace/api-client-react";
import { Btn, ErrorRow, Panel } from "@/components/kit";
import { Recover, Register } from "@/components/onboarding";
import { MakeCode } from "@/components/recovery-code";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayer } from "@/lib/player";
import { apiErrorMessage } from "@/pages/multiplayer";

/** This device remembers one profile. Before it is replaced, the player hears what they need to come back to it. */
export function SwitchProfile() {
  const { player, playerId, switchTo } = usePlayer();
  const [step, setStep] = useState<"closed" | "warn" | "open" | "new">("closed");
  const info = useGetRecoveryCode(playerId, { query: { queryKey: getGetRecoveryCodeQueryKey(playerId), enabled: step !== "closed" } });
  const create = useCreatePlayer();
  const has = info.data?.nickname;
  const back = () => { create.reset(); setStep("warn"); };
  return (
    <Panel title="Switch profile">
      <div className="p-4 grid gap-4 max-w-[70ch]" data-testid="panel-switch-profile">
        {step === "closed" && (
          <>
            <p className="text-sm text-muted-foreground">Open another profile on this device, or start a new one. Profiles stay separate: results, badges and teams are never combined.</p>
            <Btn variant="line" className="justify-self-start" onClick={() => setStep("warn")} data-testid="button-switch-profile">Switch profile</Btn>
          </>
        )}
        {step === "warn" && (
          <>
            <div role="alert" className="border border-signal p-4 grid gap-3">
              <p><span className="font-medium break-words">After you switch, {player.nickname} can only be opened again on this device with its own recovery code.</span> Nobody can look the code up for you.</p>
              {info.isError && !info.data ? <ErrorRow onRetry={() => void info.refetch()} what="your recovery code" error={info.error} /> : info.isLoading ? <Skeleton className="h-9 w-36" /> : (
                <>
                  <p className="text-sm" data-testid="text-switch-code">
                    {has ? <>This profile has a code. It goes with the nickname <span className="font-medium break-words">{has}</span>. If you did not write it down, make a new one now.</> : "This profile has no recovery code yet. Make one now and write it down."}
                  </p>
                  <MakeCode playerId={playerId} replaces={!!has} />
                </>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn variant="line" onClick={() => setStep("open")} data-testid="button-open-other">Open another profile</Btn>
              <Btn variant="line" onClick={() => setStep("new")} data-testid="button-start-new">Start a new profile</Btn>
              <Btn variant="ghost" onClick={() => setStep("closed")} data-testid="button-stay">Stay with {player.nickname}</Btn>
            </div>
          </>
        )}
        {step === "open" && (
          <Recover title="Open another profile" back="Go back" onBack={back} onRecovered={(p) => switchTo(p, false)}>
            You stay with {player.nickname} until the other profile opens. Saved practice choices and buzzer keys belong to this device, so both profiles use them.
          </Recover>
        )}
        {step === "new" && (
          <Register title="Start a new profile" pending={create.isPending} error={create.isError ? apiErrorMessage(create.error) : null}
            onSubmit={(nickname, initials) => create.mutate({ data: { nickname, initials } }, { onSuccess: (p) => switchTo(p, true) })}>
            <button type="button" className="mt-6 text-sm underline underline-offset-4 py-1" onClick={back} data-testid="button-new-back">Go back</button>
            <p className="mt-4 text-xs text-muted-foreground">It starts empty. Saved practice choices and buzzer keys belong to this device, so both profiles use them.</p>
          </Register>
        )}
      </div>
    </Panel>
  );
}
