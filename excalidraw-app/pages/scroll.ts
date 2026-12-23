/** Where the thumb of the scroll bar is, and where dragging it leads. */
import type { PageLimits } from "./pointer";

type View = { scrollY: number; zoom: { value: number }; height: number };
type Limits = Pick<PageLimits, "bounds" | "offsets">;

/** in screen pixels */
const SMALLEST = 50;
/** the thumb is at least this share of its way */
const LEAST = 0.1;
/** what hardly scrolls needs no bar */
const WORTH = 1.05;

const rangeOf = (
  { zoom: { value: zoom }, height }: View,
  { bounds, offsets }: Limits,
) => {
  const seen = (height - offsets.top - offsets.bottom) / zoom;
  return {
    seen,
    first: offsets.top / zoom - bounds.y,
    way: bounds.height - seen,
  };
};

const sizeOf = (seen: number, whole: number, track: number) =>
  Math.min(
    track,
    Math.max(SMALLEST, track * Math.max(LEAST, Math.min(1, seen / whole))),
  );

export const scrollPlace = (view: View, limits: Limits, track: number) => {
  const { seen, first, way } = rangeOf(view, limits);
  const whole = limits.bounds.height;
  if (whole <= seen * WORTH || track <= 0) {
    return null;
  }
  const size = sizeOf(seen, whole, track);
  const share = Math.max(0, Math.min(1, (first - view.scrollY) / way));
  return { size, start: (track - size) * share };
};

/** The scroll position for a thumb that starts at `start`. */
export const scrollTo = (
  view: View,
  limits: Limits,
  track: number,
  start: number,
) => {
  const { seen, first, way } = rangeOf(view, limits);
  const room = track - sizeOf(seen, limits.bounds.height, track);
  if (way <= 0 || room <= 0) {
    return null;
  }
  return first - Math.max(0, Math.min(1, start / room)) * way;
};
