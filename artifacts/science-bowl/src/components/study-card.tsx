import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import type { StudyConcept } from "@workspace/api-client-react";

/** After a miss: the one concept to look at, and where to read about it. */
export function StudyCard({ study, children }: { study: StudyConcept; children?: ReactNode }) {
  return (
    <section aria-label="Study this concept" className="border border-l-4 border-l-primary p-3 grid gap-2 text-sm max-w-[75ch]" data-testid="panel-study">
      <div>
        <div className="text-xs text-muted-foreground">Study this concept</div>
        <div className="text-base font-medium" data-testid="text-study-name">{study.name}</div>
      </div>
      <p className="leading-relaxed" data-testid="text-study-focus">{study.focus}</p>
      <div>
        {/* After a mouse press the keyboard goes back to the page, so Enter still means Next. */}
        <a href={study.lesson.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.detail > 0 && e.currentTarget.blur()} className="font-medium underline underline-offset-4 inline-flex items-center gap-1.5" data-testid="link-study-lesson">
          {study.lesson.title} <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        <span className="text-muted-foreground"> {study.lesson.publisher}</span>
      </div>
      <p className="text-muted-foreground leading-relaxed" data-testid="text-study-where"><span className="font-medium text-foreground">Where to look:</span> {study.whereToLook}</p>
      {children && <div className="flex flex-wrap gap-2 empty:hidden">{children}</div>}
    </section>
  );
}
