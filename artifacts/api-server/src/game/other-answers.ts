/**
 * Answers that differ from the official key but may also be right, from the reviewed answer audit. They go to a judge, who sees the reason.
 * `answer` is written like an official key, so every accepted way to write it is recognized. `also` lists other natural wordings.
 * The official answer always stays the key.
 */
export interface OtherAnswer { answer: string; also?: string[]; reason: string; source?: string }

const US_POWER = "https://www.eia.gov/energyexplained/electricity/electricity-in-the-us.php";

const ALL_THREE = ["all", "all 3", "all three", "all of them", "all of these", "all of the above", "all three of them", "all three statements", "all of the statements", "1-3", "1 to 3", "1 through 3", "everything"];
const NONE = ["none are true", "none are", "none is true", "none of them are true", "none are correct", "0", "zero", "nothing", "none of the following", "none apply", "none of those", "none of the three", "none of the statements", "none of these statements", "none of the terms", "none of these terms", "neither", "not any"];

const HALF = ["1/2", "½", "1⁄2", "0.5", ".5", "2/4", "one half", "a half", "half", "half a", "half of a"].flatMap((n) => [n, ...["square unit", "square units", "unit squared", "units squared", "units"].map((unit) => `${n} ${unit}`)]);

/** Other names for the official answer that the key does not print, approved in review. They count, on that question only. */
export const ALSO_RIGHT: Record<string, string[]> = { "S14-R13-B23": ["inorganic phosphate", "phosphate ion"] };

