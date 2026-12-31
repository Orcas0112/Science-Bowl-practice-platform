export type Family = "nonmetal" | "noble" | "alkali" | "alkaline" | "metalloid" | "halogen" | "metal" | "transition" | "lanthanide" | "actinide" | "unknown";

export const FAMILY: Record<Family, { label: string; color: string }> = {
  nonmetal: { label: "Nonmetal", color: "#2f9e6e" },
  noble: { label: "Noble gas", color: "#8b5cf6" },
  alkali: { label: "Alkali metal", color: "#e0533d" },
  alkaline: { label: "Alkaline earth metal", color: "#e08a1e" },
  metalloid: { label: "Metalloid", color: "#5b8c2a" },
  halogen: { label: "Halogen", color: "#0e9aa7" },
  metal: { label: "Post-transition metal", color: "#5f7c95" },
  transition: { label: "Transition metal", color: "#3b74c9" },
  lanthanide: { label: "Lanthanide", color: "#c2569b" },
  actinide: { label: "Actinide", color: "#a8483f" },
  unknown: { label: "Chemistry not confirmed", color: "#77808c" },
};

export interface ElementInfo { n: number; symbol: string; name: string; family: Family; fact: string; row: number; col: number }

// symbol | name | family | fact, in order of atomic number
const DATA = `H|Hydrogen|nonmetal|The lightest element, and the most common one in the universe.
He|Helium|noble|Discovered in the Sun's light before it was found on Earth.
Li|Lithium|alkali|The lightest metal. It powers rechargeable batteries.
Be|Beryllium|alkaline|The James Webb Space Telescope's mirrors are made of it.
B|Boron|metalloid|Added to glass so that it survives sudden heating.
C|Carbon|nonmetal|Diamond and pencil graphite are both pure carbon.
N|Nitrogen|nonmetal|Makes up about 78% of the air you breathe.
O|Oxygen|nonmetal|The most common element in Earth's crust by mass.
F|Fluorine|halogen|The most electronegative element of all.
Ne|Neon|noble|Glows red-orange in electric signs.
Na|Sodium|alkali|A metal soft enough to cut with a knife. It reacts strongly with water.
Mg|Magnesium|alkaline|Sits at the center of every chlorophyll molecule.
Al|Aluminum|metal|The most common metal in Earth's crust.
Si|Silicon|metalloid|The semiconductor inside most computer chips.
P|Phosphorus|nonmetal|Part of the backbone of DNA.
S|Sulfur|nonmetal|Bright yellow, and once called brimstone.
Cl|Chlorine|halogen|Joins with sodium to make table salt.
Ar|Argon|noble|The third most common gas in dry air.
K|Potassium|alkali|Its symbol comes from the Latin name kalium.
Ca|Calcium|alkaline|The most common metal in your body.
Sc|Scandium|transition|Mendeleev predicted it before anyone found it.
Ti|Titanium|transition|As strong as many steels, but much lighter.
V|Vanadium|transition|Named after Vanadis, the Norse goddess Freyja.
Cr|Chromium|transition|Gives rubies their red color, and stainless steel its shine.
Mn|Manganese|transition|Plants need it to split water in photosynthesis.
Fe|Iron|transition|The center of the hemoglobin that carries oxygen in blood.
Co|Cobalt|transition|Found at the center of vitamin B12.
Ni|Nickel|transition|One of the few elements that is magnetic at room temperature.
Cu|Copper|transition|Conducts electricity better than any metal except silver.
Zn|Zinc|transition|Coats steel to protect it from rust.
Ga|Gallium|metal|Melts in your hand, at about 30 °C.
Ge|Germanium|metalloid|The first transistor was made with it.
As|Arsenic|metalloid|Turns straight from solid to gas at normal pressure.
Se|Selenium|nonmetal|Named after the Moon, from the Greek selene.
Br|Bromine|halogen|The only nonmetal that is liquid at room temperature.
Kr|Krypton|noble|Its orange-red light once defined the length of the meter.
Rb|Rubidium|alkali|Used in some atomic clocks.
Sr|Strontium|alkaline|Gives fireworks their bright red.
Y|Yttrium|transition|One of four elements named after the village of Ytterby, Sweden.
Zr|Zirconium|transition|Holds the fuel in many nuclear reactors.
Nb|Niobium|transition|Used in the superconducting magnets of MRI scanners.
Mo|Molybdenum|transition|Helps bacteria turn nitrogen from the air into food for plants.
Tc|Technetium|transition|The lightest element with no stable form.
Ru|Ruthenium|transition|Named after Ruthenia, a Latin name linked to Russia.
Rh|Rhodium|transition|Cleans car exhaust in catalytic converters.
Pd|Palladium|transition|Can absorb hundreds of times its own volume of hydrogen.
Ag|Silver|transition|The best conductor of electricity of any element.
Cd|Cadmium|transition|Used in rechargeable nickel-cadmium batteries.
In|Indium|metal|Part of the clear conducting layer in touchscreens.
Sn|Tin|metal|Mixed with copper, it makes bronze.
Sb|Antimony|metalloid|Its symbol comes from the Latin stibium.
Te|Tellurium|metalloid|Named after the Earth, from the Latin tellus.
I|Iodine|halogen|Your thyroid needs it to make hormones.
Xe|Xenon|noble|Fuels the ion engines of some spacecraft.
Cs|Cesium|alkali|Its atoms define the length of a second.
Ba|Barium|alkaline|Gives fireworks their green.
La|Lanthanum|lanthanide|The element the lanthanides are named after.
Ce|Cerium|lanthanide|The most common of the rare earth elements.
Pr|Praseodymium|lanthanide|Its name means "green twin".
Nd|Neodymium|lanthanide|Makes the strongest common permanent magnets.
Pm|Promethium|lanthanide|The only lanthanide with no stable or nearly stable form.
Sm|Samarium|lanthanide|Its magnets keep working at high temperatures.
Eu|Europium|lanthanide|Made the red color in many older TV screens.
Gd|Gadolinium|lanthanide|Makes MRI scans easier to read.
Tb|Terbium|lanthanide|Makes the green light in some lamps and screens.
Dy|Dysprosium|lanthanide|Its name means "hard to get".
Ho|Holmium|lanthanide|Named after Stockholm. Its atoms are among the most strongly magnetic of any element.
Er|Erbium|lanthanide|Boosts the light signals in long internet cables.
Tm|Thulium|lanthanide|Named after Thule, an old name for the far north.
Yb|Ytterbium|lanthanide|Used in some of the most exact clocks ever built.
Lu|Lutetium|lanthanide|Named after Lutetia, the Roman name for Paris.
Hf|Hafnium|transition|Named after Hafnia, the Latin name for Copenhagen.
Ta|Tantalum|transition|Stores charge in tiny capacitors inside phones.
W|Tungsten|transition|Has the highest melting point of any metal.
Re|Rhenium|transition|Helps jet engine blades survive extreme heat.
Os|Osmium|transition|The densest element found in nature.
Ir|Iridium|transition|A thin layer of it marks the asteroid impact linked to the end of the dinosaurs.
Pt|Platinum|transition|Speeds up reactions in fuel cells and car exhausts.
Au|Gold|transition|So easy to shape that one gram can be beaten into a sheet of about a square meter.
Hg|Mercury|transition|The only metal that is liquid at room temperature and normal pressure.
Tl|Thallium|metal|Named after the Greek word for a green shoot, for its green light.
Pb|Lead|metal|Its symbol comes from the Latin plumbum, like the word plumber.
Bi|Bismuth|metal|Grows rainbow-colored crystals shaped like staircases.
Po|Polonium|metal|Marie Curie named it after her homeland, Poland.
At|Astatine|halogen|The rarest natural element in Earth's crust.
Rn|Radon|noble|A radioactive gas that can seep into houses from the ground.
Fr|Francium|alkali|Its most stable form has a half-life of only about 22 minutes.
Ra|Radium|alkaline|Discovered by Marie and Pierre Curie. It once made watch dials glow.
Ac|Actinium|actinide|Glows pale blue in the dark, because it is so radioactive.
Th|Thorium|actinide|Named after Thor, the Norse god of thunder.
Pa|Protactinium|actinide|Its name means "before actinium", because it decays into it.
U|Uranium|actinide|Named after the planet Uranus. It fuels most nuclear power plants.
Np|Neptunium|actinide|The first element discovered beyond uranium.
Pu|Plutonium|actinide|Its heat has powered spacecraft such as Voyager.
Am|Americium|actinide|A tiny amount works inside many smoke detectors.
Cm|Curium|actinide|Named after Marie and Pierre Curie.
Bk|Berkelium|actinide|Named after Berkeley, California, where it was first made.
Cf|Californium|actinide|Gives off neutrons, which can help start nuclear reactors.
Es|Einsteinium|actinide|First found in the remains of a hydrogen bomb test.
Fm|Fermium|actinide|Named after the physicist Enrico Fermi.
Md|Mendelevium|actinide|Named after Dmitri Mendeleev, who made the periodic table.
No|Nobelium|actinide|Named after Alfred Nobel, who founded the Nobel Prizes.
Lr|Lawrencium|actinide|Named after Ernest Lawrence, who invented the cyclotron.
Rf|Rutherfordium|transition|Named after Ernest Rutherford, who discovered the atomic nucleus.
Db|Dubnium|transition|Named after Dubna, Russia, home of a famous physics lab.
Sg|Seaborgium|transition|Named after Glenn Seaborg while he was still alive.
Bh|Bohrium|transition|Named after Niels Bohr, who modeled the atom.
Hs|Hassium|transition|Named after the German state of Hesse.
Mt|Meitnerium|unknown|Named after Lise Meitner, who helped explain nuclear fission.
Ds|Darmstadtium|unknown|Named after Darmstadt, Germany, where it was first made.
Rg|Roentgenium|unknown|Named after Wilhelm Röntgen, who discovered X-rays.
Cn|Copernicium|transition|Named after Nicolaus Copernicus, who put the Sun at the center.
Nh|Nihonium|unknown|Named after Japan, from the word Nihon.
Fl|Flerovium|unknown|Named after the Flerov Laboratory in Russia.
Mc|Moscovium|unknown|Named after the Moscow region.
Lv|Livermorium|unknown|Named after a laboratory in Livermore, California.
Ts|Tennessine|unknown|Named after the state of Tennessee.
Og|Oganesson|unknown|The heaviest element known. Only a few atoms have ever been made.`;

