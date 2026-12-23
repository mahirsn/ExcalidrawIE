/** Strokes taken apart into points of the canvas, and put together again. */
import { pointFrom, pointRotateRads } from "@excalidraw/math";

import type {
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
} from "@excalidraw/element/types";
import type { GlobalPoint, LocalPoint } from "@excalidraw/math";

/** a point of a stroke with the pen's pressure there */
export type Ink = readonly [x: number, y: number, pressure: number];

/** The points of a stroke where they are on the canvas. */
export const inkOf = (stroke: ExcalidrawFreeDrawElement): Ink[] => {
  const { x, y, angle, points, pressures } = stroke;
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const [left, top] = [xs, ys].map((all) =>
    all.reduce((a, b) => Math.min(a, b), Infinity),
  );
  const center = pointFrom<GlobalPoint>(
    x + left + stroke.width / 2,
    y + top + stroke.height / 2,
  );
  return points.map((point, i) => {
    let at = pointFrom<GlobalPoint>(x + point[0], y + point[1]);
    if (angle) {
      at = pointRotateRads(at, center, angle);
    }
    return [at[0], at[1], pressures[i] ?? 0.5];
  });
};

export const shapeOf = (ink: readonly Ink[], pressed: boolean) => {
  const [[x, y]] = ink;
  let [x1, y1, x2, y2] = [x, y, x, y];
  for (const [px, py] of ink) {
    [x1, y1] = [Math.min(x1, px), Math.min(y1, py)];
    [x2, y2] = [Math.max(x2, px), Math.max(y2, py)];
  }
  return {
    x,
    y,
    width: x2 - x1,
    height: y2 - y1,
    angle: 0 as ExcalidrawElement["angle"],
    points: ink.map(([px, py]) => pointFrom<LocalPoint>(px - x, py - y)),
    pressures: pressed ? ink.map(([, , pressure]) => pressure) : [],
  };
};
