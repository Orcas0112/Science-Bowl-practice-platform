import type { CSSProperties, ReactNode } from "react";
import type { NameFrame as FrameData } from "@workspace/api-client-react";
import { colorOf, element, ROW_FRAMES } from "@/lib/elements";
import { cn } from "@/lib/utils";

export function frameName(f: FrameData) {
  return f.row ? ROW_FRAMES[f.row - 1]!.name : `${element(f.element!).name} frame`;
}

/** The frame a player collected, around their name. Rarer frames are fancier; see .frame-* in index.css. */
export function NameFrame({ frame, children, className }: { frame?: FrameData | null; children: ReactNode; className?: string }) {
  if (!frame) return <span className={cn("truncate", className)}>{children}</span>;
  const color = frame.row ? ROW_FRAMES[frame.row - 1]!.color : colorOf(frame.element!);
  return (
    <span className={cn("name-frame", `frame-${frame.tier.toLowerCase()}`, className)} style={{ "--f": color } as CSSProperties} title={`${frameName(frame)} · ${frame.row ? "Row complete" : frame.tier}`} data-testid="name-frame">
      <span className="truncate">{children}</span>
    </span>
  );
}
