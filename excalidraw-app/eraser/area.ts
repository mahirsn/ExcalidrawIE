/**
 * What is left of a filled shape after a round eraser went over it: areas
 * without what the eraser covered. The eraser's track is convex, so each
 * piece is found by going along the shape outside of it, and back along the
 * track inside of the shape (Weiler and Atherton).
 */
import type { Spot } from "./split";

type Crossing = {
  at: Spot;
  /** where it is on the edge of each: whole numbers are corners */
  onShape: number;
  onTrack: number;
  /** the shape goes into the track there */
  enters: boolean;
};

/** units: a slit this wide joins a hole with the edge */
const SLIT = 0.02;
const HALF = 12;

const cross = (a: Spot, b: Spot) => a[0] * b[1] - a[1] * b[0];
const minus = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1]];

/** Twice as much, below 0 for the other way round. */
const signed = (points: readonly Spot[]) =>
  points.reduce(
    (sum, point, i) => sum + cross(point, points[(i + 1) % points.length]),
    0,
  );
export const areaIn = (points: readonly Spot[]) => Math.abs(signed(points)) / 2;

export const isInside = ([x, y]: Spot, points: readonly Spot[]) => {
  let inside = false;
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    const [isBelow, wasBelow] = [ay > y, by > y];
    if (isBelow !== wasBelow && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) {
      inside = !inside;
    }
  });
  return inside;
};

/** All that a round eraser covers from one spot to another. */
const trackOf = (from: Spot, to: Spot, radius: number, turn: number) => {
  const [dx, dy] = minus(to, from);
  const way = Math.atan2(dy, dx) + turn;
  const round = ([x, y]: Spot, start: number) =>
    Array.from({ length: HALF + 1 }, (_, i): Spot => {
      const at = start + (Math.PI * i) / HALF;
      return [x + radius * Math.cos(at), y + radius * Math.sin(at)];
    });
  // the end of one is the beginning of the other when it didn't move
  return Math.hypot(dx, dy) < 1e-6
    ? [
        ...round(from, way - Math.PI / 2).slice(0, -1),
        ...round(from, way + Math.PI / 2).slice(0, -1),
      ]
    : [...round(to, way - Math.PI / 2), ...round(from, way + Math.PI / 2)];
};

/** null: some corner lies on an edge, which can't be told apart. */
const crossingsOf = (
  shape: readonly Spot[],
  track: readonly Spot[],
): Crossing[] | null => {
  const found: Crossing[] = [];
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i];
    const along = minus(shape[(i + 1) % shape.length], a);
    for (let k = 0; k < track.length; k++) {
      const c = track[k];
      const other = minus(track[(k + 1) % track.length], c);
      const all = cross(along, other);
      const off = minus(c, a);
      if (Math.abs(all) < 1e-12) {
        continue;
      }
      const [t, u] = [cross(off, other) / all, cross(off, along) / all];
      if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) {
        continue;
      }
      if (t < 1e-9 || t > 1 - 1e-9 || u < 1e-9 || u > 1 - 1e-9) {
        return null;
      }
      found.push({
        at: [a[0] + along[0] * t, a[1] + along[1] * t],
        ...{ onShape: i + t, onTrack: k + u },
        // both go round the same way: what crosses to the left goes in
        enters: all < 0,
      });
    }
  }
  return found;
};

