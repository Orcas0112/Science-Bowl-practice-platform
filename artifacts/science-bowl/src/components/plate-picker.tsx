import { useState } from "react";
import type { Achievement } from "@workspace/api-client-react";
import { TIER_ORDER, tierRank } from "@/components/achievement-icon";
import { FlairTitle } from "@/components/flair";
import { Meter, NativeSelect } from "@/components/kit";
import { NameWithTitle, Plate } from "@/components/name-frame";
import { PlateButton } from "@/components/rewards";
import { plateName } from "@/lib/plates";
import { usePlayer } from "@/lib/player";
import { useWear } from "@/lib/use-wear";

/** The eight picture frames, how to get each one, and the title shown with it. */
export function PlatePicker({ all, onOpen }: { all: Achievement[]; onOpen: (id: string) => void }) {
  const { player } = usePlayer();
  const { wear } = useWear();
  const [draw, setDraw] = useState(0);
  const plates = all.filter((a) => a.plate).sort((x, y) => tierRank(x.tier) - tierRank(y.tier));
  const titles = all.filter((a) => a.unlocked).sort((x, y) => tierRank(y.tier) - tierRank(x.tier));
  return (
    <section className="border bg-card mb-6 p-5" data-testid="section-plates">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
        <h2 className="font-display text-xl font-semibold">Frames and titles</h2>
        <span className="text-sm text-muted-foreground">{plates.filter((a) => a.unlocked).length} of {plates.length} frames</span>
      </div>
      <p className="text-sm text-muted-foreground mb-4">Your friends see these next to your name in every game.</p>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 mb-6">
        <div className="w-72 max-w-full" data-testid="plate-preview">
          {player.frame?.plate ? (
            <Plate plate={player.frame.plate} full draw={draw} title={<FlairTitle flair={player.flair} />}>{player.nickname}</Plate>
          ) : (
            <NameWithTitle frame={player.frame} nameStyle={player.nameStyle} flair={player.flair} className="text-lg font-semibold">{player.nickname}</NameWithTitle>
          )}
        </div>
        <label className="grid gap-1 text-sm min-w-0">
          Title and badge
          <NativeSelect className="w-60 max-w-full" data-testid="select-title" value={player.flair?.id ?? ""} onChange={(e) => wear({ flair: e.target.value || null })}>
            <option value="">{titles.length ? "None" : "Earn a badge to get a title"}</option>
            {[...TIER_ORDER].reverse().map((t) => {
              const list = titles.filter((a) => a.tier.toLowerCase() === t);
              return list.length ? <optgroup key={t} label={list[0]!.tier}>{list.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</optgroup> : null;
            })}
          </NativeSelect>
        </label>
      </div>
      <ul className="plate-picker grid grid-cols-2 lg:grid-cols-4 gap-x-4 sm:gap-x-5 gap-y-6">
        {plates.map((a) => (
          <li key={a.id} className="min-w-0 flex flex-col items-start gap-1.5" data-testid={`plate-${a.plate}`}>
            <Plate plate={a.plate!} full>{player.nickname}</Plate>
            <span className="text-sm font-semibold">{plateName(a.plate!)}</span>
            {a.unlocked ? (
              <PlateButton plate={a.plate!} onWear={() => a.plate === "chaos" && setDraw((n) => n + 1)} />
            ) : (
              <>
                <button onClick={() => onOpen(a.id)} className="text-left text-[13px] leading-snug text-muted-foreground hover:underline underline-offset-4">{a.description}</button>
                {a.progress != null && a.target != null && (
                  <span className="w-full flex items-center gap-2">
                    <Meter value={a.progress / a.target} className="flex-1" />
                    <span className="text-xs text-muted-foreground">{a.progress}/{a.target}</span>
                  </span>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
