/**
 * Picture frames: a colored plate with a drawing from public/frames. The server holds which badge gives each one.
 * `ink` colors the title; `name` colors the player's name. Both must stay readable on `ground`.
 */
export interface PlateLook { label: string; ground: string; ink: string; name: string }
export const PLATES: Record<string, PlateLook> = {
  wave: { label: "Alternating Current", ground: "#1c6b57", ink: "#e4f4ee", name: "#fff" },
  seed: { label: "Sunflower", ground: "#14472f", ink: "#ffe48a", name: "#fff" },
  ring: { label: "Benzene", ground: "#c24615", ink: "#fff", name: "#fff" },
  moon: { label: "Seven Nights", ground: "#22315c", ink: "#f7f3dc", name: "#fff" },
  line: { label: "Hydrogen Light", ground: "#0c0d13", ink: "#fff", name: "#fff" },
  tour: { label: "Grand Tour", ground: "#123a52", ink: "#ffd591", name: "#fff" },
  chaos: { label: "Strange Attractor", ground: "#4a1033", ink: "#ffc2ad", name: "#fff" },
  echo: { label: "Interference", ground: "#f6b817", ink: "#18130a", name: "#18130a" },
};
export const plateName = (plate: string) => `${PLATES[plate]?.label ?? "Picture"} frame`;
export const plateArt = (file: string) => `${import.meta.env.BASE_URL}frames/${file}.svg`;
