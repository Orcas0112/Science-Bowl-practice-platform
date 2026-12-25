// Builds artifacts/api-server/src/game/art.data.json from handpicked game-icons glyphs (CC BY 3.0) and original compositions.
// Usage: node scripts/achievement-art/build.cjs
const path = require("path");
const set = require(require.resolve("@iconify-json/game-icons/icons.json", { paths: [path.resolve("artifacts/api-server")] }));

// number: "main" or "main+accent". Every main glyph is used once.
const PICK = {
1:"perspective-dice-six-faces-random+check-mark",2:"abstract-050",3:"backward-time",4:"twin-shell",5:"broken-wall+circuitry",6:"triorb",7:"meeple-circle+magnifying-glass",8:"rolling-dices",9:"spell-book+sparkles",10:"mesh-network",11:"clockwise-rotation+brain",12:"scales",
13:"CUSTOM42",14:"bullseye",15:"two-coins",16:"mirror-mirror",17:"stabbed-note+twin-shell",18:"portal",19:"domino-tiles",20:"spiral-shell",21:"checkered-diamond",22:"fluffy-trefoil",23:"laurel-crown+stars-stack",24:"CUSTOM18",
25:"stopwatch",26:"sands-of-time",27:"third-eye",28:"think+light-bulb",29:"hourglass+clockwise-rotation",30:"gears+alarm-clock",31:"echo-ripples",32:"finish-line",33:"sunrise",34:"bookmarklet",35:"photo-camera",36:"metronome",
37:"CUSTOMEMC",38:"empty-hourglass",39:"pie-slice+PI",40:"abacus",41:"galaxy",42:"gold-stack+sparkles",43:"gravitation",44:"chemical-drop+magnifying-glass",45:"processor",46:"thermometer-cold",47:"sun",48:"infinity",
49:"ambulance",50:"candle-flame",51:"card-exchange",52:"campfire",53:"queen-crown",54:"jester-hat",55:"crossed-swords+wingfoot",56:"long-antennae-bug",57:"boxing-glove",58:"pendulum-swing",59:"mine-explosion+crossed-swords",60:"film-spool",
61:"lightning-trio",62:"CUSTOMFAST",63:"laser-precision",64:"card-joker",65:"chess-knight",66:"frozen-arrow+lightning-storm",67:"meditation",68:"breaking-chain",69:"cartwheel",70:"diamond-trophy",71:"trophy-cup",72:"return-arrow",73:"CUSTOMCOMEBACK",74:"tornado",75:"wind-slap",76:"atom-core+stopwatch",77:"sling",78:"shield-reflect",79:"linked-rings",80:"burning-passion" ,81:"sprout",82:"pressure-cooker",83:"speaker+flag-objective",84:"mountain-climbing",85:"stone-tower",
86:"CUSTOMAPPLE",87:"CUSTOMCIRCUIT",88:"light-bulb",89:"sound-waves",90:"brain+infinity",91:"crossed-bones+sparkles",92:"compass",93:"inverted-dice-3",94:"crossed-chains",95:"molecule",96:"erlenmeyer+sparkles",97:"dna1+CUSTOMBRANCH",98:"footprint+magnifying-glass",99:"virus",100:"rocket",101:"ringed-planet+defense-satellite",102:"stone-block",103:"power-lightning",104:"power-generator",105:"hexes",
106:"three-friends+team-idea",107:"brain-stem",108:"star-cycle",109:"anticlockwise-rotation",110:"weight-lifting-up+queen-crown",111:"beach-bucket",112:"divided-square",113:"orbital",114:"bubbling-flask",115:"ring",116:"exit-door",117:"rank-3",118:"radial-balance",119:"chemical-arrow",120:"captain-hat-profile",
121:"shaking-hands",122:"cycle",123:"binoculars",124:"puzzle",125:"fireflake",
126:"moon-bats",127:"drama-masks",128:"megaphone",129:"silenced",130:"microphone",131:"settings-knobs",132:"locked-chest",133:"time-trap",134:"dinosaur-bones",135:"bookshelf",136:"magic-potion",137:"cat",138:"swiss-army-knife",139:"cardboard-box-closed+sparkles" ,140:"notebook",
141:"CUSTOMUNIFIED",142:"dice-twenty-faces-twenty",143:"CUSTOMGRAPH",144:"CUSTOMOMNI",145:"crown",146:"ancient-columns",147:"solar-system",148:"mighty-force",149:"dream-catcher+team-upgrade",150:"gems",
151:"footsteps",152:"hiking",153:"path-distance",154:"mountaintop",155:"summits",156:"podium-winner",157:"laurels",158:"laurels-trophy",159:"crowned-explosion",160:"star-medal",161:"diploma",162:"book-pile",163:"graduate-cap",164:"idea",165:"archive-research",166:"triangle-target",167:"magnet",168:"round-bottom-flask",169:"plant-seed",170:"battery-100",171:"earth-america",172:"pencil-ruler",173:"lightning-frequency",174:"fizzing-flask",175:"microscope",176:"solar-power",177:"rocket-flight",178:"star-swirl",179:"calendar",180:"small-fire",181:"flame",182:"celebration-fire",183:"target-arrows",184:"sun-radiations",185:"conversation",186:"party-popper",187:"meeple-group",188:"present",189:"treasure-map",190:"lightning-bow",191:"upgrade",192:"thumb-up",
};
const icon = (name) => {
  const real = set.icons[name] ?? (set.aliases?.[name] && set.icons[set.aliases[name].parent]);
  if (!real) throw new Error("missing icon " + name);
  return real.body;
};
const place = (body, x, y, size, extra = "") => `<g transform="translate(${x} ${y}) scale(${size / 512})"${extra}>${body}</g>`;
const accent = ' style="color:var(--art-accent)"';
const text = (t, x, y, size, extra = "") => `<text x="${x}" y="${y}" font-size="${size}" font-family="Georgia, serif" font-weight="700" text-anchor="middle" fill="currentColor"${extra}>${t}</text>`;
const line = (d, w = 22, extra = "") => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const star = (x, y, s) => place(icon("round-star"), x, y, s, accent);
const CUSTOM = {
  CUSTOM42: () => text("42", 256, 342, 250) + star(36, 40, 96) + star(380, 56, 80) + star(70, 384, 70) + star(372, 368, 108),
  CUSTOM18: () => `<rect x="24" y="104" width="464" height="304" rx="16" fill="none" stroke="currentColor" stroke-width="22"/>` + line("M24 188H488", 16) + text("SCORE", 256, 168, 52) + text("4+4+10", 256, 330, 116, accent),
  CUSTOMFAST: () => `<path d="M350 24L196 278H288L232 488L462 196H352L448 24Z" fill="currentColor"/>` + line("M40 148H236M16 256H150M64 364H196", 30, accent),
  CUSTOMCOMEBACK: () => line("M32 92L128 188L176 150L244 284", 24, ' stroke-dasharray="52 34"') + line("M244 408L330 268L378 318L466 92", 38, accent) + line("M376 96L468 84L478 178", 38, accent),
  CUSTOMAPPLE: () => place(icon("shiny-apple"), 140, 16, 232, accent) + line("M256 268V420M216 376L256 424L296 376", 20) + line("M48 470H464M64 470L190 356", 18) + text("F = ma", 390, 392, 54),
  CUSTOMCIRCUIT: () => line("M64 176H150L174 128L218 224L262 128L306 224L338 176H448V392H294M218 392H64V176", 24) + line("M218 344V440M294 368V416", 26, accent) + text("Ω", 256, 100, 96, accent),
  CUSTOMUNIFIED: () => line("M256 92L398 174V338L256 420L114 338V174ZM256 92V420M114 174L398 338M398 174L114 338", 10) + ["Σ,256,112","π,416,196","∫,416,372","Ω,256,464","λ,96,372","Δ,96,196"].map((s) => { const [t, x, y] = s.split(","); return `<circle cx="${x}" cy="${y - 24}" r="50" fill="var(--art-plate, #fff)" stroke="currentColor" stroke-width="10"/>` + text(t, x, y - 2, 68); }).join("") + place(icon("atom"), 196, 196, 120, accent),
  CUSTOMGRAPH: () => line("M48 48V464H464", 22) + line("M72 300L150 372L214 408L262 352L318 380L446 96", 36, accent) + line("M370 100L450 86L466 166", 36, accent),
  CUSTOMOMNI: () => place(icon("open-book"), 106, 176, 300) + place(icon("atom"), 206, 18, 100, accent) + place(icon("molecule"), 30, 82, 96, accent) + place(icon("ringed-planet"), 386, 82, 96, accent) + place(icon("dna1"), 56, 390, 90, accent) + place(icon("light-bulb"), 366, 390, 90, accent),
  CUSTOMBRANCH: () => line("M20 150V90H110M20 90V30H110M60 90L110 150", 20, ' transform="translate(350 20)"'),
  CUSTOMEMC: () => text("E=mc&#178;", 256, 300, 128) + place(icon("atom"), 186, 20, 140, accent) + line("M96 372H416", 16),
  PI: () => text("π", 376, 176, 210, accent),
};
const art = {}, mains = new Map(), problems = [];
for (let n = 1; n <= 192; n++) {
  const spec = PICK[n];
  if (!spec) { problems.push(n + " has no art"); continue; }
  const [main, second] = spec.split("+");
  if (mains.has(main)) problems.push(`${n} repeats ${main} from ${mains.get(main)}`);
  mains.set(main, n);
  try {
    let svg = CUSTOM[main] ? CUSTOM[main]() : second ? place(icon(main), 16, 56, 416) : icon(main);
    if (second) svg += CUSTOM[second] ? CUSTOM[second]() : place(icon(second), 316, 4, 190, accent);
    art["a" + String(n).padStart(3, "0")] = svg;
  } catch (e) { problems.push(n + " " + e.message); }
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
require("fs").writeFileSync("artifacts/api-server/src/game/art.data.json", JSON.stringify(art));
console.log(Object.keys(art).length, "drawn", new Set(Object.values(art)).size, "distinct");
