/**
 * What a drawn thing is for light. It is kept with the element as data. A
 * document may come from anywhere: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

export const ROLES = [
  "source",
  "mirror",
  "glass",
  "lens",
  "wall",
  "screen",
] as const;
export type Role = typeof ROLES[number];

/** the least, the most, and what it is when nobody says it */
export const LIMITS = {
  /** of a source: how many rays, and by how many degrees they part; below 0
   * they come together */
  rays: [1, 200, 1],
  spread: [-170, 360, 0],
  /** degrees that they are turned from where its line points, up from it */
  aim: [-180, 180, 0],
  /** units across which rays start side by side */
  beam: [0, 5000, 0],
  /** nm; 0 is white */
  wavelength: [0, 780, 0],
  intensity: [0, 1, 1],
  /** of glass: the refractive index for yellow light, and the Abbe number,
   * which is the smaller the more colors part; 0 is no such thing */
  index: [1, 4, 1.5],
  abbe: [0, 100, 0],
  /** share that is lost in each 100 units */
  absorbs: [0, 1, 0],
  /** of an ideal thin lens, in units: below 0 it spreads light */
  focal: [-10_000, 10_000, 150],
  /** of a mirror: the share that comes back */
  reflects: [0, 1, 1],
} as const;
export type Amount = keyof typeof LIMITS;
export const AMOUNTS: Record<Role, readonly Amount[]> = {
  source: ["rays", "spread", "aim", "beam", "wavelength", "intensity"],
  mirror: ["reflects"],
  glass: ["index", "abbe", "absorbs"],
  lens: ["focal"],
  wall: [],
  screen: [],
};

export type Optics = { is: Role } & Partial<Record<Amount, number>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const readOptics = ({
  customData,
}: Pick<ExcalidrawElement, "customData">): Optics | null => {
  const given: unknown = customData?.optics;
  const is = isRecord(given) && ROLES.find((role) => role === given.is);
  if (!isRecord(given) || !is) {
    return null;
  }
  const optics: Optics = { is };
  for (const key of AMOUNTS[is]) {
    const value = given[key];
    const [least, most] = LIMITS[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      optics[key] = Math.min(most, Math.max(least, value));
    }
  }
  return optics;
};
export const amountOf = (optics: Optics, key: Amount) =>
  optics[key] ?? LIMITS[key][2];
