/** Says of an element how it behaves, as people do it with a panel. */
import { newElementWith } from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { DENSITY } from "./materials";
import { readRules } from "./rules";

import type { Rules } from "./rules";

/** T, that turns what a tap charges on a sheet of a few metres */
export const STRONG = 100_000;
const OIL = "#ffec99";
const WATER = "#a5d8ff";
const MERCURY = "#ced4da";
const FLUIDS: readonly string[] = [OIL, WATER, MERCURY];
const colorOf = (density: number) =>
  density < DENSITY.water ? OIL : density < 5000 ? WATER : MERCURY;

export const setRules = <T extends ExcalidrawElement>(
  element: T,
  given: Rules,
): T => {
  const rules = { ...readRules(element), ...given };
  if (
    given.behaves === "field" &&
    !rules.magnetic &&
    !rules.electricX &&
    !rules.electricY
  ) {
    // one that is nothing would seem to be broken
    rules.magnetic = STRONG;
  }
  const { backgroundColor } = element;
  // a liquid is seen to be one, unless somebody gave it a color of their own
  const isPlain =
    backgroundColor === "transparent" || FLUIDS.includes(backgroundColor);
  const look =
    rules.behaves === "fluid" && isPlain
      ? {
          backgroundColor: colorOf(rules.density ?? DENSITY.water),
          fillStyle: "solid" as const,
        }
      : {};
  return newElementWith(element, {
    ...look,
    customData: { ...element.customData, physics: rules },
  } as any);
};
