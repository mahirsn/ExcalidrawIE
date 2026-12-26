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
): Side => {
  const places: [Side, Box][] = [
    ["right", [width - EDGE - wide, TOP, width - EDGE, TOP + HEIGHT]],
    ["left", [taken + EDGE, TOP, taken + EDGE + wide, TOP + HEIGHT]],
    [
      "bottom",
      [
        (width - WIDTH) / 2,
        height - BOTTOM - HEIGHT,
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

/** The place that leaves these elements in sight, as they are on the screen. */
export const sideOf = (
  api: ExcalidrawImperativeAPI,
  ids: readonly string[],
  taken?: number,
  wide?: number,
  first?: Side,
): Side => {
  const chosen = api.getSceneElements().filter(({ id }) => ids.includes(id));
  if (!chosen.length) {
    return first ?? "right";
  }
  const { scrollX, scrollY, zoom, width, height } = api.getAppState();
  const [left, top, right, bottom] = getCommonBounds(chosen);
  return sideFor(
    [
      (left + scrollX) * zoom.value,
      (top + scrollY) * zoom.value,
      (right + scrollX) * zoom.value,
      (bottom + scrollY) * zoom.value,
    ],
    { width, height },
    taken,
    wide,
    first,
  );
};
