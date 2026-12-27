/** The main menu, and what the profile button opens. Daily has its own entry on Play. */
/** `phone`: a shorter name where the full one would not fit. */
export const MAIN: { href: string; label: string; phone?: string }[] = [
  { href: "/", label: "Play" },
  { href: "/multiplayer", label: "Multiplayer" },
  { href: "/team", label: "Team" },
  { href: "/performance", label: "My Progress", phone: "Progress" },
  { href: "/bank", label: "Question Bank", phone: "Questions" },
];
export const PROFILE = [
  { href: "/achievements", label: "Awards" },
  { href: "/collection", label: "Collection" },
  { href: "/settings", label: "Settings" },
];
export const isHere = (href: string, loc: string) => (href === "/" ? loc === "/" : loc === href || loc.startsWith(`${href}/`));
