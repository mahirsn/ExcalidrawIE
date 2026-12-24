/** Says of an element how it behaves, as people do it with a panel. */
import { newElementWith } from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { DENSITY } from "./materials";
import { readRules } from "./rules";

import type { Rules } from "./rules";

/** T, that turns what a tap charges on a sheet of a few metres */
export const STRONG = 10_000;
const OIL = "#ffec99";
const WATER = "#a5d8ff";
const MERCURY = "#ced4da";
const FLUIDS: readonly string[] = [OIL, WATER, MERCURY];
const colorOf = (density: number) =>
  density < DENSITY.water ? OIL : density < 5000 ? WATER : MERCURY;

/**
 * Those that a rule is for: a group is one thing, so all of it moves or stays.
 */
export const alsoOf = (
  elements: readonly ExcalidrawElement[],
  ids: readonly string[],
  { behaves }: Rules,
): readonly string[] => {
  if (behaves !== "moves" && behaves !== "stays") {
    return ids;
  }
  const isShape = ({ type }: ExcalidrawElement) =>
    type === "rectangle" || type === "ellipse" || type === "diamond";
  const groups = new Set(
    elements.flatMap((one) =>
      ids.includes(one.id) && isShape(one) ? one.groupIds.slice(-1) : [],
    ),
  );
  return elements.flatMap((one) =>
    ids.includes(one.id) ||
    (isShape(one) && one.groupIds.slice(-1).some((id) => groups.has(id)))
      ? [one.id]
      : [],
  );
};

export const setRules = <T extends ExcalidrawElement>(
  element: T,
  given: Rules,
): T => {
  const rules = { ...readRules(element), ...given };
  const was = readRules(element).behaves;
  if (
    (given.behaves === "rod" || given.behaves === "rope") &&
    (was === undefined || was === "stays")
  ) {
    // it holds on to what it touches; where else it is fixed, people say
    rules.fixed ??= [];
  }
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
