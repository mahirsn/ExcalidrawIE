/**
 * Matters to begin with. Each is only a list of values, the same list that
 * anybody can fill in for a matter of their own: nothing in the app asks
 * what a matter is called.
 *
 * Densities, refractive indices and heats are those of OpenStax, University
 * Physics (volume 1, table 14.1; volume 3, table 1.1; volume 2, tables 1.3
 * and 1.4): https://openstax.org/details/books/university-physics-volume-1
 * The index of olive oil is from the Codex Alimentarius (CXS 33-1981). Glass
 * has the round 1.5 of school books. Solids are at about 20 °C, liquids too.
 *
 * What dissolves: densities and melting points of the CRC Handbook. In water,
 * NaCl as in https://pmc.ncbi.nlm.nih.gov/articles/PMC11079913, KNO₃ by Seidell;
 * others as in https://en.wikipedia.org/wiki/Solubility_table. Heats of
 * solution are those of NSRDS-NBS 2 (1965), without end thinned. Brine at
 * 20 °C by the CRC Handbook, 86th edition, 8-71.
 *
 * Resistivities at 20 °C are those of OpenStax, volume 2, table 9.1; of water,
 * wood and glass a round one of what is usual. Of the elements only those in
 * that table are known here.
 *
 * Elements have the values of PubChem (see elements.ts). It has no heat
 * capacities: for solids and liquids Dulong and Petit's 3·R for each mole
 * stands in, and for gases what one or two atoms take. Their heats of melting
 * and boiling aren't known here, and left out.
 */
import { ELEMENTS } from "./elements";

export const STATES = ["solid", "liquid", "gas"] as const;
export type MatterState = typeof STATES[number];

/** the least, the most, and what a matter has that nobody said more about */
export const LIMITS = {
  /** kg/m³ */
  density: [0.01, 25_000, 1000],
  /** 1: light goes through it; 0: it ends there */
  clear: [0, 1, 1],
  /** the refractive index for yellow light */
  index: [1, 4, 1.333],
  /** the smaller, the more colors part; 0: they don't */
  abbe: [0, 100, 0],
  /** share of the light that is lost in each metre */
  absorbs: [0, 1, 0],
  friction: [0, 2, 0.5],
  bounce: [0, 1, 0.4],
  /** K */
  melts: [0, 10_000, 0],
  boils: [0, 10_000, 10_000],
  /** J/(kg·K) */
  solid: [1, 20_000, 1000],
  liquid: [1, 20_000, 1000],
  steam: [1, 20_000, 1000],
  /** J/kg */
  fusion: [0, 1e8, 0],
  vapor: [0, 1e8, 0],
  /** of a liquid: salts dissolve in it as in water, 1, or not at all, 0 */
  polar: [0, 1, 1],
  /** g in 100 g of such a liquid, at 0 °C and at 100 °C; between them it
   * grows by the same share with each degree */
  cold: [0, 1000, 0],
  hot: [0, 1000, 0],
  /** J/kg that it takes from the liquid to dissolve; below 0 it warms it */
  cools: [-1e7, 1e7, 0],
  /** kg/m³ that it counts with once it is dissolved; 0: as before */
  dissolved: [0, 25_000, 0],
  /** by how much the index grows when all is it, as if it went on evenly */
  bends: [-1, 1, 0],
  /** mm across a grain */
  grain: [0.01, 50, 0.4],
  /** Ω·m; what nobody said more about keeps a current off */
  resists: [1e-9, 1e18, 1e16],
  /** g/mol, by which a gas is counted */
  molar: [1, 1000, 28.96],
} as const;
export type Quantity = keyof typeof LIMITS;

export type Preset = {
  state: MatterState;
  formula?: string;
  /** °C, and g that 100 g of water take there; counts before cold and hot */
  curve?: readonly (readonly [celsius: number, grams: number])[];
  /** what it colors the liquid, and how much of it in 100 g makes it deep */
  tint?: readonly [color: string, grams: number];
  /** what it is filled with, unless somebody gave it a color of their own */
  color: string;
} & Partial<Record<Quantity, number>>;

const known = <T extends string>(all: Record<T, Preset>) => all;
/** One value for each 10 °C, from 0 on. */
const evenly = (grams: readonly number[]) =>
  grams.map((value, i) => [10 * i, value] as const);

