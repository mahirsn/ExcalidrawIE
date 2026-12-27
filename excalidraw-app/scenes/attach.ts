/**
 * What is drawn while a scene plays is drawn where things are by then; the
 * document says how it begins. A line to a body that has moved is written
 * there as it would hold it at the start.
 */
import { newElementWith } from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { isAt } from "../physics/scene";

import type { Matrix } from "../physics/engine";
import type { Scene, XY } from "../physics/scene";

type Places = ReadonlyMap<string, Matrix>;

export const placed = ([a, b, c, d, e, f]: Matrix, [x, y]: XY): XY => [
  a * x + c * y + e,
  b * x + d * y + f,
];
/** Where on the drawing something is that is at this place by now. */
export const drawnFrom = ([a, b, c, d, e, f]: Matrix, [x, y]: XY): XY => {
  const all = a * d - b * c || 1;
  const [px, py] = [x - e, y - f];
  return [(d * px - c * py) / all, (a * py - b * px) / all];
};
/** It isn't any more where it was drawn, by more than half a unit. */
export const isAway = (
  matrix: Matrix | undefined,
  { x, y, width, height }: ExcalidrawElement,
) =>
  !!matrix &&
  [
    [x, y],
    [x + width, y + height],
  ].some(([px, py]) => {
    const [nx, ny] = placed(matrix, [px, py]);
    return Math.hypot(nx - px, ny - py) > 0.5;
  });

/** Of the box around it, as it was drawn, and so much wider. */
export const cornersOf = (element: ExcalidrawElement, more: number): XY[] => {
  const { angle, width, height } = element;
  let [left, top] = [element.x, element.y];
  if ("points" in element) {
    // a line begins at its first point, not in the corner
    left += Math.min(...element.points.map(([x]) => x));
    top += Math.min(...element.points.map(([, y]) => y));
  }
  const [cx, cy] = [left + width / 2, top + height / 2];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]): XY => {
    const [x, y] = [a * (width / 2 + more), b * (height / 2 + more)];
    return [cx + x * cos - y * sin, cy + x * sin + y * cos];
  });
};

const between = ([px, py]: XY, [ax, ay]: XY, [bx, by]: XY) => {
  const [dx, dy] = [bx - ax, by - ay];
  const share = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1);
  const at = Math.min(1, Math.max(0, share));
  return Math.hypot(px - ax - at * dx, py - ay - at * dy);
};
/** Whether it goes round what is within it. */
const isRound = (points: readonly XY[]) => {
  const [[ax, ay], [bx, by]] = [points[0], points[points.length - 1]];
  return points.length > 3 && Math.hypot(ax - bx, ay - by) < 8;
};
const isWithin = ([x, y]: XY, points: readonly XY[]) => {
  let inside = false;
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    const [isBelow, isNextBelow] = [ay > y, by > y];
    if (
      isBelow !== isNextBelow &&
      x < ax + ((y - ay) * (bx - ax)) / (by - ay)
    ) {
      inside = !inside;
    }
  });
  return inside;
};

/** Whether it is there by now, in the shape that it was drawn in. */
export const isOver = (
  matrix: Matrix | undefined,
  element: ExcalidrawElement,
  at: XY,
  miss: number,
) => {
  const { width, height, angle } = element;
  const [px, py] = matrix ? drawnFrom(matrix, at) : at;
  const [[ax, ay], , [bx, by]] = cornersOf(element, 0);
  const [dx, dy] = [px - (ax + bx) / 2, py - (ay + by) / 2];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // from its middle, as if it weren't turned
  const spot: XY = [dx * cos + dy * sin, dy * cos - dx * sin];
  const [a, b] = [width / 2 + miss, height / 2 + miss];
  if (Math.abs(spot[0]) > a || Math.abs(spot[1]) > b) {
    return false;
  }
  if (element.type === "ellipse") {
    return (spot[0] / a) ** 2 + (spot[1] / b) ** 2 <= 1;
  }
  if (element.type === "diamond") {
    return Math.abs(spot[0]) / a + Math.abs(spot[1]) / b <= 1;
  }
  if ("points" in element && element.points.length > 1) {
    const [mx, my] = [(ax + bx) / 2 - element.x, (ay + by) / 2 - element.y];
    const points = element.points.map(([x, y]): XY => [x - mx, y - my]);
    const near = miss + element.strokeWidth;
    return (
      points.some(
        (point, i) => i > 0 && between(spot, points[i - 1], point) <= near,
      ) ||
      (isRound(points) && isWithin(spot, points))
    );
  }
  return true;
};