export const ROW_ENDS = [2, 10, 18, 36, 54, 86, 118];

/** Where an element sits in the usual 18-column table. Rows 9 and 10 are the two strips below it. */
function place(n: number): { row: number; col: number; line: number } {
  const row = ROW_ENDS.findIndex((end) => n <= end) + 1;
  const i = n - (ROW_ENDS[row - 2] ?? 0);
  if (row === 1) return { row, line: 1, col: n === 1 ? 1 : 18 };
  if (row <= 3) return { row, line: row, col: i <= 2 ? i : i + 10 };
  if (row <= 5) return { row, line: row, col: i };
  if (i <= 2) return { row, line: row, col: i };
  if (i <= 17) return { row, line: row + 3, col: i + 1 };
  return { row, line: row, col: i - 14 };
}

export const ELEMENTS: (ElementInfo & { line: number })[] = DATA.split("\n").map((l, i) => {
  const [symbol, name, family, fact] = l.split("|") as [string, string, Family, string];
  return { n: i + 1, symbol, name, family, fact, ...place(i + 1) };
});
export const element = (n: number) => ELEMENTS[n - 1]!;

/** Completing a row lights its noble gas like a neon sign. */
export const ROW_FRAMES = [
  { name: "Helium glow", color: "#ff9d7a" },
  { name: "Neon sign", color: "#ff4d1f" },
  { name: "Argon arc", color: "#a974ff" },
  { name: "Krypton beam", color: "#59d8c9" },
  { name: "Xenon flash", color: "#3f9bff" },
  { name: "Radon haze", color: "#4fd06b" },
  { name: "Oganesson glow", color: "#ffc93c" },
];

