import { useState, type ReactNode } from "react";
import { useRecoverPlayer, type Player } from "@workspace/api-client-react";
import { Mark } from "./mark";

const INPUT = "mt-1 w-full h-11 px-3 bg-card border border-input rounded-sm text-base focus:outline-none focus:ring-2 focus:ring-ring";

/** For a player who has a profile on another device. */
export function Recover({ onRecovered, onBack, title = "Get your profile back", back = "I am new here", children }: { onRecovered: (p: Player) => void; onBack: () => void; title?: string; back?: string; children?: ReactNode }) {
  const recover = useRecoverPlayer();
  const [nickname, setNickname] = useState("");
  const [code, setCode] = useState("");
  const ready = !!nickname.trim() && code.replace(/\D/g, "").length === 6;
  const why = (recover.error as { data?: { error?: string } } | null)?.data?.error ?? "The server did not answer. Try again.";
  return (
    <form
      className="w-full max-w-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !recover.isPending) recover.mutate({ data: { nickname: nickname.trim(), code } }, { onSuccess: onRecovered });
      }}
    >
      <h1 className="text-3xl font-semibold mb-2">{title}</h1>
      <p className="text-sm text-muted-foreground mb-8">Use the nickname and the 6-digit code you wrote down together.</p>
      <label className="block mb-5">
        <span className="text-sm font-medium">Nickname</span>
        <input data-testid="input-recover-nickname" autoFocus autoComplete="off" maxLength={24} value={nickname} onChange={(e) => setNickname(e.target.value)} className={INPUT} />
      </label>
      <label className="block mb-8">
        <span className="text-sm font-medium">Recovery code</span>
        <input data-testid="input-recover-code" inputMode="numeric" autoComplete="off" maxLength={9} value={code} onChange={(e) => setCode(e.target.value)} className={`${INPUT} font-mono text-lg tracking-widest`} />
      </label>
      {recover.isError && <p role="alert" className="text-sm text-destructive mb-3" data-testid="text-recover-error">{why}</p>}
      <button data-testid="button-recover" disabled={!ready || recover.isPending} className="w-full h-11 bg-primary text-primary-foreground rounded-sm font-medium disabled:opacity-50">
        {recover.isPending ? "Looking…" : "Get my profile back"}
      </button>
      <button type="button" className="mt-6 text-sm underline underline-offset-4 py-1" onClick={onBack} data-testid="button-recover-back">{back}</button>
      <p className="mt-4 text-xs text-muted-foreground">{children ?? "Results, badges and frames come back. Saved practice choices and buzzer keys stay on the old device."}</p>
    </form>
  );
}

/** Makes a new profile. A title is given where it does not fill the page by itself. */
export function Register({ onSubmit, pending, error, title, children }: { onSubmit: (nickname: string, initials: string) => void; pending: boolean; error: string | null; title?: string; children: ReactNode }) {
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
    <form
      className="w-full max-w-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit(nickname.trim(), ini);
      }}
    >
      {!title && <div className="md:hidden flex items-center gap-2 mb-10">
        <Mark className="w-6 h-6" />
        <span className="font-display font-semibold">Science Bowl Arena</span>
      </div>}
      {!title && <div className="label-caps mb-1">Player registration</div>}
      <h1 className="text-3xl font-semibold mb-8">{title ?? "Your name on the scoreboard"}</h1>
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
        {pending ? "Registering…" : (title ?? "Enter the arena")}
      </button>
      {children}
    </form>
  );
}

export function Onboarding({
  onSubmit,
  onRecovered,
  pending,
  error,
}: {
  onRecovered: (p: Player) => void;
  onSubmit: (nickname: string, initials: string) => void;
  pending: boolean;
  error: string | null;
}) {
  const [back, setBack] = useState(false);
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
        {back ? <Recover onRecovered={onRecovered} onBack={() => setBack(false)} /> : (
        <Register onSubmit={onSubmit} pending={pending} error={error}>
          <button type="button" className="mt-6 text-sm underline underline-offset-4 py-1" onClick={() => setBack(true)} data-testid="button-have-profile">I already have a profile</button>
          <p className="mt-4 text-xs text-muted-foreground">No account or email needed.</p>
        </Register>
        )}
      </div>
    </div>
  );
}