/** A rope as it hangs by now. */
export const drawnAlong = (
  element: ExcalidrawElement,
  path: readonly XY[],
  [dx, dy]: XY,
): ExcalidrawElement => {
  const [[x, y]] = path;
  const [xs, ys] = [0, 1].map((k) => path.map((point) => point[k]));
  return newElementWith(element, {
    ...{ x: x + dx, y: y + dy, angle: 0 },
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    points: path.map(([px, py]) => [px - x, py - y]),
    ...{ startBinding: null, endBinding: null },
  } as any);
};

/** The thing as it would be drawn where it is by now. */
export const drawnAt = (
  element: ExcalidrawElement,
  matrix: Matrix,
  offset: XY,
): ExcalidrawElement => {
  const [dx, dy] = offset;
  const [[ax, ay], , [bx, by]] = cornersOf(element, 0);
  const [cx, cy] = [(ax + bx) / 2, (ay + by) / 2];
  if (element.type === "line" || element.type === "arrow") {
    // a spring isn't only somewhere else, it is longer too
    const [cos, sin] = [Math.cos(element.angle), Math.sin(element.angle)];
    const path = element.points.map(([px, py]) => {
      const [x, y] = [element.x + px - cx, element.y + py - cy];
      return placed(matrix, [
        cx + x * cos - y * sin - dx,
        cy + x * sin + y * cos - dy,
      ]);
    });
    return drawnAlong(element, path, offset);
  }
  const [x, y] = placed(matrix, [cx - dx, cy - dy]);
  return newElementWith(element, {
    x: element.x + x + dx - cx,
    y: element.y + y + dy - cy,
    angle: element.angle + Math.atan2(matrix[1], matrix[0]),
  } as any);
};

/**
 * The line as the document is to have it, and where it was drawn. Null if it
 * doesn't end at anything that has moved.
 */
export const attached = (
  element: ExcalidrawElement,
  physics: Scene | null,
  places: Places,
  [dx, dy]: XY,
): { element: ExcalidrawElement; path: XY[] } | null => {
  if (!("points" in element) || element.points.length < 2 || element.angle) {
    return null;
  }
  const path = element.points.map(
    ([x, y]): XY => [element.x + x - dx, element.y + y - dy],
  );
  const last = path.length - 1;
  const ends = [path[0], path[last]].map((end) => {
    for (const body of [...(physics?.bodies ?? [])].reverse()) {
      const matrix = places.get(body.ids[0]);
      if (matrix) {
        const at = drawnFrom(matrix, end);
        if (
          Math.hypot(at[0] - end[0], at[1] - end[1]) > 0.5 &&
          isAt(at, body)
        ) {
          return { at, middle: body.middle as XY | null };
        }
      }
    }
    return { at: end, middle: null };
  });
  if (!ends.some(({ middle }) => middle)) {
    return null;
  }
  const [from, to] = ends.map(({ at, middle }, i): XY => {
    if (!middle) {
      return at;
    }
    // the body was turned otherwise at the start: it points at its middle
    const other = ends[1 - i].middle ?? ends[1 - i].at;
    const [x, y] = [other[0] - middle[0], other[1] - middle[1]];
    const far = Math.hypot(at[0] - middle[0], at[1] - middle[1]);
    const long = Math.hypot(x, y) || 1;
    return [middle[0] + (x / long) * far, middle[1] + (y / long) * far];
  });
  const points = path.map(([x, y], i): XY => {
    const share = i / last;
    const by = [0, 1].map(
      (k) =>
        (from[k] - path[0][k]) * (1 - share) + (to[k] - path[last][k]) * share,
    );
    return [x + by[0], y + by[1]];
  });
  const [xs, ys] = [0, 1].map((k) => points.map((point) => point[k]));
  return {
    path,
    element: newElementWith(element, {
      ...{ x: from[0] + dx, y: from[1] + dy },
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
      points: points.map(([x, y]) => [x - from[0], y - from[1]]),
      ...{ startBinding: null, endBinding: null },
    } as any),
  };
};
