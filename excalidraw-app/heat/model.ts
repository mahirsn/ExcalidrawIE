/**
 * What a drawn thing is for heat. It is kept with the element as data. A
 * document may come from anywhere: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { SUBSTANCES } from "./heat";

import type { SubstanceName } from "./heat";

export const ROLES = ["body", "heater", "rod", "thermometer"] as const;
export type Role = typeof ROLES[number];

/** the least, the most, and what it is when nobody says it */
export const LIMITS = {
  /** of a body: kg */
  weight: [0.001, 1000, 0.1],
  /** of a body: K at the start */
  warmth: [1, 5000, 293.15],
  /** of a body: W/K that it gives to the air */
  loses: [0, 1000, 0],
  /** of a heater: W; below 0 it cools */
  watts: [-100000, 100000, 1000],
  /** of a rod: W/K between its ends */
  conducts: [0, 10000, 50],
} as const;
export type Amount = keyof typeof LIMITS;
export const AMOUNTS: Record<Role, readonly Amount[]> = {
  body: ["weight", "warmth", "loses"],
  heater: ["watts"],
  rod: ["conducts"],
  thermometer: [],
};
export type HeatPart = { is: Role; substance?: SubstanceName } & Partial<
  Record<Amount, number>
>;
export const NAMES = Object.keys(SUBSTANCES) as SubstanceName[];

export const readHeat = ({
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

export const amountOf = (part: HeatPart, key: Amount) =>
  part[key] ?? LIMITS[key][2];
