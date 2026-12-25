/** Says of drawn things what they are made of, as people do with a panel. */
import { newElementWith } from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { dissolves } from "./dissolve";
import { matterFrom, readMatter } from "./model";
import { isColorOfMatter, presetOf } from "./presets";

import type { Given, Matter } from "./model";

/** A shape, or a line that comes back to where it began. */
export const canBeMatter = (element: ExcalidrawElement) => {
  if (element.type === "line") {
    const { points } = element;
    const [x, y] = points[points.length - 1];
    return (
      points.length > 3 && Math.hypot(x - points[0][0], y - points[0][1]) < 1
    );
  }
  return ["rectangle", "ellipse", "diamond"].includes(element.type);
};

const without = (data: unknown, keys: readonly string[]) => {
  const rest = Object.fromEntries(
    Object.entries((data as Record<string, unknown>) ?? {}).filter(
      ([key]) => !keys.includes(key),
    ),
  );
  return Object.keys(rest).length ? rest : undefined;
};

// a lens or a prism that falls out of the light is of no use
const isLens = (matter: Matter | null) =>
  matter?.state === "solid" &&
  matter.clear >= 0.5 &&
  matter.index > 1.001 &&
  !dissolves(matter);

/**
 * What was said before of the same things for one kind of simulation would
 * hide what the matter says: it goes. `isNew`: another matter, not only
 * another value of the one it was.
 */
export const setMatter = <T extends ExcalidrawElement>(
  element: T,
  given: Given | null,
  isNew: boolean,
): T => {
  const customData: Record<string, any> = { ...element.customData };
  delete customData.matter;
  if (!given) {
    return newElementWith(element, { customData } as any);
  }
  const matter = matterFrom(given);
  const { physics, optics, heat } = customData;
  const said = [
    ...["density", "weight", "friction", "bounce"],
    ...(isNew ? ["mass"] : []),
    ...(physics?.behaves === "fluid" ||
    // it stood as a lens, and a liquid does neither of these
    (isNew &&
      ((physics?.behaves === "stays" && isLens(readMatter(element))) ||
        (matter.state !== "solid" &&
          ["stays", "moves"].includes(physics?.behaves))))
      ? ["behaves"]
      : []),
  ];
  const rules = without(physics, said);
  const isClear = isNew && isLens(matter);
  const next: Record<string, unknown> = {
    ...customData,
    matter: given,
    physics:
      isClear && !rules?.behaves ? { ...rules, behaves: "stays" } : rules,
    optics:
      optics?.is === "glass" || optics?.is === "wall" ? undefined : optics,
    heat: heat?.is === "body" ? { ...without(heat, ["substance"]) } : heat,
  };
  for (const key of ["physics", "optics", "heat"]) {
    if (next[key] === undefined) {
      delete next[key];
    }
  }
  const { backgroundColor } = element;
  const color = presetOf(given.of)?.color;
  // it is seen what it is, unless somebody gave it a color of their own
  const look =
    isNew &&
    color &&
    (backgroundColor === "transparent" || isColorOfMatter(backgroundColor))
      ? { backgroundColor: color, fillStyle: "solid" as const }
      : {};
  return newElementWith(element, { ...look, customData: next } as any);
};
