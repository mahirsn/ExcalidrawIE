/**
 * What a drawn thing is for light. It is kept with the element as data. A
 * document may come from anywhere: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readMatter } from "../matter/model";

export const ROLES = [
  "source",
  "mirror",
  "glass",
  "lens",
  "wall",
  "screen",
  "object",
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
  /** of a source: 0 is off */
  on: [0, 1, 1],
  /** 1: the angles and indices are seen where its middle ray meets things */
  tells: [0, 1, 0],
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
  /** share of what doesn't come back that goes on behind it; the rest is lost */
  passes: [0, 1, 0],
  /** 0: both sides are coated; 1 or -1: only that side, the other is dark */
  side: [-1, 1, 0],
  /** of an object: which rays are seen, see RAYS in objects.ts; 1: those of
   * its foot too; and whether a book's marks are drawn */
  shows: [0, 3, 1],
  foot: [0, 1, 0],
  axis: [0, 1, 1],
  foci: [0, 1, 1],
  names: [0, 1, 1],
  extends: [0, 1, 1],
  image: [0, 1, 1],
} as const;
export type Amount = keyof typeof LIMITS;
export const AMOUNTS: Record<Role, readonly Amount[]> = {
  source: [
    ...(["rays", "spread", "aim", "beam"] as const),
    ...(["wavelength", "intensity", "on", "tells"] as const),
  ],
  mirror: ["reflects", "passes", "side"],
  glass: ["index", "abbe", "absorbs"],
  lens: ["focal"],
  wall: [],
  screen: [],
  object: [
    ...(["shows", "rays", "foot", "wavelength"] as const),
    ...(["axis", "foci", "names", "extends", "image"] as const),
  ],
};
/** light comes from these */
export const shines = (optics: { is: Role } | null | undefined) =>
  optics?.is === "source" || optics?.is === "object";

export type Optics = { is: Role } & Partial<Record<Amount, number>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What somebody said that it is for light. */
export const ownOptics = ({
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
/** air is the emptiness between things, and what bends as little is, too */
const AS_AIR = 1.001;

/** By what it is made of: light goes through and is bent, or ends there. */
const fromMatter = (
  element: Pick<ExcalidrawElement, "customData">,
): Optics | null => {
  const matter = readMatter(element);
  if (!matter) {
    return null;
  }
  const { clear, index, abbe, absorbs } = matter;
  return clear < 0.5
    ? { is: "wall" }
    : index < AS_AIR && !absorbs
    ? null
    : { is: "glass", index, abbe, absorbs };
};

/** What it is for light: as somebody said, or else by its matter. */
export const readOptics = (
  element: Pick<ExcalidrawElement, "customData">,
): Optics | null =>
  element.customData ? ownOptics(element) ?? fromMatter(element) : null;

/** All that light meets; without any light, only what was made for it. */
export const inLight = <T extends Pick<ExcalidrawElement, "customData">>(
  things: readonly T[],
): T[] => {
  const isLit = things.some((thing) => shines(ownOptics(thing)));
  return things.filter(isLit ? readOptics : ownOptics);
};

export const amountOf = (optics: Optics, key: Amount) =>
  optics[key] ?? LIMITS[key][2];