export const PRESETS = known({
  water: {
    ...{ state: "liquid", color: "#a5d8ff", density: 1000 },
    ...{ index: 1.333, abbe: 56, melts: 273.15, boils: 373.15 },
    ...{ solid: 2100, liquid: 4186, steam: 2010 },
    ...{ fusion: 334_000, vapor: 2_256_000, molar: 18.015 },
  },
  oil: {
    ...{ state: "liquid", color: "#ffec99", density: 920, polar: 0 },
    ...{ index: 1.469, liquid: 1970 },
  },
  alcohol: {
    ...{ state: "liquid", color: "#eebefa", density: 806, polar: 0 },
    ...{ index: 1.361, melts: 159, boils: 351.4 },
    ...{ liquid: 2450, fusion: 104_000, vapor: 854_000, molar: 46.07 },
  },
  glycerin: {
    ...{ state: "liquid", color: "#ffd8a8", density: 1260, polar: 0 },
    ...{ index: 1.473, liquid: 2410 },
  },
  mercury: {
    ...{ state: "liquid", color: "#ced4da", density: 13_600 },
    ...{ clear: 0, polar: 0, melts: 234.3, boils: 629.9 },
    resists: 9.8e-7,
    ...{
      solid: 140,
      liquid: 139,
      fusion: 11_800,
      vapor: 272_000,
      molar: 200.59,
    },
  },
  ice: {
    ...{ state: "solid", color: "#e7f5ff", density: 917 },
    ...{ index: 1.309, friction: 0.05, bounce: 0.2 },
    ...{ melts: 273.15, boils: 373.15 },
    ...{ solid: 2100, liquid: 4186, steam: 2010 },
    ...{ fusion: 334_000, vapor: 2_256_000, molar: 18.015 },
  },
  glass: {
    ...{ state: "solid", color: "#d0ebff", density: 2600 },
    ...{ index: 1.5, solid: 840, liquid: 840 },
  },
  diamond: {
    ...{ state: "solid", color: "#c5f6fa", density: 3510 },
    ...{ index: 2.419, abbe: 55, solid: 509, liquid: 509 },
  },
  wood: {
    ...{ state: "solid", color: "#eebe8f", density: 710 },
    ...{ clear: 0, solid: 1700, liquid: 1700 },
  },
  rubber: {
    ...{ state: "solid", color: "#868e96", density: 1100 },
    ...{ clear: 0, friction: 1, bounce: 0.8 },
  },
  stone: {
    ...{ state: "solid", color: "#adb5bd", density: 2400 },
    ...{ clear: 0, bounce: 0.1, solid: 840, liquid: 840 },
  },
  aluminium: {
    ...{ state: "solid", color: "#dee2e6", density: 2700 },
    ...{ clear: 0, bounce: 0.2, melts: 933.5, boils: 2743 },
    resists: 2.65e-8,
    ...{ solid: 897, liquid: 1180, steam: 770 },
    ...{ fusion: 397_000, vapor: 10_900_000 },
  },
  iron: {
    ...{ state: "solid", color: "#ced4da", density: 7860 },
    ...{ clear: 0, bounce: 0.2, melts: 1811, boils: 3134 },
    resists: 9.71e-8,
    ...{ solid: 449, liquid: 820, steam: 450 },
    ...{ fusion: 247_000, vapor: 6_090_000 },
  },
  copper: {
    ...{ state: "solid", color: "#e8a87c", density: 8920 },
    ...{ clear: 0, bounce: 0.2, melts: 1357.8, boils: 2835 },
    resists: 1.68e-8,
    ...{ solid: 385, liquid: 490, steam: 330 },
    ...{ fusion: 205_000, vapor: 4_730_000 },
  },

  // ---- gases, at 20 °C and the pressure of the sea's air ----
  air: {
    ...{ state: "gas", color: "#d0ebff", density: 1.204, index: 1, clear: 1 },
    ...{ molar: 28.96, steam: 1005, melts: 60, boils: 79 },
  },
  carbonDioxide: {
    ...{ state: "gas", color: "#ced4da", density: 1.842, index: 1, clear: 1 },
    ...{ formula: "CO₂", molar: 44.01, steam: 844, melts: 194.7, boils: 194.7 },
  },

  // ---- what dissolves in water ----
  salt: {
    ...{ state: "solid", color: "#f8f9fa", formula: "NaCl", density: 2170 },
    ...{ index: 1.544, melts: 1073.9, boils: 1686, cools: 66_400 },
    ...{ solid: 864, liquid: 864, dissolved: 2700, bends: 0.179 },
    curve: evenly([
      ...[35.65, 35.72, 35.89, 36.09, 36.37, 36.69],
      ...[37.04, 37.46, 37.93, 38.47, 38.99],
    ]),
  },
  saltpetre: {
    ...{ state: "solid", color: "#f1f3f5", formula: "KNO₃", density: 2109 },
    ...{ index: 1.47, melts: 607, boils: 673, cools: 345_000 },
    ...{ solid: 940, liquid: 940 },
    curve: evenly([
      ...[13.3, 20.9, 31.6, 45.8, 63.9, 85.5, 110, 138, 169, 202, 246],
    ]),
  },
  sodiumNitrate: {
    ...{ state: "solid", color: "#f1f3f5", formula: "NaNO₃", density: 2257 },
    ...{ index: 1.587, melts: 581, boils: 653, cools: 241_000 },
    ...{ solid: 1095, liquid: 1095 },
    curve: [
      ...([
        [0, 73],
        [10, 80.8],
        [20, 87.6],
        [30, 94.9],
      ] as const),
      ...([
        [40, 102],
        [60, 122],
        [80, 148],
        [100, 180],
      ] as const),
    ],
  },
  sugar: {
    ...{ state: "solid", color: "#ffffff", density: 1587, index: 1.54 },
    formula: "C₁₂H₂₂O₁₁",
    curve: evenly([
      ...[181.9, 190.6, 201.9, 216.7, 235.6, 259.6],
      ...[288.8, 323.7, 365.1, 414.9, 476],
    ]),
  },
  blueVitriol: {
    ...{ state: "solid", color: "#4dabf7", density: 2286, index: 1.52 },
    ...{ formula: "CuSO₄·5H₂O", tint: ["#339af0", 20] },
    curve: [
      ...([
        [0, 23.1],
        [10, 27.5],
        [20, 32],
        [30, 37.8],
      ] as const),
      ...([
        [40, 44.6],
        [60, 61.8],
        [80, 83.8],
        [100, 114],
      ] as const),
    ],
  },
  permanganate: {
    ...{ state: "solid", color: "#862e9c", density: 2700, index: 1.59 },
    ...{ formula: "KMnO₄", tint: ["#9c36b5", 0.5] },
    curve: evenly([2.83, 4.31, 6.34, 9.03, 12.6, 16.9, 22.1]),
  },
  dichromate: {
    ...{ state: "solid", color: "#fd7e14", density: 2680, index: 1.738 },
    ...{ formula: "K₂Cr₂O₇", tint: ["#ff922b", 5] },
    curve: [
      ...([
        [0, 4.7],
        [10, 7],
        [20, 12.3],
        [30, 18.1],
      ] as const),
      ...([
        [40, 26.3],
        [50, 34],
        [60, 45.6],
        [80, 73],
      ] as const),
    ],
  },
  lime: {
    ...{ state: "solid", color: "#f8f9fa", formula: "Ca(OH)₂" },
    ...{ density: 2211, index: 1.574 },
    curve: [
      ...([
        [0, 0.189],
        [10, 0.182],
        [20, 0.173],
        [30, 0.16],
      ] as const),
      ...([
        [40, 0.141],
        [60, 0.121],
        [80, 0.086],
        [100, 0.068],
      ] as const),
    ],
  },
});
/** R in J/(mol·K) */
const R = 8.314;
/** Ω·m */
const RESISTS: Partial<Record<string, number>> = {
  ...{ Ag: 1.59e-8, Cu: 1.68e-8, Au: 2.44e-8, Al: 2.65e-8, W: 5.6e-8 },
  ...{ Fe: 9.71e-8, Pt: 1.06e-7, Pb: 2.2e-7, Hg: 9.8e-7 },
  ...{ C: 3.5e-5, Ge: 0.6, Si: 2300, S: 1e15 },
};
/** metals that aren't grey */
const COLORED: Partial<Record<string, string>> = {
  ...{ Cu: "#e8a87c", Au: "#fcc419" },
};
const TWO = ["H", "N", "O", "F", "Cl"];
const FILLED = {
  ...{ nonmetal: "#ffec99", noble: "#d0bfff", alkali: "#ffc9c9" },
  ...{ earth: "#ffd8a8", metalloid: "#b2f2bb", halogen: "#a5d8ff" },
  ...{ post: "#ced4da", transition: "#dee2e6", lanthanide: "#fcc2d7" },
  actinide: "#eebefa",
} as const;
const elements = new Map(
  ELEMENTS.map((one): [string, Preset] => {
    const { symbol, weight, state, melts, boils, density, block } = one;
    const isGas = state === "gas";
    const solid = Math.round((3 * R * 1000) / weight);
    // two atoms together turn as well, and weigh twice as much
    const isTwo = TWO.includes(symbol);
    const molar = isTwo ? 2 * weight : weight;
    const steam = Math.round(((isTwo ? 3.5 : 2.5) * R * 1000) / molar);
    return [
      symbol,
      {
        ...{ state, color: COLORED[symbol] ?? FILLED[block], formula: symbol },
        ...{ clear: isGas ? 1 : 0, index: 1, polar: 0 },
        ...{ solid, liquid: solid, steam },
        molar,
        ...(RESISTS[symbol] && { resists: RESISTS[symbol] }),
        ...(density !== undefined && { density }),
        ...(melts !== undefined && { melts }),
        ...(boils !== undefined && { boils }),
      },
    ];
  }),
);

export type PresetName = keyof typeof PRESETS;
export const PRESET_NAMES = Object.keys(PRESETS) as PresetName[];
/** One of those above, or an element by its symbol. */
export const presetOf = (name: unknown): Preset | null =>
  typeof name !== "string"
    ? null
    : PRESET_NAMES.includes(name as PresetName)
    ? PRESETS[name as PresetName]
    : elements.get(name) ?? null;

const COLORS = new Set([
  ...Object.values(FILLED),
  ...(Object.values(COLORED) as string[]),
  ...PRESET_NAMES.map((name) => PRESETS[name].color),
]) as ReadonlySet<string>;
export const isColorOfMatter = (color: string) => COLORS.has(color);