/** Well-known elements get their own color; the rest use their family's. */
const COLOR: Record<number, string> = {
  10: "#ff4d1f", 16: "#d9a800", 17: "#8fae1b", 26: "#8a5a44", 29: "#b8693a", 35: "#a0522d", 47: "#8d9aa8", 53: "#7b3fa0", 80: "#8a99a8",
  77: "#3bb3c4", 78: "#7f9bb3", 79: "#d4a017", 85: "#c2410c", 87: "#e11d48", 88: "#22b8a6", 92: "#55a630", 94: "#e85d04", 99: "#6d5dfc", 117: "#d6409f", 118: "#7c3aed",
};
export const colorOf = (n: number) => COLOR[n] ?? FAMILY[element(n).family].color;

/** The block behind an element's symbol on a name frame: neighbors get very different colors, all dark enough for white letters. */
export const symbolColor = (n: number) => `hsl(${Math.round((n * 137.508) % 360)} 55% 30%)`;

/** A shade of its own for each element's name frame: spread around its family's color, as the periodic table shows it. */
export function frameColor(n: number): string {
  const base = colorOf(n);
  if (COLOR[n]) return base;
  const alike = ELEMENTS.filter((e) => e.family === element(n).family && !COLOR[e.n]);
  const at = alike.findIndex((e) => e.n === n), side = alike.length > 1 ? (at / (alike.length - 1)) * 2 - 1 : 0;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const hue = !d ? 0 : 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  const sat = Math.max(0.35, !d ? 0 : d / (1 - Math.abs(2 * l - 1))); // never so gray that shades look the same
  // Neighbors also alternate between darker and lighter, so that no two are nearly the same.
  return `hsl(${Math.round((hue + side * 27 + 360) % 360)} ${Math.round(sat * 100)}% ${Math.round(Math.min(0.62, Math.max(0.36, l + [-0.07, 0.07, 0][at % 3]!)) * 100)}%)`;
}
