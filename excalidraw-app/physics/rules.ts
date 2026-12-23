/**
 * What somebody set about how a thing behaves, kept with it in the document.
 * A document may come from anywhere: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

const BEHAVIOURS = ["moves", "stays", "rod", "spring", "rope"] as const;
/** the least and the most of each */
export const LIMITS = {
  /**
   * How heavy it is for its size; 1 is as drawn. In numbers: kilograms for
   * each square metre of the drawing, where 100 units are a metre.
   */
  weight: [0.05, 50],
  /** in kilograms, whatever its size: counts instead of `weight` */
  mass: [0.001, 10_000],
  /** 0 stays where it falls, 1 comes back as high */
  bounce: [0, 1],
  friction: [0, 2],
  /** while it doesn't slip yet; as `friction` if it isn't given */
  staticFriction: [0, 3],
  /** what pulls it down, in m/s²: the same for all of a scene, as set here */
  gravity: [0, 50],
  /** of a spring, in newtons for each metre */
  stiffness: [1, 2000],
  /** of a spring, in newtons for each m/s */
  damping: [0, 1000],
  /** of the air, in newtons for each m/s */
  drag: [0, 1000],
  /** at the start: to the right and up in m/s, and turning in rad/s */
  speedX: [-100, 100],
  speedY: [-100, 100],
  spin: [-100, 100],
  /** what pushes all the time: to the right and up in N, turning in N·m */
  forceX: [-10_000, 10_000],
  forceY: [-10_000, 10_000],
  torque: [-10_000, 10_000],
} as const;

export type Rules = {
  behaves?: typeof BEHAVIOURS[number];
  /** false goes through everything */
  collides?: boolean;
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
  if (typeof given.collides === "boolean") {
    rules.collides = given.collides;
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
