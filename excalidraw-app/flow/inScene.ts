/**
 * Liquids that flow among the things of a scene: what is drawn around them
 * holds them, moving things too. What floats is told what liquid is beside
 * it, so that it is held up by what really stands there.
 */

import { createLiquid, isInside, STILL } from "./liquid";
import { surfacesOf } from "./surface";
import { createTouch } from "./touch";

import type { Point } from "../physics/fluid";

import type { Pose, Wall, XY } from "./liquid";

/** What stands beside a body, from `top` to `bottom`, in kg/m³ and m/s. */
export type Band = {
  top: number;
  bottom: number;
  density: number;
  speed: XY;
};
export type Flowing = {
  id: string;
  outline: readonly Point[];
  density: number;
  polar: number;
};
export type Around = {
  /** lines and shapes that stay; m */
  grounds: readonly { points: readonly Point[]; closed: boolean }[];
  /** the parts of each body, around its middle */
  bodies: readonly {
    outlines: readonly (readonly Point[])[];
    pose: () => Pose;
  }[];
  depth: number;
};

const MOST = 1600;
/** m beyond all that is drawn, where what falls is given up */
const BEYOND = 1;
/** squares along the longer side, to see which side of a wall is meant */
const SQUARES = 64;
/** parts of a liquid that a wall cuts off are only a slip of the hand */
const SLIP = 0.1;
/** s in which what stands beside a body is evened out */
const EVEN = 0.08;

const meets = (a: XY, b: XY, c: Point, d: Point) => {
  const side = (p: Point, q: Point, r: Point) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return (
    side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0
  );
};

/** What of an outline that was drawn over its walls lies on their far side. */
const slipsOf = (
  outline: readonly Point[],
  grounds: Around["grounds"],
): ((at: XY) => boolean) => {
  const [xs, ys] = [0, 1].map((i) => outline.map((point) => point[i]));
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const size =
    Math.max(Math.max(...xs) - left, Math.max(...ys) - top) / SQUARES;
  const columns = Math.max(1, Math.ceil((Math.max(...xs) - left) / size));
  const rows = Math.max(1, Math.ceil((Math.max(...ys) - top) / size));
  const middle = (at: number): XY => [
    left + ((at % columns) + 0.5) * size,
    top + (Math.floor(at / columns) + 0.5) * size,
  ];
  const edges = grounds.flatMap(({ points, closed }) =>
    points.flatMap((a, i) =>
      closed || i < points.length - 1
        ? [[a, points[(i + 1) % points.length]] as const]
        : [],
    ),
  );
  const part = new Int32Array(columns * rows).fill(-1);
  const counts: number[] = [];
  for (let first = 0; first < part.length; first++) {
    if (part[first] >= 0 || !isInside(middle(first), outline)) {
      continue;
    }
    const own = counts.length;
    const open = [first];
    part[first] = own;
    let count = 0;
    while (open.length) {
      const at = open.pop()!;
      count++;
      const column = at % columns;
      for (const next of [
        column ? at - 1 : -1,
        column < columns - 1 ? at + 1 : -1,
        at - columns,
        at + columns,
      ]) {
        if (
          next >= 0 &&
          next < part.length &&
          part[next] < 0 &&
          isInside(middle(next), outline) &&
          !edges.some(([a, b]) => meets(middle(at), middle(next), a, b))
        ) {
          part[next] = own;
          open.push(next);
        }
      }
    }
    counts.push(count);
  }
  const all = counts.reduce((sum, one) => sum + one, 0);
  if (counts.every((count) => count >= all * SLIP)) {
    return () => false;
  }
  return ([x, y]) => {
    const column = Math.floor((x - left) / size);
    const row = Math.floor((y - top) / size);
    const own =
      column >= 0 && column < columns && row >= 0 && row < rows
        ? part[row * columns + column]
        : -1;
    return own < 0 || counts[own] < all * SLIP;
  };
};

