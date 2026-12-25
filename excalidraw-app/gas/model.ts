/**
 * What a drawn thing is for a gas. It is kept with the element as data. A
 * document may come from anywhere: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

export const ROLES = ["box", "gas", "wall", "meter", "chamber"] as const;
export type Role = typeof ROLES[number];

/** the least, the most, and what it is when nobody says it */
export const LIMITS = {
  /** of a box: how much of its width is left, pushed in from the right */
  room: [0.2, 1, 1],
  /** of a box: K that its sides are kept at; 0: they give back what comes */
  sides: [0, 3000, 0],
  /** of a gas */
  count: [1, 300, 80],
  /** K */
  temperature: [1, 3000, 300],
  /** u */
  mass: [1, 200, 28],
  /** units */
  radius: [1, 20, 4],
  /** of a wall: 1 lets all through */
  open: [0, 1, 0],
} as const;
export type Amount = keyof typeof LIMITS;
export const AMOUNTS: Record<Role, readonly Amount[]> = {
  box: ["room", "sides"],
  gas: ["count", "temperature", "mass", "radius"],
  wall: ["open"],
  meter: [],
  // a line that holds its gas, whatever its shape
  chamber: ["count", "temperature", "mass", "radius"],
};
/** Gases that are named, with u and the color they get if none was given. */
export const SPECIES = [
  { name: "H₂", mass: 2, color: "#e03131" },
  { name: "He", mass: 4, color: "#f08c00" },
  { name: "N₂", mass: 28, color: "#2f9e44" },
  { name: "O₂", mass: 32, color: "#1971c2" },
  { name: "CO₂", mass: 44, color: "#6741d9" },
] as const;
export type GasPart = { is: Role } & Partial<Record<Amount, number>>;

export const readGas = ({
  customData,
}: Pick<ExcalidrawElement, "customData">): GasPart | null => {
  const given = customData?.gas;
  const is =
    !!given &&
    typeof given === "object" &&
    ROLES.find((role) => role === given.is);
  if (!is) {
    return null;
  }
  const part: GasPart = { is };
  for (const key of AMOUNTS[is]) {
    const value = given[key] === true ? 1 : given[key];
    const [least, most] = LIMITS[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      const within = Math.min(most, Math.max(least, value));
      part[key] = key === "count" ? Math.round(within) : within;
    }
  }
  return part;
};

export const amountOf = (part: GasPart, key: Amount) =>
  part[key] ?? LIMITS[key][2];
