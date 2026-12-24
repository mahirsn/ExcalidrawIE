/** Where a panel stands so that what it sets up is still seen. */

export type Side = "bottom" | "right" | "left";

/** px: about what the panel takes, whatever is in it */
const WIDTH = 400;
const HEIGHT = 440;
const EDGE = 16;
/** above and below, what the editor has there */
const TOP = 72;
const BOTTOM = 80;

type Box = readonly [number, number, number, number];

const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
  Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/** The place that covers the least of `chosen`; the middle when it can. */
export const sideFor = (
  chosen: Box,
  { width, height }: { width: number; height: number },
  /** px at the left that the properties take */
  taken = 80,
): Side => {
  const places: [Side, Box][] = [
    [
      "bottom",
      [
        (width - WIDTH) / 2,
        height - BOTTOM - HEIGHT,
        (width + WIDTH) / 2,
        height - BOTTOM,
      ],
    ],
    ["right", [width - EDGE - WIDTH, TOP, width - EDGE, TOP + HEIGHT]],
    ["left", [taken + EDGE, TOP, taken + EDGE + WIDTH, TOP + HEIGHT]],
  ];
  let best = places[0];
  for (const place of places) {
    if (shared(place[1], chosen) < shared(best[1], chosen)) {
      best = place;
    }
  }
  return best[0];
};
