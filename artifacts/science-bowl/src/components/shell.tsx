import { useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Moon, Sun, Users } from "lucide-react";
import { Mark } from "./mark";
import { FlairBadge } from "./flair";
import { usePlayer } from "@/lib/player";
import { applyTheme, setPrefs, usePrefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export const APP_VERSION = "0.9.3";

const NAV = [
  { href: "/", label: "Play" },
  { href: "/multiplayer", label: "Multiplayer" },
  { href: "/daily", label: "Daily" },
  { href: "/bank", label: "Question Bank" },
  { href: "/performance", label: "Performance" },
  { href: "/achievements", label: "Achievements" },
  { href: "/collection", label: "Collection" },
  { href: "/settings", label: "Settings" },
];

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
  const [loc] = useLocation();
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
          <Link href="/" className="font-display font-semibold text-[17px] whitespace-nowrap hidden sm:block">
            Science Bowl Arena
          </Link>
          <nav className="flex-1 overflow-x-auto">
            <ul className="flex gap-0.5 text-sm">
              {NAV.map((n) => {
                const active = n.href === "/" ? loc === "/" : loc.startsWith(n.href);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      data-testid={`link-nav-${n.label.toLowerCase().replace(/\s/g, "-")}`}
                      className={cn(
                        "block px-2.5 h-12 leading-[48px] whitespace-nowrap border-b-2 border-transparent text-muted-foreground hover:text-foreground",
                        active && "border-foreground text-foreground",
                        n.href === "/multiplayer" && "inline-flex items-center gap-1.5 font-semibold text-team-a hover:text-team-a",
                        n.href === "/multiplayer" && active && "border-team-a",
                      )}
                    >
                      {n.href === "/multiplayer" && <Users className="w-3.5 h-3.5" />}
                      {n.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <button
            data-testid="button-toggle-theme"
            onClick={toggle}
            className="w-8 h-8 grid place-items-center text-muted-foreground hover:text-foreground"
            aria-label="Toggle dark mode"
          >
            {prefs.theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <Link href="/settings" className="flex items-center gap-2" data-testid="link-profile">
            <span
              className="w-8 h-8 grid place-items-center font-display font-semibold text-sm text-background"
              style={{ background: player.color || "hsl(var(--primary))" }}
            >
              {player.initials}
            </span>
            <FlairBadge flair={player.flair} className="w-8 h-8" />
          </Link>
        </div>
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
