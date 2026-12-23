/**
 * What somebody set about how a thing behaves, kept with it in the document.
 * A document may come from anywhere: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

const BEHAVIOURS = ["moves", "stays", "rod", "spring"] as const;
/** the least and the most of each */
const LIMITS = {
  /** how heavy it is for its size; 1 is as drawn */
  weight: [0.05, 50],
  /** 0 stays where it falls, 1 comes back as high */
  bounce: [0, 1],
  friction: [0, 2],
  /** what pulls it down, in m/s²: the same for all of a scene, as set here */
  gravity: [0, 50],
  /** of a spring, in newtons for each metre */
  stiffness: [1, 2000],
} as const;

export type Rules = {
  behaves?: typeof BEHAVIOURS[number];
} & { -readonly [Rule in keyof typeof LIMITS]?: number };

export const readRules = ({
  customData,
}: Pick<ExcalidrawElement, "customData">): Rules => {
  const given = customData?.physics;
  const rules: Rules = {};
  if (!given || typeof given !== "object") {
    return rules;
  }
  if (BEHAVIOURS.includes(given.behaves)) {
    rules.behaves = given.behaves;
  }
  for (const rule of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const value = given[rule];
    if (typeof value === "number" && Number.isFinite(value)) {
      const [least, most] = LIMITS[rule];
      rules[rule] = Math.min(most, Math.max(least, value));
    }
  }
  return rules;
};
