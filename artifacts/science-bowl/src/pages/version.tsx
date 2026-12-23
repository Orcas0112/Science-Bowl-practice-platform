import { useEffect, useRef } from "react";
import { APP_VERSION } from "@/components/shell";
import { usePlayer } from "@/lib/player";
import { Mark } from "@/components/mark";

export default function VersionPage() {
  const { recordEvent } = usePlayer();
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    recordEvent({ type: "version_page" });
  }, [recordEvent]);
  return (
    <div className="max-w-xl mx-auto px-4 py-16 font-mono text-sm">
      <Mark className="w-10 h-10 mb-6" />
      <div className="text-2xl font-display font-semibold mb-6">Science Bowl Arena {APP_VERSION}</div>
      <dl className="grid grid-cols-[140px_1fr] gap-y-2 border-t pt-4">
        <dt className="text-muted-foreground">Status</dt>
        <dd>Unofficial practice platform</dd>
        <dt className="text-muted-foreground">Questions</dt>
        <dd>DOE National Science Bowl, Middle School Sets 11–16</dd>
        <dt className="text-muted-foreground">Speech</dt>
        <dd>Kokoro neural voice (Apache 2.0), AI-generated, running on this app</dd>
        <dt className="text-muted-foreground">Medal art</dt>
        <dd>
          Includes icons by Lorc, Delapouite and contributors at <a className="underline" href="https://game-icons.net">game-icons.net</a>,{" "}
          <a className="underline" href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>, combined and recoloured
        </dd>
        <dt className="text-muted-foreground">Storage</dt>
        <dd>Player ID on this device</dd>
      </dl>
      <p className="mt-8 text-xs text-muted-foreground">Not affiliated with or endorsed by the U.S. Department of Energy.</p>
    </div>
  );
}