export const OTHER_ANSWERS: Record<string, OtherAnswer[]> = {
  "S11-R01-TU14": [{ answer: "X) Hydroelectric", also: ["hydro", "hydropower", "hydro power", "hydroelectricity", "hydroelectric power", "hydroelectric energy"], reason: "This has changed since the question was written. In 2023, hydropower made about 10% of the renewable energy used in the United States and solar about 11%.", source: "https://www.eia.gov/energyexplained/renewable-sources/" }],
  "S11-R02-B18": [{ answer: "3, 4 (accept: shale, quartz sandstone)", also: ["shale and sandstone", "only 3 and 4", "just 3 and 4", "3 and 4 only"], reason: "Arkose is usually poorly to moderately sorted, so it can be left out." }],
  "S11-R02-B20": [{ answer: "Gluons (accept: gluon)", reason: "Gluons carry color charge, so they are confined too." }],
  "S11-R02-TU11": [{ answer: "X) 10", also: ["10%", "10 percent", "ten percent", "about 10", "about 10%"], reason: "This has changed since the question was written. In 2025, wind made about 11% of large-scale US electricity.", source: US_POWER }],
  "S11-R04-B01": [{ answer: "Y) They are diploid", also: ["diploid", "they're diploid"], reason: "Diploid describes the chromosome sets of a whole cell, not one chromatid, so this is not true of them either." }],
  "S11-R06-TU07": [{ answer: "Y) Wind turbines", also: ["wind", "wind power", "wind energy", "wind turbine"], reason: "This has changed since the question was written. In 2025, wind made about 11% of large-scale US electricity and hydropower about 6%.", source: US_POWER }],
  "S11-R07-TU11": [{ answer: "Z) Southwest", also: ["south west", "south-west", "the southwest"], reason: "California and Nevada lead the United States in geothermal power, and they are often counted as the Southwest." }],
  "S11-R11-B05": [{ answer: "Two", also: ["2", "two ATP", "2 ATP", "2 molecules", "two molecules", "two molecules of ATP", "2 molecules of ATP", "2 per glucose", "two per glucose", "2 ATP per glucose"], reason: "One turn of the cycle makes one ATP, but one glucose drives two turns. The question does not say which it means." }],
  "S11-R13-TU09": [{ answer: "W) Agriculture", also: ["irrigation", "farming"], reason: "This has changed since the question was written. In 2015, irrigation took 42% of US fresh water and power plants 34%.", source: "https://pubs.usgs.gov/publication/cir1441" }],
  "S11-R13-TU14": [{ answer: "1/2", also: HALF, reason: "An isosceles triangle with two sides of length 1 also fits in a corner of this rectangle, and its area is 1/2. The question does not say which triangle it means." }],
  "S11-R14-TU06": [
    { answer: "W) Sodium carbonate", reason: "Sodium carbonate contains no hydroxide (OH⁻) of its own, which is the same reason the official answer counts." },
    { answer: "Z) Potassium oxide", reason: "Potassium oxide contains no hydroxide (OH⁻) of its own. This is a weaker case, because it turns into potassium hydroxide in water." },
  ],
  "S11-R14-TU12": [{ answer: "W) Chemical production", also: ["chemicals", "chemical", "chemical manufacturing", "chemical industry"], reason: "It depends on what is counted. In the 2018 government survey, chemicals came first when fuels used as raw materials are counted, and petroleum refining came first without them." }],
  "S11-R16-TU08": [{ answer: "Binary cycle (accept: binary, binary-cycle)", also: ["binary plant", "binary cycle plant", "binary cycle plants", "binary cycle power plant", "binary power plant", "binary cycle geothermal plant", "binary cycle power"], reason: "A close call. Flash steam is still called the most common type, but in 2020 the United States had 93 binary-cycle generators and 79 steam generators.", source: "https://www.eia.gov/todayinenergy/detail.php?id=44576" }],
  "S12-R01-B07": [{ answer: "Z) Lyase", also: ["lyases"], reason: "Some lyases, such as fumarase, add water to a molecule." }],
  "S12-R10-B01": [
    { answer: "Idaho National Laboratory (accept: Idaho, Idaho National Lab, INL)", also: ["Idaho National Laboratory (INL)", "Idaho National Labs", "Idaho Lab", "INEL", "I.N.L.", "INL lab", "Idaho National Engineering Laboratory"], reason: "Argonne built the reactor EBR-I, which made electricity in 1951, but it stands on the Idaho site." },
    { answer: "Oak Ridge National Laboratory (accept: Oak Ridge, Oak Ridge National Lab, ORNL)", also: ["Oak Ridge National Laboratory (ORNL)", "Oak Ridge National Labs", "Oak Ridge Lab", "Oakridge", "Oak Ridge, Tennessee"], reason: "Oak Ridge's Graphite Reactor lit a small bulb in 1948, before EBR-I made electricity in 1951." },
  ],
  "S12-R10-TU11": [{ answer: "X) Jet stream", also: ["jet streams", "jetstream", "polar jet stream"], reason: "A close call. The jet stream also flows from west to east, but its position moves north and south." }],
  "S12-R12-TU03": [{ answer: "Z) Force", also: ["drag force", "drag", "air resistance", "force of air resistance"], reason: "The net force approaches zero, but the drag force approaches the object's weight, which is not zero." }],
  "S12-R14-B07": [{ answer: "1, 2, 3", also: ALL_THREE, reason: "Sound in air is only longitudinal, but sound in solids can also be transverse, and the question does not say what the sound travels through.", source: "https://openstax.org/books/physics/pages/13-1-types-of-waves" }],
  "S12-R14-B11": [{ answer: "1, 2, 3", also: ALL_THREE, reason: "Per square meter, the open ocean has far less photosynthesis than a forest, so statement 2 can be true." }],
  "S12-R15-B17": [{ answer: "None (accept: none of them, none of the above, none of these)", also: NONE, reason: "Strictly, an alkene is made only of carbon and hydrogen, and some compounds with a carbon-carbon double bond are not." }],
  "S12-R15-TU02": [{ answer: "3", also: ["3 only", "only 3", "just 3", "photosynthesis only", "only photosynthesis", "just photosynthesis"], reason: "When calcite forms from bicarbonate in water, it releases carbon dioxide." }],
  "S12-R16-TU04": [{ answer: "W) Cotyledon", also: ["cotyledons"], reason: "In many dicots, such as beans and peas, the cotyledons hold the stored food." }],
  "S13-R03-B13": [{ answer: "1500", also: ["1.5 kg", "1.5 kilograms"], reason: "A close call. Gold is weighed in troy pounds of about 373 grams, but a plain \"pound\" usually means 454 grams." }],
  "S13-R04-B13": [{ answer: "90.8", reason: "The newer IUPAC standard pressure is 100 kPa, which gives 22.7 liters per mole. The official answer uses 1 atmosphere and 22.4." }],
  "S13-R10-TU06": [{ answer: "Z) 25", also: ["25 solar masses", "twenty-five", "twenty-five solar masses"], reason: "It depends on what is measured. The remnant needs about 3 solar masses, but the star it comes from starts with about 20 to 25." }],
  "S13-R14-B16": [{ answer: "3, 2, 1", reason: "It depends on the kind of day. From one sunrise to the next, Venus takes about 117 Earth days and Mercury about 176." }],
  "S13-R16-TU08": [{ answer: "W) They do not require ATP", also: ["they don't require ATP", "don't require ATP", "they don't need ATP", "they do not need ATP", "do not require ATP", "don't need ATP", "do not need ATP", "no ATP"], reason: "Many of these pumps run on ion gradients, not on ATP." }],
  "S13-R17-TU20": [{ answer: "Y) Jawless with soft bodies", also: ["jawless and soft bodied", "soft bodied and jawless", "jawless soft bodies"], reason: "The oldest known fish fossils are jawless and soft-bodied." }],
  "S14-R05-B04": [{ answer: "None (accept: none of them, none of the above, none of these)", also: NONE, reason: "In low Earth orbit, gravity is still about 90% as strong as on the ground, so the real weight is not nearly zero. Astronauts only feel weightless." }],
  "S14-R07-TU11": [{ answer: "Colloid (accept: colloidal, colloidal mixture, colloidal dispersion)", also: ["colloids", "colloidal solution", "colloidal suspension", "colloidal dispersions"], reason: "An aerosol is a standard example of a colloid." }],
  "S14-R08-TU12": [{ answer: "Two", also: ["2", "two magnets", "2 magnets", "two bar magnets", "2 bar magnets"], reason: "Two bar magnets side by side, facing opposite ways, also make four poles." }],
  "S14-R09-B06": [{ answer: "Cosmic rays (accept: cosmic ray, cosmic radiation, galactic cosmic rays)", also: ["galactic cosmic radiation", "galactic cosmic ray", "cosmic rays from space"], reason: "Cosmic rays are the main source of the protons in the inner belt." }],
  "S14-R10-B19": [{ answer: "2, 3", also: ["dikes and cross cutting relationships", "only 2 and 3", "just 2 and 3", "2 and 3 only"], reason: "Strike and dip give the direction and tilt of a layer, not its age." }],
  "S14-R10-TU08": [{ answer: "W) Dissolving a salt in water", also: ["dissolving salt", "dissolving salt in water", "dissolving a salt"], reason: "Dissolving salt is usually taught as a physical change, so it is not a chemical change either." }],
  "S14-R13-B23": [
    { answer: "PO₄³⁻", also: ["PO4 3-", "PO4 (3-)"], reason: "PO₄³⁻ is the formula of the phosphate ion. The official answer leaves out its charge." },
    { answer: "HPO₄²⁻", also: ["HPO4 2-", "H₂PO₄⁻", "H2PO4^-", "H2PO4-", "Pi", "Pᵢ", "P_i"], reason: "Phosphate released in a cell is mostly HPO₄²⁻ and H₂PO₄⁻, together written Pᵢ (inorganic phosphate)." },
  ],
  "S14-R15-B12": [{ answer: "1, 2, 3", also: ALL_THREE, reason: "A close call. Spindle microtubules are crosslinked during cytokinesis, but cytokinesis is often counted apart from mitosis." }],
  "S14-R16-TU12": [{ answer: "PO₄³⁻", also: ["PO4 3-", "PO4 (3-)"], reason: "PO₄³⁻ is the usual formula of the phosphate ion, which has a charge of 3−. The official answer prints PO₄⁻." }],
  "S16-R02-B16": [{ answer: "Y) Mercury", also: ["Hg"], reason: "It depends on the unit. Per mole, mercury needs about 59 kJ and water about 41. Per gram, water needs more." }],
  "S16-R08-B16": [{ answer: "1, 2, 3", also: ALL_THREE, reason: "NASA satellites found that magnetic reconnection sets off the substorms that brighten auroras.", source: "https://www.nasa.gov/news-release/nasa-satellites-discover-what-powers-northern-lights" }],
};
