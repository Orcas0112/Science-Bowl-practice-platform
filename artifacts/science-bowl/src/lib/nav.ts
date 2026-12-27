/** The main menu, and what the profile button opens. Daily has its own entry on Play. */
export const MAIN = [
  { href: "/", label: "Play" },
  { href: "/multiplayer", label: "Multiplayer" },
  { href: "/performance", label: "My Progress" },
  { href: "/bank", label: "Question Bank" },
];
export const PROFILE = [
  { href: "/achievements", label: "Awards" },
  { href: "/collection", label: "Collection" },
  { href: "/settings", label: "Settings" },
];
export const isHere = (href: string, loc: string) => (href === "/" ? loc === "/" : loc === href || loc.startsWith(`${href}/`));
