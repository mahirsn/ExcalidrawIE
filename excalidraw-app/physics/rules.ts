/**
 * What somebody set about how a thing behaves, kept with it in the document.
 * A document may come from anywhere: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readGiven } from "../matter/model";
import { LIMITS as OF_MATTER, presetOf } from "../matter/presets";

import type { Preset } from "../matter/presets";

const BEHAVIOURS = [
  "moves",
  "stays",
  "rod",
  "spring",
  "rope",
  "fluid",
  "hinge",
  "field",
] as const;
/** how far what is drawn goes into the page, in metres, when nobody says it */
export const DEPTH = 0.1;
/** the least and the most of each */
export const LIMITS = {
  /**
   * How heavy it is for its size; 1 is as drawn. In numbers: kilograms for
   * each square metre of the drawing, where 100 units are a metre.
   */
  weight: [0.05, 50],
  /** in kilograms, whatever its size: counts instead of `weight` */
  mass: [0.001, 10_000],
  /**
   * What it is made of, in kg/m³: then its mass is that of area, `depth` and
   * density. `mass` counts before it, and it before `weight`. Also of a fluid.
   */
  density: [0.01, 25_000],
  /** in metres, straight into the page */
  depth: [0.001, 10],
  /** of a fluid: how it holds up what goes through, 1 for a plain body */
  resistance: [0, 5],
  /**
   * of a fluid: what waves take of the speed of a body that bobs, as a share
   * in a second when as much is under as it weighs. No law, but a number that
   * makes things come to rest as they do; 0 to leave it out
   */
  calming: [0, 20],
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
  /** of the air as it swirls, in newtons for each (m/s)²: ½·ρ·C·A */
  dragSquared: [0, 1000],
  /**
   * how it pulls all others from afar: they fall towards it with this over
   * the square of their distance; G·M in m³/s²
   */
  pulls: [0, 100_000],
  /** in µC: like ones push each other, others pull */
  charge: [-1000, 1000],
  /**
   * of a zone that is a field, for the charges in it: T out of the page, or
   * into it if negative, and V/m to the right and up. Charges the size of a
   * drawing need far more than a real magnet has
   */
  magnetic: [-1_000_000, 1_000_000],
  electricX: [-10_000_000, 10_000_000],
  electricY: [-10_000_000, 10_000_000],
  /** of a zone, in the page: T to the right and up, as that of the Earth */
  magneticX: [-1000, 1000],
  magneticY: [-1000, 1000],
  /** A·m²: a magnet, whose north is its right end, or its upper one */
  magnet: [-1_000_000, 1_000_000],
  /** A out of the page, or into it: a wire that is seen from its end */
  current: [-1_000_000, 1_000_000],
  /** at the start: to the right and up in m/s, and turning in rad/s */
  speedX: [-100, 100],
  speedY: [-100, 100],
  spin: [-100, 100],
  /** what pushes all the time: to the right and up in N, turning in N·m */
  forceX: [-10_000, 10_000],
  forceY: [-10_000, 10_000],
  torque: [-10_000, 10_000],
  /** of a hinge that is dry, in N·m: what it takes to turn it at all */
  hingeFriction: [0, 10_000],
  /** of a hinge in oil, in N·m for each rad/s */
  hingeDamping: [0, 1000],
  /**
   * A hinge with a motor turns this fast, in rad/s clockwise, as long as it
   * has the torque for it, in N·m. Then its friction isn't asked for.
   */
  motorSpeed: [-100, 100],
  motorTorque: [0, 10_000],
  /** of a gear; two that touch turn each other */
  teeth: [3, 500],
} as const;

const MOST_FIXED = 8;

export type Rules = {
  behaves?: typeof BEHAVIOURS[number];
  /** false goes through everything */
  collides?: boolean;
  /** of a fluid: it runs where it can, instead of staying as it is drawn */
  flows?: boolean;
  /** of a fluid: 0 or 1, and only those that are alike in this mix */
  polar?: number;
  /**
   * Where a line is fixed to the page, as shares of its length: 0 is where it
   * was begun, 1 its end. Empty: nowhere.
   */
  fixed?: number[];
} & { -readonly [Rule in keyof typeof LIMITS]?: number };

/** Those that are kept with it, without what its matter says. */
export const ownRules = ({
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
  if (typeof given.flows === "boolean") {
    rules.flows = given.flows;
  }
  if (Array.isArray(given.fixed)) {
    rules.fixed = given.fixed
      .slice(0, MOST_FIXED)
      .filter((share: unknown) => Number.isFinite(share))
      .map((share: number) => Math.min(1, Math.max(0, share)))
      .sort((a: number, b: number) => a - b);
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

/** What follows from what it is made of; what was said of itself counts first. */
const fromMatter = (element: Pick<ExcalidrawElement, "customData">): Rules => {
  const given = readGiven(element);
  if (!given) {
    return {};
  }
  const preset: Partial<Preset> = presetOf(given.of) ?? {};
  const rules: Rules = {};
  if ((given.state ?? preset.state ?? "solid") !== "solid") {
    rules.behaves = "fluid";
  }
  const polar = given.polar ?? preset.polar;
  if (polar !== undefined) {
    rules.polar = polar;
  }
  // for heat it weighs as much
  rules.density = given.density ?? preset.density ?? OF_MATTER.density[2];
  for (const key of ["friction", "bounce"] as const) {
    const value = given[key] ?? preset[key];
    if (value !== undefined) {
      rules[key] = value;
    }
  }
  return rules;
};

export const readRules = (
  element: Pick<ExcalidrawElement, "customData">,
): Rules => {
  const { customData } = element;
  return customData
    ? { ...(customData.matter && fromMatter(element)), ...ownRules(element) }
    : {};
};