export const createFlow = (
  liquids: readonly Flowing[],
  { grounds, bodies, depth }: Around,
) => {
  const walls: Wall[] = [
    ...grounds.map(({ points, closed }) => ({
      ...{ points, closed, pose: () => STILL },
    })),
    ...bodies.flatMap(({ outlines, pose }) =>
      outlines.map((points) => ({ points, closed: true, pose })),
    ),
  ];
  const all = [
    ...liquids.flatMap(({ outline }) => outline),
    ...grounds.flatMap(({ points }) => points),
    ...bodies.flatMap(({ outlines, pose }) => {
      const { x, y } = pose();
      return outlines.flat().map(([a, b]): Point => [x + a, y + b]);
    }),
  ];
  const [xs, ys] = [0, 1].map((i) => all.map((point) => point[i]));
  const ends = [
    ...[Math.min(...xs) - BEYOND, Math.min(...ys) - BEYOND],
    ...[Math.max(...xs) + BEYOND, Math.max(...ys) + BEYOND],
  ];
  const slips = liquids.map(({ outline }) => slipsOf(outline, grounds));
  const liquid = createLiquid(
    liquids.map((one, k) => ({ ...one, isOut: slips[k] })),
    walls,
    { most: MOST, depth },
  );
  const { size, many, x, y, vx, vy, gone, density } = liquid;
  const reach = bodies.map(({ outlines }) =>
    Math.max(...outlines.flat().map(([a, b]) => Math.hypot(a, b))),
  );
  /** of each body: kg/m³ of each row beside it, and how fast it goes there */
  let beside: { top: number; rows: Float64Array }[] = [];
  const wide = 3 * liquid.cell;
  const whole = liquid.taken / size / size;

  const look = (i: number, seconds: number) => {
    const { outlines, pose } = bodies[i];
    if (!outlines.length) {
      beside[i] = { top: 0, rows: new Float64Array(0) };
      return;
    }
    const at = pose();
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [a, b] of outlines.flat()) {
      const px = at.x + at.cos * a - at.sin * b;
      const py = at.y + at.sin * a + at.cos * b;
      left = Math.min(left, px);
      right = Math.max(right, px);
      top = Math.min(top, py);
      bottom = Math.max(bottom, py);
    }
    const from = Math.floor(top / size) - 1;
    const count = Math.ceil(bottom / size) + 1 - from;
    // for the left and the right: how much, how heavy, and how fast
    const sums = [0, 1].map(() => new Float64Array(count * 4));
    for (let g = 0; g < many; g++) {
      if (gone[g] || y[g] < from * size) {
        continue;
      }
      const side =
        x[g] >= left - wide && x[g] < left
          ? 0
          : x[g] > right && x[g] <= right + wide
          ? 1
          : -1;
      if (side < 0) {
        continue;
      }
      // the four of a cell lie anywhere in it: each is spread as high as that
      const row = y[g] / size - 0.5 - from;
      const first = Math.floor(row);
      for (let k = -1; k < 3; k++) {
        const one = first + k;
        if (one >= 0 && one < count) {
          const share = (1 - Math.abs(one - row) / 2) / 2;
          const sum = sums[side];
          sum[one * 4] += share;
          sum[one * 4 + 1] += share * density[g];
          sum[one * 4 + 2] += share * vx[g];
          sum[one * 4 + 3] += share * vy[g];
        }
      }
    }
    const rows = new Float64Array(count * 3);
    const fulls = sums.map((sum) => {
      let full = 0;
      for (let row = 0; row < count; row++) {
        full = Math.max(full, sum[row * 4]);
      }
      return full;
    });
    // beside a wall there is less room; a jet is no liquid to float in
    const least = (1.5 * liquid.cell * whole) / size;
    const sides = [0, 1].filter((side) => fulls[side] > 0);
    for (const side of sides) {
      const sum = sums[side];
      const full = Math.max(least, fulls[side] * 0.9);
      for (let row = 0; row < count; row++) {
        const amount = sum[row * 4];
        if (amount) {
          const isDeep = row > 1 && sum[(row - 2) * 4] > full * 0.5;
          const share =
            (isDeep ? 1 : Math.min(1, amount / full)) / (sides.length * amount);
          rows[row * 3] += sum[row * 4 + 1] * share;
          rows[row * 3 + 1] += (sum[row * 4 + 2] / amount) * (1 / sides.length);
          rows[row * 3 + 2] += (sum[row * 4 + 3] / amount) * (1 / sides.length);
        }
      }
    }
    const last = beside[i];
    if (last) {
      const late = Math.min(1, seconds / EVEN);
      for (let row = 0; row < count; row++) {
        const was = row + from - last.top;
        for (let k = 0; k < 3; k++) {
          const before =
            was >= 0 && was * 3 < last.rows.length
              ? last.rows[was * 3 + k]
              : rows[row * 3 + k];
          rows[row * 3 + k] = before + (rows[row * 3 + k] - before) * late;
        }
      }
    }
    beside[i] = { top: from, rows };
  };

  const start = () => {
    beside = [];
    bodies.forEach((_, i) => look(i, 1));
  };
  start();

  const ids = liquids.map(({ id }) => id);
  return {
    ids,
    size,
    touch: createTouch(ids, liquid),
    tick: (seconds: number, gravity: XY) => {
      liquid.tick(seconds, gravity, ends);
      bodies.forEach((_, i) => look(i, seconds));
    },
    /** What stands beside a body, one row upon the other. */
    besides: (i: number): Band[] => {
      const { top, rows } = beside[i];
      const bands: Band[] = [];
      for (let row = 0; row * 3 < rows.length; row++) {
        if (rows[row * 3] > 1e-3) {
          bands.push({
            ...{ top: (top + row) * size, bottom: (top + row + 1) * size },
            density: rows[row * 3],
            speed: [rows[row * 3 + 1], rows[row * 3 + 2]],
          });
        }
      }
      return bands;
    },
    reachOf: (i: number) => reach[i],
    masses: liquid.masses,
    /** Outlines in m: of all there is, and in it of each but the first. */
    surfaces: () => surfacesOf(liquid),
    /** Nothing of it has become infinite or no number. */
    sound: () => {
      for (let i = 0; i < many; i++) {
        if (!Number.isFinite(x[i] + y[i] + vx[i] + vy[i])) {
          return false;
        }
      }
      return true;
    },
    reset: () => {
      liquid.reset();
      start();
    },
    hold: () => ({ ids, liquid: liquid.hold() }),
    takeOver: (
      held: { ids: string[]; liquid: ReturnType<typeof liquid.hold> },
      isSame: (id: string) => boolean,
    ) => {
      liquid.takeOver(
        held.liquid,
        ids.map((id) => (isSame(id) ? held.ids.indexOf(id) : -1)),
      );
      start();
    },
  };
};
export type FlowPlay = ReturnType<typeof createFlow>;
