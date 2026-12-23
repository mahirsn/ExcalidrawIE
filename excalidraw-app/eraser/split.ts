/**
 * The geometry of the area eraser: what is left of a stroke after a round
 * eraser went over it from one spot to another.
 */
export type Spot = readonly [x: number, y: number];
/** a point of a stroke with the pen's pressure there */
export type Ink = readonly [x: number, y: number, pressure: number];

type Interval = readonly [from: number, to: number];

const EPSILON = 1e-6;

/** Where `from + step * t` is within [min, max]. */
const within = (
  from: number,
  step: number,
  min: number,
  max: number,
): Interval | null => {
  if (Math.abs(step) < 1e-12) {
    return from >= min && from <= max ? [0, 1] : null;
  }
  const [a, b] = [(min - from) / step, (max - from) / step];
  const [start, end] = [
    Math.max(0, Math.min(a, b)),
    Math.min(1, Math.max(a, b)),
  ];
  return start < end ? [start, end] : null;
};

const inCircle = (
  [ax, ay]: Spot,
  [bx, by]: Spot,
  [cx, cy]: Spot,
  radius: number,
): Interval | null => {
  const [dx, dy, fx, fy] = [bx - ax, by - ay, ax - cx, ay - cy];
  const a = dx * dx + dy * dy;
  const c = fx * fx + fy * fy - radius * radius;
  if (a < 1e-12) {
    return c <= 0 ? [0, 1] : null;
  }
  const b = fx * dx + fy * dy;
  const root = b * b - a * c;
  if (root <= 0) {
    return null;
  }
  const start = Math.max(0, (-b - Math.sqrt(root)) / a);
  const end = Math.min(1, (-b + Math.sqrt(root)) / a);
  return start < end ? [start, end] : null;
};

/** The part of a segment under an eraser that went from one spot to another. */
const erasedPart = (
  a: Spot,
  b: Spot,
  from: Spot,
  to: Spot,
  radius: number,
): Interval | null => {
  const parts = [inCircle(a, b, from, radius), inCircle(a, b, to, radius)];
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (length > EPSILON) {
    const [ux, uy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const [ax, ay] = [a[0] - from[0], a[1] - from[1]];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const along = within(ax * ux + ay * uy, dx * ux + dy * uy, 0, length);
    const across = within(
      ay * ux - ax * uy,
      dy * ux - dx * uy,
      -radius,
      radius,
    );
    if (along && across) {
      const start = Math.max(along[0], across[0]);
      const end = Math.min(along[1], across[1]);
      parts.push(start < end ? [start, end] : null);
    }
  }
  // the eraser's track is convex, so what it covers of a segment is one piece
  const covered = parts.filter((part): part is Interval => !!part);
  return covered.length
    ? [
        Math.min(...covered.map(([start]) => start)),
        Math.max(...covered.map(([, end]) => end)),
      ]
    : null;
};

const between = (a: Ink, b: Ink, t: number): Ink => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const lengthOf = (points: readonly Ink[]) =>
  points.reduce(
    (sum, [x, y], i) =>
      i ? sum + Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) : 0,
    0,
  );

/**
 * What is left of a stroke, piece by piece, or null when the eraser missed it.
 * Pieces shorter than `crumb` go too.
 */
export const eraseFromStroke = (
  points: readonly Ink[],
  from: Spot,
  to: Spot,
  radius: number,
  crumb = 0,
): Ink[][] | null => {
  const pointOf = ([x, y]: Ink): Spot => [x, y];
  if (points.length === 1) {
    const spot = pointOf(points[0]);
    return erasedPart(spot, spot, from, to, radius) ? [] : null;
  }
  const pieces: Ink[][] = [];
  let piece: Ink[] | null = null;
  let touched = false;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const erased = erasedPart(pointOf(a), pointOf(b), from, to, radius);
    if (!erased) {
      piece ??= [a];
      piece.push(b);
      continue;
    }
    touched = true;
    const [start, end] = erased;
    if (start > EPSILON) {
      piece ??= [a];
      piece.push(between(a, b, start));
    }
    if (piece) {
      pieces.push(piece);
      piece = null;
    }
    if (end < 1 - EPSILON) {
      piece = [between(a, b, end), b];
    }
  }
  if (piece) {
    pieces.push(piece);
  }
  return touched
    ? pieces.filter((piece) => piece.length > 1 && lengthOf(piece) > crumb)
    : null;
};
