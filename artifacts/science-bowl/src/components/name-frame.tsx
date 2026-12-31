import type { CSSProperties, ReactNode } from "react";
import type { Flair, NameFrame as FrameData } from "@workspace/api-client-react";
import { FlairTitle } from "@/components/flair";
import { element, frameColor, symbolColor, ROW_FRAMES } from "@/lib/elements";
import { plateArt, plateName, PLATES } from "@/lib/plates";
import { cn } from "@/lib/utils";

export function frameName(f: FrameData) {
  return f.row ? ROW_FRAMES[f.row - 1]!.name : `${element(f.element!).name} frame`;
}

/** Name colors a player can earn; see .name-* in index.css. */
const NAME_STYLES = ["teal", "aurora", "crimson", "forest", "violet", "gold", "ocean", "sunset"];

/** A name in the color its player chose. */
function Name({ nameStyle, children, className }: { nameStyle?: string | null; children: ReactNode; className?: string }) {
  return <span className={cn("truncate", nameStyle && NAME_STYLES.includes(nameStyle) && `name-color name-${nameStyle}`, className)}>{children}</span>;
}

/**
 * The frame itself: rarer ones are fancier; see .frame-* in index.css. An element's frame carries its symbol,
 * because elements of one family look alike.
 */
function Framed({ frame, banner, children, className }: { frame: FrameData; banner?: "small" | "full"; children: ReactNode; className?: string }) {
  const color = frame.row ? ROW_FRAMES[frame.row - 1]!.color : frameColor(frame.element!);
  return (
    <span className={cn("name-frame", `frame-${frame.tier.toLowerCase()}`, banner && `frame-banner frame-banner-${banner}`, className)} style={{ "--f": color } as CSSProperties} title={`${frameName(frame)} · ${frame.row ? "Row complete" : frame.tier}`} data-testid="name-frame">
      {frame.element && <span className="frame-symbol" style={{ background: symbolColor(frame.element) }} aria-hidden>{element(frame.element).symbol}</span>}
      {children}
    </span>
  );
}

/** A server from before banners had their own place sends one as a frame without an element or a row. */
const real = (f?: FrameData | null) => (f && (f.row || f.element) ? f : null);

interface Look { frame?: FrameData | null; banner?: string | null; nameStyle?: string | null; children: ReactNode; className?: string }

/**
 * A banner behind a name, small enough for a list row, inside the player's frame if they wear one. With `full`, there is room for a title.
 * A chosen name color sits on a dark label, because it could be unreadable on the banner itself.
 * Set `draw` to a new number to draw the picture again, for the banners that can.
 */
export function Banner({ banner, frame: given, nameStyle, title, full, draw, children, className }: Look & { banner: string; title?: ReactNode; full?: boolean; draw?: number }) {
  const look = PLATES[banner], frame = real(given);
  if (!look) return <NameFrame frame={frame} nameStyle={nameStyle} className={className}>{children}</NameFrame>;
  const plate = (
    <span className={cn("plate", full && "plate-full", !frame && className)} style={{ "--ground": look.ground, "--ink": look.ink, "--name": look.name } as CSSProperties} title={plateName(banner)} data-testid="name-banner">
      {draw && banner === "chaos" ? (
        <img key={draw} src={`${plateArt("chaos-draw")}?${draw}`} alt="" className="plate-art object-cover object-right" />
      ) : (
        <span className="plate-art" style={{ backgroundImage: `url(${plateArt(banner)})` }} />
      )}
      <span className={cn("plate-name", nameStyle && NAME_STYLES.includes(nameStyle) && "plate-label")}><Name nameStyle={nameStyle}>{children}</Name></span>
      {title}
    </span>
  );
  return frame ? <Framed frame={frame} banner={full ? "full" : "small"} className={className}>{plate}</Framed> : plate;
}

/** A player's name with the banner, frame and color they chose, in any combination. */
export function NameFrame({ frame: given, banner, nameStyle, children, className }: Look) {
  const frame = real(given);
  if (banner && PLATES[banner]) return <Banner banner={banner} frame={frame} nameStyle={nameStyle} className={className}>{children}</Banner>;
  if (!frame) return <Name nameStyle={nameStyle} className={className}>{children}</Name>;
  return <Framed frame={frame} className={className}><Name nameStyle={nameStyle}>{children}</Name></Framed>;
}

/** A name with its title: on the banner if there is one, otherwise one under the other. */
export function NameWithTitle({ flair, children, className, draw, ...look }: Look & { flair?: Flair | null; draw?: number }) {
  if (look.banner && PLATES[look.banner]) return <Banner {...look} banner={look.banner} full draw={draw} title={<FlairTitle flair={flair} />}>{children}</Banner>;
  return (
    <span className="grid justify-items-start gap-0.5 min-w-0">
      <NameFrame {...look} className={cn("max-w-full", className)}>{children}</NameFrame>
      <FlairTitle flair={flair} />
    </span>
  );
}
