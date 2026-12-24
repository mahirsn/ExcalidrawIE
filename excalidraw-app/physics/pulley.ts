/**
 * A rope over a wheel, as it is drawn: a line from one thing to another that
 * comes by a circle on its way. Where it leaves the wheel is reckoned, so
 * that a line by hand hangs as straight as one that was drawn with care.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import type { XY } from "./scene";

/** a line may pass this far from the wheel it lies on */
const NEAR = 14;

const between = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export type Wheel = { middle: XY; radius: number };

/** Whether the line comes by its edge between its two ends. */
export const passes = (path: readonly XY[], { middle, radius }: Wheel) =>
  path
    .slice(1, -1)
    .some((point) => Math.abs(between(point, middle) - radius) <= NEAR);

/** The way of the rope on the wheel, from where it comes to where it goes. */
export const around = (
  path: readonly XY[],
  { middle, radius }: Wheel,
): XY[] | null => {
  const on = path
    .slice(1, -1)
    .filter((point) => Math.abs(between(point, middle) - radius) <= NEAR);
  if (!on.length) {
    return null;
  }
  const angleOf = ([x, y]: XY) => Math.atan2(y - middle[1], x - middle[0]);
  /** where a straight line from there touches it, on the side it was drawn */
  const touching = (from: XY, near: XY): number | null => {
    const far = between(from, middle);
    if (far <= radius) {
      return null;
    }
    const [base, off] = [angleOf(from), Math.acos(radius / far)];
    const away = (angle: number) =>
      between(
        [
          middle[0] + radius * Math.cos(angle),
          middle[1] + radius * Math.sin(angle),
        ],
        near,
      );
    return away(base - off) < away(base + off) ? base - off : base + off;
  };
  const middleOne = on[Math.floor((on.length - 1) / 2)];
  const from = touching(path[0], on[0]);
  const to = touching(path[path.length - 1], on[on.length - 1]);
  if (from === null || to === null) {
    return null;
  }
  const turn = (angle: number) =>
    ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  // the way round that comes by where it was drawn
  const whole = turn(to - from);
  const sweep =
    turn(angleOf(middleOne) - from) <= whole ? whole : whole - 2 * Math.PI;
  const count = Math.max(1, Math.ceil(Math.abs(sweep) / 0.2));
  return Array.from({ length: count + 1 }, (_, i): XY => {
    const angle = from + (sweep * i) / count;
    return [
      middle[0] + radius * Math.cos(angle),
      middle[1] + radius * Math.sin(angle),
    ];
  });
};

/** about as much wider the editor draws what is written by hand */
const BY_HAND = 2.5;

/** It bends anew each moment: a picture of it wouldn't do. */
export const paintRope = (
  painter: CanvasRenderingContext2D,
  points: readonly XY[],
  { type, strokeColor, strokeWidth, opacity }: ExcalidrawElement,
  inTheme: (color: string) => string,
  /** where it is fixed to the page */
  nails: readonly XY[] = [],
) => {
  const before = painter.globalAlpha;
  painter.globalAlpha = (before * opacity) / 100;
  painter.strokeStyle = inTheme(strokeColor);
  painter.lineWidth = strokeWidth * (type === "freedraw" ? BY_HAND : 1);
  painter.lineJoin = "round";
  painter.beginPath();
  points.forEach(([x, y]) => painter.lineTo(x, y));
  painter.stroke();
  painter.fillStyle = painter.strokeStyle;
  for (const [x, y] of nails) {
    painter.beginPath();
    painter.arc(x, y, 3 + 1.5 * strokeWidth, 0, 2 * Math.PI);
    painter.fill();
  }
  painter.globalAlpha = before;
};
