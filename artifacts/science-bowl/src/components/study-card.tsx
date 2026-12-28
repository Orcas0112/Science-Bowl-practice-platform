import { useId, useState, type ReactNode } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import type { StudyConcept } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

/** After a miss: the one concept to look at, and where to read about it. Closed until the player asks for it. `shelf`: one of a list, so its name comes first. */
export function StudyCard({ study, shelf, children }: { study: StudyConcept; shelf?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false), inside = ["1 lesson", study.table && "a comparison table", study.tip && "a note for this question"].filter((x) => x);
  const body = useId();
  /** After a mouse press the keyboard goes back to the page, so Enter still means Next. */
  const release = (e: React.MouseEvent<HTMLElement>) => e.detail > 0 && e.currentTarget.blur();
  return (
    <section aria-label={shelf ? study.name : "Study this concept"} className="border border-l-4 border-l-primary text-sm max-w-[75ch]" data-testid="panel-study">
      <button type="button" aria-expanded={open} aria-controls={body} onClick={(e) => { release(e); setOpen(!open); }} className="w-full text-left px-3 py-2 flex items-center gap-3 hover:bg-muted" data-testid="button-study">
        <span className="flex-1 min-w-0">
          {!shelf && <span className="block font-medium">Study this concept</span>}
          <span className={shelf ? "block font-medium" : "block text-xs text-muted-foreground"} data-testid="text-study-name">{study.name}</span>
          {!shelf && <span className="block text-xs text-muted-foreground" data-testid="text-study-inside">Inside: {inside.length < 3 ? inside.join(" and ") : `${inside[0]}, ${inside[1]} and ${inside[2]}`}</span>}
        </span>
        <ChevronDown className={cn("w-4 h-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={body} hidden={!open}>
        <div className="px-3 pt-1 pb-3 grid gap-2">
          <p className="leading-relaxed" data-testid="text-study-focus">{study.focus}</p>
          {study.table && (
            <div className="overflow-x-auto" role="region" aria-label={`${study.name}: comparison`} tabIndex={0}>
              <table className="w-full text-left" data-testid="table-study">
                <thead>
                  <tr className="border-b">{study.table[0]!.map((h) => <th key={h} scope="col" className="py-1 pr-3 font-medium align-bottom">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {study.table.slice(1).map(([name, ...cells]) => (
                    <tr key={name} className="border-b last:border-b-0 align-top">
                      <th scope="row" className="py-1 pr-3 font-medium">{name}</th>
                      {cells.map((t, i) => <td key={i} className="py-1 pr-3">{t}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {study.tip && <p className="leading-relaxed" data-testid="text-study-tip"><span className="font-medium">For this question:</span> {study.tip}</p>}
          <div>
            <a href={study.lesson.url} target="_blank" rel="noopener noreferrer" onClick={release} className="font-medium underline underline-offset-4 inline-flex items-center gap-1.5" data-testid="link-study-lesson">
              {study.lesson.title} <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            <span className="text-muted-foreground"> {study.lesson.publisher}</span>
          </div>
          <p className="text-muted-foreground leading-relaxed" data-testid="text-study-where"><span className="font-medium text-foreground">Where to look:</span> {study.whereToLook}</p>
          {children && <div className="flex flex-wrap gap-2 empty:hidden">{children}</div>}
        </div>
      </div>
    </section>
  );
}

/** After a miss on a question that has no card, so an empty place does not look like a fault. `practice`: the related questions can be started from here. */
export const NoStudyCard = ({ practice }: { practice?: boolean }) => (
  <section aria-label="Study this concept" className="border border-l-4 px-3 py-2 text-sm max-w-[75ch]" data-testid="panel-no-study">
    <span className="block font-medium">Study this concept</span>
    <span className="block text-muted-foreground">No study card is available yet. Read the explanation above{practice && ", or practice related questions below"}.</span>
  </section>
);
