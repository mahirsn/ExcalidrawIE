/**
 * The line that a shape is drawn with, as points along it: the third number
 * says how far along, whole for a corner or a point that somebody drew.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import type { Ink } from "../shapes/strokeParts";

type XY = readonly [x: number, y: number];
export type Outline = {
  points: Ink[];
  isClosed: boolean;
  /** drawn as a curve through its whole points */
  isCurved: boolean;
};

/** an ellipse has so many points of its own, each so finely parted */
const ROUND = 36;
const FINE = 4;
const CORNER = 6;
/** units between the ends of a line that is taken for a closed one */
const CLOSED = 8;

const numbered = (points: readonly XY[]) =>
  points.map(([x, y], i): Ink => [x, y, i]);

/** Straight lines, whose corners are rounded within `radius` of them. */
const rounded = (corners: readonly XY[], radius: number): XY[] =>
  corners.flatMap((corner, i): XY[] => {
    const toward = (k: number): XY => {
      const [x, y] = corners[(i + k + corners.length) % corners.length];
      const [dx, dy] = [x - corner[0], y - corner[1]];
      const long = Math.hypot(dx, dy) || 1;
      const share = Math.min(0.5, radius / long);
      return [corner[0] + dx * share, corner[1] + dy * share];
    };
    if (!radius) {
      return [corner];
    }
    const [from, to] = [toward(-1), toward(1)];
    return Array.from({ length: CORNER + 1 }, (_, k): XY => {
      const t = k / CORNER;
      const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
      return [0, 1].map(
        (axis) => a * from[axis] + b * corner[axis] + c * to[axis],
      ) as unknown as XY;
    });
  });

/** The curve that is drawn through points: Catmull and Rom's. */
const curveThrough = (points: readonly XY[]): Ink[] => {
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
  const parts = points.slice(1).flatMap((_, i) => {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return Array.from({ length: 2 * FINE }, (_, k): Ink => {
      const t = k / (2 * FINE);
      const [x, y] = [0, 1].map(
        (axis) =>
          0.5 *
          (2 * b[axis] +
            (c[axis] - a[axis]) * t +
            (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t +
            (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t ** 3),
      );
      return [x, y, i + t];
    });
  });
  const [x, y] = at(points.length - 1);
  return [...parts, [x, y, points.length - 1]];
};

export const outlineOf = (
  element: ExcalidrawElement,
  /** how far from a corner its edges begin to be round */
  radius = 0,
  /** what it is turned about; its own middle if nobody says */
  about?: XY,
): Outline | null => {
  const { x, y, width, height, angle, type } = element;
  const middle = about ?? [x + width / 2, y + height / 2];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const turned = (points: readonly Ink[]) =>
    angle
      ? points.map(([px, py, along]): Ink => {
          const [dx, dy] = [px - middle[0], py - middle[1]];
          return [
            middle[0] + dx * cos - dy * sin,
            middle[1] + dx * sin + dy * cos,
            along,
          ];
        })
      : [...points];
  const closed = (points: readonly XY[]): Outline => ({
    points: turned(numbered([...points, points[0]])),
    ...{ isClosed: true, isCurved: false },
  });
  if (type === "rectangle") {
    return closed(
      rounded(
        [
          [x, y],
          [x + width, y],
          [x + width, y + height],
          [x, y + height],
        ],
        radius,
      ),
    );
  }
  if (type === "diamond") {
    const [cx, cy] = [x + width / 2, y + height / 2];
    return closed(
      rounded(
        [
          [cx, y],
          [x + width, cy],
          [cx, y + height],
          [x, cy],
        ],
        radius,
      ),
    );
  }
  if (type === "ellipse") {
    const count = ROUND * FINE;
    return {
      points: turned(
        Array.from({ length: count + 1 }, (_, i): Ink => {
          const at = (2 * Math.PI * (i % count)) / count;
          return [
            x + (width / 2) * (1 + Math.cos(at)),
            y + (height / 2) * (1 + Math.sin(at)),
            i / FINE,
          ];
        }),
      ),
      ...{ isClosed: true, isCurved: true },
    };
  }
  if ((type === "line" || type === "arrow") && element.points.length > 1) {
    const own = element.points.map(([px, py]): XY => [x + px, y + py]);
    const isCurved =
      !!element.roundness &&
      own.length > 2 &&
      !("elbowed" in element && element.elbowed);
    const [a, b] = [own[0], own[own.length - 1]];
    return {
      points: turned(isCurved ? curveThrough(own) : numbered(own)),
      isClosed:
        type === "line" &&
        own.length > 3 &&
        Math.hypot(a[0] - b[0], a[1] - b[1]) <= CLOSED,
      isCurved,
    };
  }
  return null;
};
