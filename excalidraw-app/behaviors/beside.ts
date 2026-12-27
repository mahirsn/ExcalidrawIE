/** Where a panel stands so that what it sets up is still seen. */
import { getCommonBounds } from "@excalidraw/excalidraw";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

export type Side = "bottom" | "right" | "left";

/** px: about what the panel takes, whatever is in it */
const WIDTH = 432;
const HEIGHT = 440;
const EDGE = 16;
/** above and below, what the editor has there */
const TOP = 72;
const BOTTOM = 80;

type Box = readonly [number, number, number, number];

const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
  Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/** what may be hidden of the thing before the panel goes elsewhere */
const HIDDEN = 1 / 3;

/** `first` while it hides little of `chosen`; else what hides the least. */
export const sideFor = (
  chosen: Box,
  { width, height }: { width: number; height: number },
  /** px at the left that the properties take */
  taken = 80,
  /** px */
  wide = WIDTH,
  /** where it stands when it is in nobody's way anywhere */
  first: Side = "right",
  tall = HEIGHT,
): Side => {
  const places: [Side, Box][] = [
    ["right", [width - EDGE - wide, TOP, width - EDGE, TOP + tall]],
    ["left", [taken + EDGE, TOP, taken + EDGE + wide, TOP + tall]],
    [
      "bottom",
      [
        (width - WIDTH) / 2,
        height - BOTTOM - tall,
        (width + WIDTH) / 2,
        height - BOTTOM,
      ],
    ],
  ];
  if (first === "left") {
    // as near to its button as it can: below before the other side
    places.push(places.shift()!);
  }
  let best = places[0];
  const area = Math.max(1, (chosen[2] - chosen[0]) * (chosen[3] - chosen[1]));
  if (shared(best[1], chosen) <= area * HIDDEN) {
    return first;
  }
  for (const place of places) {
    if (shared(place[1], chosen) < shared(best[1], chosen)) {
      best = place;
    }
  }
  return best[0];
};

/**
 * px from the left for a panel whose button is there: beside the button, or
 * beside the thing when that would be hidden. Null if there is no room.
 */
export const leftFor = (
  chosen: Box,
  { width }: { width: number },
  taken: number,
  wide: number,
  tall = HEIGHT,
): number | null => {
  const left = taken + EDGE;
  const area = Math.max(1, (chosen[2] - chosen[0]) * (chosen[3] - chosen[1]));
  const own: Box = [left, TOP, left + wide, TOP + tall];
  if (shared(own, chosen) <= area * HIDDEN) {
    return left;
  }
  const beside = Math.round(chosen[2] + EDGE);
  return beside + wide + EDGE <= width ? beside : null;
};

/** px: less than this is no panel any more */
const LEAST = 200;

/** Above or below the thing, as high as there is room; null if there is none. */
export const roomFor = (
  chosen: Box,
  { height }: { height: number },
): { top: number; tall: number } | null => {
  const above = chosen[1] - EDGE - TOP;
  const under = Math.max(TOP, chosen[3] + EDGE);
  const below = height - BOTTOM - under;
  return Math.max(above, below) < LEAST
    ? null
    : above >= below
    ? { top: TOP, tall: Math.round(above) }
    : { top: Math.round(under), tall: Math.round(below) };
};

export type Spot = { side: Side; left?: number; top?: number; tall?: number };
/** Of a panel so high as it is, whose button is at the left. */
export const spotFor = (
  chosen: Box,
  screen: { width: number; height: number },
  taken: number,
  wide: number,
  high: number,
): Spot => {
  const tall = Math.min(high, screen.height - TOP - BOTTOM);
  const left = leftFor(chosen, screen, taken, wide, tall);
  if (left !== null) {
    return { side: "left", left };
  }
  const side = sideFor(chosen, screen, taken, wide, "left", tall);
  const area = Math.max(1, (chosen[2] - chosen[0]) * (chosen[3] - chosen[1]));
  const { width } = screen;
  const right: Box = [width - EDGE - wide, TOP, width - EDGE, TOP + tall];
  if (side === "right" && shared(right, chosen) <= area * HIDDEN) {
    return { side };
  }
  const room = roomFor(chosen, screen);
  return room ? { side: "left", left: taken + EDGE, ...room } : { side };
};

const boxOnScreen = (
  api: ExcalidrawImperativeAPI,
  ids: readonly string[],
): Box | null => {
  const chosen = api.getSceneElements().filter(({ id }) => ids.includes(id));
  if (!chosen.length) {
    return null;
  }
  const { scrollX, scrollY, zoom } = api.getAppState();
  const [left, top, right, bottom] = getCommonBounds(chosen);
  return [
    (left + scrollX) * zoom.value,
    (top + scrollY) * zoom.value,
    (right + scrollX) * zoom.value,
    (bottom + scrollY) * zoom.value,
  ];
};

export const spotOf = (
  api: ExcalidrawImperativeAPI,
  ids: readonly string[],
  taken: number,
  wide: number,
  high: number,
): Spot => {
  const chosen = boxOnScreen(api, ids);
  return chosen
    ? spotFor(chosen, api.getAppState(), taken, wide, high)
    : { side: "left", left: taken + EDGE };
};

/** The place that leaves these elements in sight, as they are on the screen. */
export const sideOf = (
  api: ExcalidrawImperativeAPI,
  ids: readonly string[],
  taken?: number,
  wide?: number,
  first?: Side,
): Side => {
  const chosen = boxOnScreen(api, ids);
  return chosen
    ? sideFor(chosen, api.getAppState(), taken, wide, first)
    : first ?? "right";
};
