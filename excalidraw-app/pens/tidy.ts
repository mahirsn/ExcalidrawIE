/**
 * Straightens writing: finds its lines, turns each until it is level, and
 * lets lines that begin at nearly the same place begin at the same. Only
 * where the ink is changes, not its shape.
 */
import { pointFrom } from "@excalidraw/math";

import type { ExcalidrawFreeDrawElement } from "@excalidraw/element/types";
import type { LocalPoint, Radians } from "@excalidraw/math";

type Ink = Pick<
  ExcalidrawFreeDrawElement,
  "id" | "x" | "y" | "angle" | "points"
>;
type XY = readonly [x: number, y: number];

/** in heights of the writing: farther up or down it is another line */
const APART = 0.9;
/** a shorter line doesn't tell how it slopes */
const SHORTEST = 2.5;
/** steeper, it was meant so, or it is a drawing */
const STEEPEST = 0.6;
/** what is as good as level */
const LEVEL = 0.01;
/** lines that begin farther apart than this were indented */
const INDENT = 1.5;

const turn = ([x, y]: XY, [cx, cy]: XY, angle: number): XY => {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [
    cx + (x - cx) * cos - (y - cy) * sin,
    cy + (x - cx) * sin + (y - cy) * cos,
  ];
};

const boxOf = (points: readonly XY[]) => {
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    x1 = Math.min(x1, x);
    y1 = Math.min(y1, y);
    x2 = Math.max(x2, x);
    y2 = Math.max(y2, y);
  }
  return { x1, y1, x2, y2, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2 };
};

/** The line that is nearest to all points; null if they lie too close. */
const fit = (points: readonly XY[], shortest: number) => {
  const { x1, x2 } = boxOf(points);
  const x = points.reduce((sum, point) => sum + point[0], 0) / points.length;
  const y = points.reduce((sum, point) => sum + point[1], 0) / points.length;
  let [across, along] = [0, 0];
  for (const point of points) {
    across += (point[0] - x) * (point[1] - y);
    along += (point[0] - x) ** 2;
  }
  return {
    x,
    y,
    slope: x2 - x1 >= shortest && along > 0 ? across / along : null,
  };
};

/** Where the points are in the drawing. */
const pointsOf = ({ x, y, angle, points }: Ink) => {
  const all = points.map((point): XY => [x + point[0], y + point[1]]);
  if (!angle) {
    return all;
  }
  const { cx, cy } = boxOf(all);
  return all.map((point) => turn(point, [cx, cy], angle));
};

type Stroke = {
  ink: Ink;
  points: XY[];
  box: ReturnType<typeof boxOf>;
};

/** Strokes by the line they are in, lines from top to bottom. */
const linesOf = (strokes: readonly Stroke[], height: number) => {
  const lines: Stroke[][] = [];
  for (const stroke of [...strokes].sort((a, b) => a.box.cx - b.box.cx)) {
    let nearest: Stroke[] | null = null;
    let least = APART * height;
    for (const line of lines) {
      const centres = line.map(({ box }): XY => [box.cx, box.cy]);
      const { slope } = fit(centres, 3 * height);
      const last = fit(centres.slice(-3), Infinity);
      const expected =
        last.y +
        Math.max(-STEEPEST, Math.min(STEEPEST, slope ?? 0)) *
          (stroke.box.cx - last.x);
      const away = Math.abs(stroke.box.cy - expected);
      if (away < least) {
        [nearest, least] = [line, away];
      }
    }
    if (nearest) {
      nearest.push(stroke);
    } else {
      lines.push([stroke]);
    }
  }
  return lines;
};

/** What changes of the strokes that aren't straight already. */
export const tidy = (inks: readonly Ink[]) => {
  const strokes = inks
    .filter(({ points }) => points.length > 0)
    .map((ink) => {
      const points = pointsOf(ink);
      return { ink, points, box: boxOf(points) };
    });
  const changes = new Map<
    string,
    Partial<
      Pick<
        ExcalidrawFreeDrawElement,
        "x" | "y" | "angle" | "points" | "width" | "height"
      >
    >
  >();
  if (!strokes.length) {
    return changes;
  }
  const heights = strokes
    .map(({ box }) => box.y2 - box.y1)
    .sort((a, b) => a - b);
  // dots and dashes are less high than letters
  const height = Math.max(4, heights[Math.floor(heights.length * 0.7)]);

  const lines = linesOf(strokes, height).map((line) => {
    const { x, y, slope } = fit(
      line.flatMap(({ points }) => points),
      SHORTEST * height,
    );
    const angle =
      slope !== null && Math.abs(slope) > LEVEL && Math.abs(slope) <= STEEPEST
        ? -Math.atan(slope)
        : 0;
    const left = Math.min(
      ...line.flatMap(({ points }) =>
        points.map((point) => turn(point, [x, y], angle)[0]),
      ),
    );
    return { line, centre: [x, y] as XY, angle, left };
  });

  const first = Math.min(...lines.map(({ left }) => left));
  for (const { line, centre, angle, left } of lines) {
    const dx = left - first < INDENT * height ? first - left : 0;
    if (!angle && Math.abs(dx) < 0.5) {
      continue;
    }
    for (const { ink, box } of line) {
      if (ink.angle) {
        const to = turn([box.cx, box.cy], centre, angle);
        // it turns around the middle of its points
        const own = boxOf(ink.points as readonly XY[]);
        changes.set(ink.id, {
          x: to[0] + dx - own.cx,
          y: to[1] - own.cy,
          angle: ((ink.angle + angle + 2 * Math.PI) % (2 * Math.PI)) as Radians,
        });
        continue;
      }
      const to = turn([ink.x, ink.y], centre, angle);
      const points = ink.points.map((point) =>
        pointFrom<LocalPoint>(...turn(point as unknown as XY, [0, 0], angle)),
      );
      const next = boxOf(points as unknown as XY[]);
      changes.set(ink.id, {
        x: to[0] + dx,
        y: to[1],
        points,
        width: next.x2 - next.x1,
        height: next.y2 - next.y1,
      });
    }
  }
  return changes;
};
