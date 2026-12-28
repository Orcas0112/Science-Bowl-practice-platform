import { useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Award, ChevronDown, LayoutGrid, Moon, Settings, Sun, Users, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Mark } from "./mark";
import { FlairBadge } from "./flair";
import { usePlayer } from "@/lib/player";
import { isHere, MAIN, PROFILE } from "@/lib/nav";
import { applyTheme, setPrefs, usePrefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export const APP_VERSION = "0.9.5";

/** On a phone this is a row of its own, so that every place fits without sliding it sideways. */
function MainNav({ className, tight }: { className?: string; tight?: boolean }) {
  const [loc] = useLocation();
  return (
    <nav aria-label="Main" className={className}>
      <ul className={cn("flex text-sm", tight ? "justify-between" : "gap-0.5")}>
        {MAIN.map((n) => {
          const active = isHere(n.href, loc), online = n.href === "/multiplayer";
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                data-testid={`link-nav-${n.label.toLowerCase().replace(/\s/g, "-")}${tight ? "-phone" : ""}`}
                className={cn(
                  "flex items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent text-muted-foreground hover:text-foreground",
                  tight ? "h-11 px-1 text-[13px] min-[360px]:text-sm" : "h-12 px-2 lg:px-2.5",
                  active && "border-foreground text-foreground",
                  online && "font-semibold text-team-a hover:text-team-a",
                  online && active && "border-team-a",
                )}
              >
                {online && !tight && <Users className="hidden lg:block w-3.5 h-3.5" />}
                {tight ? (n.phone ?? n.label) : n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const PROFILE_ICONS: Record<string, LucideIcon> = { "/achievements": Award, "/collection": LayoutGrid, "/settings": Settings };
function ProfileMenu() {
  const [loc] = useLocation();
  const { player } = usePlayer();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-testid="button-profile"
        aria-label={`${player.nickname}: awards, collection and settings`}
        className="flex items-center gap-1.5 h-11 px-1 -mr-1 rounded-sm hover:bg-muted data-[state=open]:bg-muted"
      >
        <span
          className="w-8 h-8 grid place-items-center font-display font-semibold text-sm text-background"
          style={{ background: player.color || "hsl(var(--primary))" }}
        >
          {player.initials}
        </span>
        <FlairBadge flair={player.flair} className="w-8 h-8" />
        <ChevronDown className="w-4 h-4 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52" data-testid="menu-profile">
        <DropdownMenuLabel className="truncate">{player.nickname}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {PROFILE.map((n) => {
          const Icon = PROFILE_ICONS[n.href]!;
          return (
            <DropdownMenuItem key={n.href} asChild className="h-11 cursor-pointer">
              <Link href={n.href} aria-current={isHere(n.href, loc) ? "page" : undefined} data-testid={`link-profile-${n.label.toLowerCase()}`} className={cn(isHere(n.href, loc) && "font-semibold")}>
                <Icon /> {n.label}
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function useToggleTheme() {
  const prefs = usePrefs();
  const { recordEvent } = usePlayer();
  return () => {
    const next = prefs.theme === "dark" ? "light" : "dark";
    setPrefs({ theme: next });
    applyTheme(next);
    if (next === "dark") recordEvent({ type: "dark_mode" });
  };
}

export function Shell({ children }: { children: ReactNode }) {
  const { player, recordEvent } = usePlayer();
  const prefs = usePrefs();
  const toggle = useToggleTheme();
  const clicks = useRef<number[]>([]);
  const [spun, setSpun] = useState(false);

  const onMark = () => {
    const now = Date.now();
    clicks.current = [...clicks.current.filter((t) => now - t < 2500), now];
    if (clicks.current.length >= 6) {
      clicks.current = [];
      setSpun((s) => !s);
      recordEvent({ type: "secret_found", value: "orbital" });
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <header className="border-b bg-sidebar sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 h-12 flex items-center gap-4">
          <button
            data-testid="button-logo-mark"
            onClick={onMark}
            aria-label="Science Bowl Arena"
            className="shrink-0"
          >
            <Mark className={cn("w-6 h-6 transition-transform duration-700", spun && "rotate-180")} />
          </button>
          <Link href="/" className={cn("font-display font-semibold text-[17px] whitespace-nowrap", player.flair && "hidden min-[400px]:block")}>
            Science Bowl Arena
          </Link>
          <MainNav className="hidden md:block" />
          <button
            data-testid="button-toggle-theme"
            onClick={toggle}
            className="ml-auto w-8 h-8 grid place-items-center text-muted-foreground hover:text-foreground"
            aria-label="Toggle dark mode"
          >
            {prefs.theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <ProfileMenu />
        </div>
        <MainNav tight className="md:hidden border-t px-3" />
      </header>
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}

export function Footer() {
  return (
    <footer className="border-t text-[11px] font-mono text-muted-foreground">
      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap gap-x-4 gap-y-1 justify-between">
        <span>Unofficial practice platform · Questions: DOE NSB Middle School Sets 11–16</span>
        <Link href="/version" data-testid="link-version" className="hover:text-foreground">
          v{APP_VERSION}
        </Link>
      </div>
    </footer>
  );
}

export function PageHeader({ title, meta, children }: { title: string; meta?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div>
        <h1 className="text-[28px] leading-tight font-semibold">{title}</h1>
        {meta && <div className="text-sm text-muted-foreground mt-0.5">{meta}</div>}
      </div>
      {children}
    </div>
  );
}
