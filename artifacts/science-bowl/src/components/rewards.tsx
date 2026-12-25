import { BadgeCheck, Check, Palette, Volume2 } from "lucide-react";
import { Link } from "wouter";
import type { Reward, UnlockNotice } from "@workspace/api-client-react";
import { AchievementIcon } from "@/components/achievement-icon";
import { Btn } from "@/components/kit";
import { NameFrame, Plate } from "@/components/name-frame";
import { playBuzzer, unlockBuzzers } from "@/lib/buzzers";
import { element } from "@/lib/elements";
import { plateName, PLATES } from "@/lib/plates";
import { usePlayer } from "@/lib/player";
import { useWear } from "@/lib/use-wear";

const small = "h-8 px-2.5 text-[12.5px]";

/** Try and use one earned reward. */
export function RewardButton({ reward }: { reward: Reward }) {
  const { using, toggle, pending } = useWear();
  const on = using(reward), buzzer = reward.kind === "buzzer";
  return (
    <span className="inline-flex gap-1.5">
      {buzzer && (
        <Btn variant="line" className={small} aria-label={`Hear ${reward.name}`} data-testid={`button-hear-${reward.id}`} onClick={() => { unlockBuzzers(); playBuzzer(reward.id); }}>
          <Volume2 className="w-3.5 h-3.5" /> Hear it
        </Btn>
      )}
      <Btn variant={on ? "line" : "solid"} className={small} disabled={pending} aria-pressed={on} data-testid={`button-use-${reward.id}`} onClick={() => { if (buzzer && !on) { unlockBuzzers(); playBuzzer(reward.id); } toggle(reward); }}>
        {on ? <><Check className="w-3.5 h-3.5" /> Using {reward.name}</> : <>Use {reward.name}</>}
      </Btn>
    </span>
  );
}

/** Put on or take off an earned picture frame. */
export function PlateButton({ plate, onWear }: { plate: string; onWear?: () => void }) {
  const { player } = usePlayer();
  const { wear, pending } = useWear();
  const on = player.frame?.plate === plate;
  return (
    <Btn variant={on ? "line" : "solid"} className={small} disabled={pending} aria-pressed={on} aria-label={`${on ? "Using" : "Use frame"}: ${PLATES[plate]?.label ?? plate}`} data-testid={`button-plate-${plate}`} onClick={() => { wear({ frame: on ? null : `plate-${plate}` }); if (!on) onWear?.(); }}>
      {on ? <><Check className="w-3.5 h-3.5" /> Using</> : "Use frame"}
    </Btn>
  );
}

/** What a reward is, before it is earned. */
export function RewardLabel({ reward }: { reward: Reward }) {
  const { player } = usePlayer();
  return (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      {reward.kind === "buzzer" ? <Volume2 className="w-3.5 h-3.5 shrink-0" /> : <Palette className="w-3.5 h-3.5 shrink-0" />}
      {reward.kind === "name" ? <NameFrame nameStyle={reward.id} className="font-semibold">{player.nickname}</NameFrame> : reward.name}
    </span>
  );
}

/** Awards just earned, each with what it gives and a button to use it at once. */
export function Unlocks({ list }: { list: UnlockNotice[] }) {
  const { player } = usePlayer();
  const { wear, pending } = useWear();
  if (!list.length) return null;
  return (
    <div className="border-t pt-3 grid gap-4 text-left">
      {[...list].sort((x, y) => Number(!!y.plate) - Number(!!x.plate) || Number(!!y.reward) - Number(!!x.reward)).map((a) => {
        const worn = player.flair?.id === a.id;
        return (
          <div key={a.id} className="flex gap-3" data-testid={`notice-achievement-${a.id}`}>
            <AchievementIcon icon={a.icon} tier={a.tier} art={a.art} category={a.card ? undefined : "milestone"} className="w-12 h-12" />
            <div className="min-w-0 grid gap-1.5 justify-items-start">
              <div>
                <div className="text-sm font-medium">
                  {a.title} <span className="font-mono text-[10.5px] text-muted-foreground uppercase ml-1">{a.tier}</span>
                </div>
                <div className="text-xs text-muted-foreground">{a.description}</div>
                {a.card && <Link href={`/collection?element=${a.card.element}`} className="text-xs underline underline-offset-4" data-testid={`link-card-${a.id}`}>New card and frame: {element(a.card.element).name}</Link>}
              </div>
              {a.plate && <span className="block w-60 max-w-full"><Plate plate={a.plate} full title={<span className="worn-title">{plateName(a.plate)}</span>}>{player.nickname}</Plate></span>}
              <div className="flex flex-wrap gap-1.5">
                {a.plate && <PlateButton plate={a.plate} />}
                {a.reward && <RewardButton reward={a.reward} />}
                <Btn variant="line" className={small} disabled={pending} aria-pressed={worn} data-testid={`button-wear-${a.id}`} onClick={() => wear({ flair: worn ? null : a.id })}>
                  <BadgeCheck className="w-3.5 h-3.5" /> {worn ? "Shown by your name" : "Show by my name"}
                </Btn>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
