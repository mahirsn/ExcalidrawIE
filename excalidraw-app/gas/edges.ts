/** What is drawn as the walls of a gas: its lines as they lie, open or not. */
import type { ExcalidrawElement } from "@excalidraw/element/types";

export type XY = readonly [x: number, y: number];
export type Edge = readonly [ax: number, ay: number, bx: number, by: number];

const ROUND = 64;

/** Where its line goes; the first point again at the end if it is closed. */
export const lineOf = (element: ExcalidrawElement): XY[] => {
  const { x, y, width, height, angle, type } = element;
  const box: XY[] = [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ];
  const points: XY[] =
    "points" in element
      ? element.points.map(([a, b]): XY => [x + a, y + b])
      : type === "ellipse"
      ? Array.from({ length: ROUND }, (_, i): XY => {
          const at = (2 * Math.PI * i) / ROUND;
          return [
            x + (width / 2) * (1 + Math.cos(at)),
            y + (height / 2) * (1 + Math.sin(at)),
          ];
        })
      : type === "diamond"
      ? box.map(([a, b], i): XY => {
          const [c, d] = box[(i + 1) % 4];
          return [(a + c) / 2, (b + d) / 2];
        })
      : box;
  if (!("points" in element)) {
    points.push(points[0]);
  }
  if (!angle) {
    return points;
  }
  const [xs, ys] = [0, 1].map((i) => points.map((point) => point[i]));
  const middle = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return points.map(([a, b]) => [
    middle[0] + (a - middle[0]) * cos - (b - middle[1]) * sin,
    middle[1] + (a - middle[0]) * sin + (b - middle[1]) * cos,
  ]);
};

export const edgesOf = (points: readonly XY[]): Edge[] =>
  points
    .slice(1)
    .map(([bx, by], i) => [points[i][0], points[i][1], bx, by] as const)
    .filter(([ax, ay, bx, by]) => ax !== bx || ay !== by);

/** Of what lies within a line, as if its two ends were joined. */
export const areaWithin = (points: readonly XY[]) =>
  Math.abs(
    points.reduce((sum, [x, y], i) => {
      const [a, b] = points[(i + 1) % points.length];
      return sum + x * b - y * a;
    }, 0),
  ) / 2;

export const isWithin = (x: number, y: number, points: readonly XY[]) => {
  let isIn = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    const [isBelow, wasBelow] = [ay > y, by > y];
    if (isBelow !== wasBelow && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      isIn = !isIn;
    }
  }
  return isIn;
};

/** Finds the edges that are near a place, without asking all of them. */
export const createEdges = (edges: readonly Edge[], reach: number) => {
  const size = Math.max(4 * reach, 16);
  const cells = new Map<string, number[]>();
  edges.forEach(([ax, ay, bx, by], i) => {
    const [left, right] = [Math.min(ax, bx) - reach, Math.max(ax, bx) + reach];
    const [top, bottom] = [Math.min(ay, by) - reach, Math.max(ay, by) + reach];
    for (let c = Math.floor(left / size); c <= Math.floor(right / size); c++) {
      for (
        let r = Math.floor(top / size);
        r <= Math.floor(bottom / size);
        r++
      ) {
        const key = `${c} ${r}`;
        cells.set(key, [...(cells.get(key) ?? []), i]);
      }
    }
  });
  const none: number[] = [];
  return (x: number, y: number) =>
    cells.get(`${Math.floor(x / size)} ${Math.floor(y / size)}`) ?? none;
};

/** Where on an edge a place is nearest. */
export const nearestOn = ([ax, ay, bx, by]: Edge, x: number, y: number): XY => {
  const [ux, uy] = [bx - ax, by - ay];
  const along = ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy);
  const at = Math.max(0, Math.min(1, along));
  return [ax + ux * at, ay + uy * at];
};

/** Whether the way from one place to another goes through it. */
export const isBetween = (
  [ax, ay, bx, by]: Edge,
  x: number,
  y: number,
  u: number,
  v: number,
) => {
  const side = (px: number, py: number) =>
    (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  const of = (px: number, py: number) =>
    (u - x) * (py - y) - (v - y) * (px - x);
  return side(x, y) * side(u, v) < 0 && of(ax, ay) * of(bx, by) <= 0;
};
