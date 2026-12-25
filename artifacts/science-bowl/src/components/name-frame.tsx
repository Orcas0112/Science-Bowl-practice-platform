import type { CSSProperties, ReactNode } from "react";
import type { NameFrame as FrameData } from "@workspace/api-client-react";
import { colorOf, element, ROW_FRAMES } from "@/lib/elements";
import { cn } from "@/lib/utils";

export function frameName(f: FrameData) {
  return f.row ? ROW_FRAMES[f.row - 1]!.name : `${element(f.element!).name} frame`;
}

/** Name colors a player can earn; see .name-* in index.css. */
const NAME_STYLES = ["teal", "aurora", "crimson", "forest", "violet", "gold", "ocean", "sunset"];

/** A player's name, in the color and frame they chose. Rarer frames are fancier; see .frame-* in index.css. */
export function NameFrame({ frame, nameStyle, children, className }: { frame?: FrameData | null; nameStyle?: string | null; children: ReactNode; className?: string }) {
  const text = cn("truncate", nameStyle && NAME_STYLES.includes(nameStyle) && `name-color name-${nameStyle}`);
  if (!frame) return <span className={cn(text, className)}>{children}</span>;
  const color = frame.row ? ROW_FRAMES[frame.row - 1]!.color : colorOf(frame.element!);
  return (
    <span className={cn("name-frame", `frame-${frame.tier.toLowerCase()}`, className)} style={{ "--f": color } as CSSProperties} title={`${frameName(frame)} · ${frame.row ? "Row complete" : frame.tier}`} data-testid="name-frame">
      <span className={text}>{children}</span>
    </span>
  );
}