/** A shape with a hole as one line: in by a slit, around, and out again. */
const withHole = (shape: readonly Spot[], hole: readonly Spot[]): Spot[] => {
  let best = { far: Infinity, i: 0, k: 0, at: shape[0] };
  shape.forEach((point, i) => {
    const way = minus(shape[(i + 1) % shape.length], point);
    const long = way[0] ** 2 + way[1] ** 2;
    hole.forEach((other, k) => {
      const [x, y] = minus(other, point);
      const along = Math.min(1, Math.max(0, (x * way[0] + y * way[1]) / long));
      const at: Spot = [point[0] + way[0] * along, point[1] + way[1] * along];
      const far = Math.hypot(...minus(at, other));
      if (far < best.far) {
        best = { far, i, k, at };
      }
    });
  });
  const { far, i, k, at } = best;
  const [x, y] = minus(hole[k], at);
  const aside: Spot = [(y / far) * SLIT, (-x / far) * SLIT];
  const beside = (point: Spot): Spot => [
    point[0] + aside[0],
    point[1] + aside[1],
  ];
  // the hole goes the other way round
  const around = [...hole.slice(k), ...hole.slice(0, k)].reverse();
  return [
    ...shape.slice(0, i + 1),
    at,
    hole[k],
    ...around.slice(0, -1),
    beside(hole[k]),
    beside(at),
    ...shape.slice(i + 1),
  ];
};

/**
 * The areas that are left, or null when the eraser missed it. Those smaller
 * than `crumb` go too.
 */
export const eraseFromArea = (
  given: readonly Spot[],
  from: Spot,
  to: Spot,
  radius: number,
  crumb = 0,
): Spot[][] | null => {
  const points = given.filter(
    (point, i) =>
      Math.hypot(...minus(point, given[(i + 1) % given.length])) > 1e-6,
  );
  if (points.length < 3) {
    return null;
  }
  const shape = signed(points) < 0 ? [...points].reverse() : points;
  let crossings: Crossing[] | null = null;
  let track: Spot[] = [];
  for (let i = 0; !crossings && i < 8; i++) {
    // a little otherwise, until no corner lies on an edge
    const by = 1e-4 * i;
    track = trackOf(
      [from[0] + by, from[1] + 0.7 * by],
      [to[0] + 0.9 * by, to[1] - 0.4 * by],
      ...([radius * (1 + by), 1e-3 * i] as const),
    );
    crossings = crossingsOf(shape, track);
  }
  if (!crossings) {
    return null;
  }
  if (!crossings.length) {
    return isInside(shape[0], track)
      ? []
      : isInside(track[0], shape)
      ? [withHole(shape, track)]
      : null;
  }
  const byShape = [...crossings].sort((a, b) => a.onShape - b.onShape);
  const byTrack = [...crossings].sort((a, b) => a.onTrack - b.onTrack);
  /** the corners from one place on a line to another, going `way` */
  const between = (
    line: readonly Spot[],
    start: number,
    end: number,
    way: 1 | -1,
  ) => {
    const found: Spot[] = [];
    const count = line.length;
    let i = way > 0 ? Math.floor(start) + 1 : Math.floor(start);
    const isAhead = way > 0 ? end > start : end < start;
    let left = isAhead
      ? Math.abs(Math.floor(end) - Math.floor(start))
      : count - Math.abs(Math.floor(end) - Math.floor(start));
    for (; left > 0; left--, i += way) {
      found.push(line[((i % count) + count) % count]);
    }
    return found;
  };
  const pieces: Spot[][] = [];
  const done = new Set<Crossing>();
  for (const start of crossings) {
    if (start.enters || done.has(start)) {
      continue;
    }
    const piece: Spot[] = [];
    let leaves = start;
    let steps = 0;
    do {
      done.add(leaves);
      const next: Crossing =
        byShape[(byShape.indexOf(leaves) + 1) % byShape.length];
      piece.push(
        leaves.at,
        ...between(shape, leaves.onShape, next.onShape, 1),
        next.at,
      );
      const back: Crossing =
        byTrack[(byTrack.indexOf(next) - 1 + byTrack.length) % byTrack.length];
      piece.push(...between(track, next.onTrack, back.onTrack, -1));
      if (!next.enters || back.enters) {
        // the shape crosses itself: better all of it than something else
        return null;
      }
      leaves = back;
    } while (leaves !== start && ++steps < crossings.length);
    if (leaves !== start) {
      return null;
    }
    pieces.push(piece);
  }
  return pieces.filter((piece) => areaIn(piece) > crumb);
};
