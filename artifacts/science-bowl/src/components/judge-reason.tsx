import { ExternalLink } from "lucide-react";
import type { JudgeNote } from "@workspace/api-client-react";

/** On the ruling screen: why an answer that is not the official one may also be right. */
export function JudgeReason({ note }: { note: JudgeNote | null }) {
  if (!note) return null;
  return (
    <div className="border-l-4 border-l-team-b bg-muted px-3 py-2 text-sm grid gap-1" data-testid="text-judge-reason">
      <div className="font-semibold">Why this answer may also be right</div>
      <p>{note.reason}</p>
      {note.source && (
        <a href={note.source} target="_blank" rel="noopener noreferrer" className="w-fit font-medium underline underline-offset-4 inline-flex items-center gap-1">
          Source <ExternalLink className="w-3.5 h-3.5" aria-hidden />
        </a>
      )}
      <p className="text-muted-foreground">The official answer has not changed. You decide.</p>
    </div>
  );
}
