import type { CSSProperties, ReactNode } from "react";
import type { Flair, NameFrame as FrameData } from "@workspace/api-client-react";
import { FlairTitle } from "@/components/flair";
import { colorOf, element, ROW_FRAMES } from "@/lib/elements";
import { plateArt, plateName, PLATES } from "@/lib/plates";
import { cn } from "@/lib/utils";

export function frameName(f: FrameData) {
  if (f.plate) return plateName(f.plate);
  return f.row ? ROW_FRAMES[f.row - 1]!.name : `${element(f.element!).name} frame`;
}

/** Name colors a player can earn; see .name-* in index.css. */
const NAME_STYLES = ["teal", "aurora", "crimson", "forest", "violet", "gold", "ocean", "sunset"];

/**
 * A picture frame around a name, small enough for a list row. With `title`, it is the full plate.
 * The name keeps the plate's own color, because an earned name color could be unreadable on it.
 * Set `draw` to a new number to draw a frame's picture again, for the frames that can.
 */
export function Plate({ plate, title, full, draw, children, className }: { plate: string; title?: ReactNode; full?: boolean; draw?: number; children: ReactNode; className?: string }) {
  const look = PLATES[plate];
  if (!look) return <span className={cn("truncate", className)}>{children}</span>;
  return (
    <span className={cn("plate", full && "plate-full", className)} style={{ "--ground": look.ground, "--ink": look.ink, "--name": look.name } as CSSProperties} title={plateName(plate)} data-testid="name-frame">
      {draw && plate === "chaos" ? (
        <img key={draw} src={`${plateArt("chaos-draw")}?${draw}`} alt="" className="plate-art object-cover object-right" />
      ) : (
        <span className="plate-art" style={{ backgroundImage: `url(${plateArt(plate)})` }} />
      )}
      <span className="plate-name">{children}</span>
      {title}
    </span>
  );
}

/** A player's name, in the color and frame they chose. Rarer frames are fancier; see .frame-* in index.css. */
export function NameFrame({ frame, nameStyle, children, className }: { frame?: FrameData | null; nameStyle?: string | null; children: ReactNode; className?: string }) {
  if (frame?.plate) return <Plate plate={frame.plate} className={className}>{children}</Plate>;
  const text = cn("truncate", nameStyle && NAME_STYLES.includes(nameStyle) && `name-color name-${nameStyle}`);
  if (!frame) return <span className={cn(text, className)}>{children}</span>;
  const color = frame.row ? ROW_FRAMES[frame.row - 1]!.color : colorOf(frame.element!);
  return (
    <span className={cn("name-frame", `frame-${frame.tier.toLowerCase()}`, className)} style={{ "--f": color } as CSSProperties} title={`${frameName(frame)} · ${frame.row ? "Row complete" : frame.tier}`} data-testid="name-frame">
      <span className={text}>{children}</span>
    </span>
  );
}

/** A name with its title: on one plate for a picture frame, otherwise one under the other. */
export function NameWithTitle({ frame, nameStyle, flair, children, className }: { frame?: FrameData | null; nameStyle?: string | null; flair?: Flair | null; children: ReactNode; className?: string }) {
  if (frame?.plate) return <Plate plate={frame.plate} full title={<FlairTitle flair={flair} />}>{children}</Plate>;
  return (
    <span className="grid justify-items-start gap-0.5 min-w-0">
      <NameFrame frame={frame} nameStyle={nameStyle} className={cn("max-w-full", className)}>{children}</NameFrame>
      <FlairTitle flair={flair} />
    </span>
  );
}
