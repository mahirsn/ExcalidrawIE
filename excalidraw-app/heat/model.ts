/**
 * What a drawn thing is for heat. It is kept with the element as data. A
 * document may come from anywhere: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { areaOf, readMatter } from "../matter/model";
import { ownRules, DEPTH } from "../physics/rules";

import { SUBSTANCES } from "./heat";

import type { Matter } from "../matter/model";
import type { SubstanceName } from "./heat";

export const ROLES = [
  ...(["body", "heater", "rod", "thermometer"] as const),
  // it keeps the steam that is in it
  "room",
] as const;
export type Role = typeof ROLES[number];

/** the least, the most, and what it is when nobody says it */
export const LIMITS = {
  /** of a body: kg */
  weight: [0.001, 100_000, 0.1],
  /** of a body: K at the start */
  warmth: [1, 5000, 293.15],
  /** of a body: W/K that it gives to the air */
  loses: [0, 1000, 0],
  /** of a liquid: 1: its steam leaves it, 0: that stays with it */
  steams: [0, 1, 0],
  /** of a liquid that steams: m/s at which air takes what evaporates below
   * the boiling point, about 0.008 in a still room; 0: it only boils */
  dries: [0, 1, 0],
  /** of a heater: W; below 0 it cools */
  watts: [-100000, 100000, 1000],
  /** of a heater: 0 is off */
  on: [0, 1, 1],
  /** of a rod: W/K between its ends */
  conducts: [0, 10000, 50],
} as const;
export type Amount = keyof typeof LIMITS;
export const AMOUNTS: Record<Role, readonly Amount[]> = {
  body: ["weight", "warmth", "loses", "steams", "dries"],
  heater: ["watts", "on"],
  rod: ["conducts"],
  thermometer: [],
  room: [],
};
export type HeatPart = {
  is: Role;
  substance?: SubstanceName;
  /** counts before `substance` */
  matter?: Matter;
} & Partial<Record<Amount, number>>;
export const NAMES = Object.keys(SUBSTANCES) as SubstanceName[];

/** What somebody said that it is for heat. */
export const ownHeat = ({
  customData,
}: Pick<ExcalidrawElement, "customData">): HeatPart | null => {
  const given = customData?.heat;
  const is =
    !!given &&
    typeof given === "object" &&
    ROLES.find((role) => role === given.is);
  if (!is) {
    return null;
  }
  const part: HeatPart = { is };
  const substance = NAMES.find((name) => name === given.substance);
  if (is === "body" && substance) {
    part.substance = substance;
  }
  for (const key of AMOUNTS[is]) {
    const value = given[key];
    const [least, most] = LIMITS[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      part[key] = Math.min(most, Math.max(least, value));
    }
  }
  return part;
};

/** K of a room */
const ROOM = 293.15;

/** What it holds by its matter: as warm as a room, or solid if it is ice. */
const fromMatter = (element: ExcalidrawElement): HeatPart | null => {
  const matter = readMatter(element);
  if (!matter) {
    return null;
  }
  const { mass, depth = DEPTH, density } = ownRules(element);
  const weight = mass ?? areaOf(element) * depth * (density ?? matter.density);
  const [least, most] = LIMITS.weight;
  const { state, melts, boils, fusion, vapor } = matter;
  const warmth =
    state === "solid" && fusion
      ? Math.min(ROOM, Math.max(1, melts - 10))
      : state === "gas" && vapor
      ? Math.max(ROOM, boils + 10)
      : ROOM;
  return {
    ...{ is: "body", matter, warmth },
    weight: Math.min(most, Math.max(least, weight)),
    ...(state === "liquid" && { steams: 1 }),
  };
};

/** What it is for heat: as somebody said, or else by its matter. */
export const readHeat = (
  element: Pick<ExcalidrawElement, "customData">,
): HeatPart | null => {
  if (!element.customData) {
    return null;
  }
  const own = ownHeat(element);
  if (own && own.is !== "body") {
    return own;
  }
  const by = fromMatter(element as ExcalidrawElement);
  if (own && by && !element.customData.matter) {
    // older bodies said for themselves what they are of
    return own;
  }
  return own || by ? { ...by, ...own, is: "body" } : null;
};

/** All that is warm; where nobody spoke of heat, nothing is. */
export const inWarmth = <T extends ExcalidrawElement>(
  things: readonly T[],
): T[] => (things.some(ownHeat) ? things.filter(readHeat) : []);

export const amountOf = (part: HeatPart, key: Amount) =>
  part[key] ?? LIMITS[key][2];
