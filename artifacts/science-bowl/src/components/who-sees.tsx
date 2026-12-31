import { useEffect, useRef, type ReactNode } from "react";
import { Panel } from "@/components/kit";

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3 className="font-medium">{title}</h3>
    <ul className="mt-1 list-disc pl-5 grid gap-1 text-muted-foreground">{children}</ul>
  </section>
);

/** Kept in step with what the server sends: scripts/check-privacy.mjs tries it. */
export function WhoSees() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.location.hash === "#privacy") box.current?.scrollIntoView();
  }, []);
  return (
    <div ref={box} id="privacy" className="scroll-mt-28" data-testid="panel-privacy">
      <Panel title="What others can see">
        <div className="p-4 grid gap-4 max-w-[70ch] text-sm">
          <Part title="Players in your team">
            <li>Your nickname, initials, marker color and badge, and who leads the team.</li>
            <li>For each subject, how many questions you had a first chance at and how many you got right. Practice from before you joined counts too.</li>
            <li>How many players find a topic weak, which topics nobody has practiced in the last 14 days, and how many days ago someone last did. No names are shown, but in a small team someone can sometimes work out who it is.</li>
            <li>For rooms that at least 2 of you played, on how many toss-ups of each topic your side did not buzz. Not who, and not which questions. Rooms from before you joined count too.</li>
          </Part>
          <Part title="Players in the same match room">
            <li>Your nickname, initials, badge, title, frame, banner, name color and buzzer sound.</li>
            <li>What you answer during that match, which questions you get wrong, and the score.</li>
            <li>Later, your Daily Challenge score of the day. They see it on their own Daily page.</li>
          </Part>
          <Part title="Only you">
            <li>The questions you missed in your own practice, and every reason you gave for a miss.</li>
            <li>Your question history and your practice sessions. The address of a session opens only for you.</li>
          </Part>
          <p>Anyone who uses this browser can open your profile, because it is saved here. On a shared computer, use a private window. Make a recovery code first, so you can get your profile back. Keep the code to yourself: with your nickname, it opens your profile.</p>
        </div>
      </Panel>
    </div>
  );
}
