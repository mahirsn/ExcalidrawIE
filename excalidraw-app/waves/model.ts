/**
 * What a drawn thing is for waves. It is kept with the element as data. A
 * document may come from anywhere: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

export const ROLES = ["tank", "source", "barrier", "medium", "probe"] as const;
export type Role = typeof ROLES[number];

/** the least, the most, and what it is when nobody says it */
export const LIMITS = {
  /** of a tank and of a medium in it: m/s */
  speed: [0.05, 5, 1],
  /** of a tank: the share of its height that a wave loses in each second */
  damping: [0, 5, 0],
  /** of a source: Hz */
  frequency: [0, 10, 2],
  /** how high its waves are: of a line beside it, of a point a wavelength
   * away from it */
  amplitude: [0, 10, 1],
  /** degrees that it is behind others */
  phase: [-360, 360, 0],
} as const;
export type Amount = keyof typeof LIMITS;
export const AMOUNTS: Record<Role, readonly Amount[]> = {
  tank: ["speed", "damping"],
  source: ["frequency", "amplitude", "phase"],
  barrier: [],
  medium: ["speed"],
  probe: [],
};
export type Wave = { is: Role } & Partial<Record<Amount, number>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const readWave = ({
  customData,
}: Pick<ExcalidrawElement, "customData">): Wave | null => {
  const given: unknown = customData?.wave;
  const is = isRecord(given) && ROLES.find((role) => role === given.is);
  if (!isRecord(given) || !is) {
    return null;
  }
  const wave: Wave = { is };
  for (const key of AMOUNTS[is]) {
    const value = given[key];
    const [least, most] = LIMITS[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      wave[key] = Math.min(most, Math.max(least, value));
    }
  }
  return wave;
};
export const amountOf = (wave: Wave, key: Amount) =>
  wave[key] ?? LIMITS[key][2];
