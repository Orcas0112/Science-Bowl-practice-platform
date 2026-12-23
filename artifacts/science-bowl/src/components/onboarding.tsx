import { useState } from "react";
import { Mark } from "./mark";

export function Onboarding({
  onSubmit,
  pending,
  error,
}: {
  onSubmit: (nickname: string, initials: string) => void;
  pending: boolean;
  error: string | null;
}) {
  const [nickname, setNickname] = useState("");
  const [initials, setInitials] = useState("");
  const [touched, setTouched] = useState(false);
  const auto = nickname
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();
  const ini = (touched ? initials : auto).toUpperCase();
  const valid = nickname.trim().length > 0 && ini.length > 0;

  return (
    <div className="min-h-[100dvh] grid md:grid-cols-[1fr_1fr]">
      <div className="hidden md:flex flex-col justify-between border-r p-10 bg-sidebar">
        <div className="flex items-center gap-3">
          <Mark className="w-7 h-7" />
          <span className="font-display text-lg font-semibold">Science Bowl Arena</span>
        </div>
        <div className="font-mono text-xs text-muted-foreground leading-relaxed">
          Unofficial practice platform
          <br />
          Questions: DOE NSB Middle School Sets 11–16
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <form
          className="w-full max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) onSubmit(nickname.trim(), ini);
          }}
        >
          <div className="md:hidden flex items-center gap-2 mb-10">
            <Mark className="w-6 h-6" />
            <span className="font-display font-semibold">Science Bowl Arena</span>
          </div>
          <div className="label-caps mb-1">Player registration</div>
          <h1 className="text-3xl font-semibold mb-8">Your name on the scoreboard</h1>
          <label className="block mb-5">
            <span className="label-caps">Nickname</span>
            <input
              data-testid="input-nickname"
              autoFocus
              maxLength={24}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="mt-1 w-full h-11 px-3 bg-card border border-input rounded-sm text-base focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <label className="block mb-8">
            <span className="label-caps">Initials</span>
            <div className="mt-1 flex items-center gap-3">
              <input
                data-testid="input-initials"
                maxLength={3}
                value={ini}
                onChange={(e) => {
                  setTouched(true);
                  setInitials(e.target.value.replace(/[^a-zA-Z0-9]/g, ""));
                }}
                className="w-24 h-11 px-3 bg-card border border-input rounded-sm font-mono text-lg tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <span className="w-11 h-11 grid place-items-center border-2 border-foreground font-display font-semibold text-lg">
                {ini || "–"}
              </span>
            </div>
          </label>
          {error && <p className="text-sm text-destructive mb-3">{error}</p>}
          <button
            data-testid="button-create-player"
            disabled={!valid || pending}
            className="w-full h-11 bg-primary text-primary-foreground rounded-sm font-medium disabled:opacity-50"
          >
            {pending ? "Registering…" : "Enter the arena"}
          </button>
          <p className="mt-6 text-xs text-muted-foreground">Stored on this device only. No account.</p>
        </form>
      </div>
    </div>
  );
}
