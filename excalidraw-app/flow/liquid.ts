/**
 * Liquids that flow. Grains carry what there is of them, so that nothing is
 * ever lost or made; how they push each other is reckoned on a grid, for what
 * can't be pressed together and is as dense as it is at each place (affine
 * particle in cell, Jiang and others 2015; Bridson, Fluid Simulation for
 * Computer Graphics). So they fall, spill, spread, find their level and lie
 * on each other by themselves; those that mix become one where stirred.
 *
 * SI units, y down. A drawing is flat: it is as deep everywhere.
 * Not reckoned: surface tension, how thick a liquid is, the air, and what it
 * weighs on the vessel that carries it. Nothing finer than a cell is seen.
 */
export type XY = readonly [x: number, y: number];
/** Turned and moved: x' = cos·x − sin·y + at. */
export type Pose = { x: number; y: number; cos: number; sin: number };
/** What stops them: edges that move together. */
export type Wall = {
  points: readonly XY[];
  closed: boolean;
  pose: () => Pose;
  /** m that it is thick around its edges */
  thick?: number;
};
export type Liquid = {
  id: string;
  outline: readonly XY[];
  density: number;
  /** 0 or 1: those that are alike in this mix */
  polar: number;
  /** what of its outline isn't meant */
  isOut?: (at: XY) => boolean;
};

export const STILL: Pose = { x: 0, y: 0, cos: 1, sin: 0 };
export const isInside = ([x, y]: XY, points: readonly XY[]) => {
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

/** grains along the side of a cell */
const FINE = 2;
/** a grain that is all in a crowd comes to rest after so many s, drifting
 * past what is as dense as its surroundings */
const DRIFTS = 0.05;
/** of what flows past each other, how much is mixed for each size of a cell */
const STIRRED = 0.2;
/** of what is too crowded, how much is made good in a step */
const EVENS = 0.1;
const TURNS = 80;
const EXACT = 1e-5;
const MOST_CELLS = 40_000;

type Held = {
  kinds: number;
  /** m³ of a grain of each */
  volumes: readonly number[];
  of: readonly number[];
  x: Float64Array;
  y: Float64Array;
  vx: Float64Array;
  vy: Float64Array;
  gone: ArrayLike<number>;
  shares: Float64Array;
};

export const createLiquid = (
  liquids: readonly Liquid[],
  walls: readonly Wall[],
  { most = 2400, depth = 0.1 } = {},
) => {
  const spans = liquids.map(({ outline }) => {
    const [xs, ys] = [0, 1].map((i) => outline.map((point) => point[i]));
    return [
      ...[Math.min(...xs), Math.min(...ys)],
      ...[Math.max(...xs), Math.max(...ys)],
    ];
  });
  const solids = walls.map((wall) => {
    const { x, y, cos, sin } = wall.pose();
    return {
      closed: wall.closed,
      points: wall.points.map(
        ([a, b]): XY => [x + cos * a - sin * b, y + sin * a + cos * b],
      ),
    };
  });
  /** Whose place it is: that of the uppermost, if no solid is there. */
  const ownerAt = (at: XY) => {
    if (solids.some(({ closed, points }) => closed && isInside(at, points))) {
      return -1;
    }
    for (let k = liquids.length - 1; k >= 0; k--) {
      const [left, top, right, bottom] = spans[k];
      if (
        at[0] >= left &&
        at[0] <= right &&
        at[1] >= top &&
        at[1] <= bottom &&
        isInside(at, liquids[k].outline) &&
        !liquids[k].isOut?.(at)
      ) {
        return k;
      }
    }
    return -1;
  };
  /** m² of each that is drawn, without what others take */
  const areas = liquids.map((_, k) => {
    const [left, top, right, bottom] = spans[k];
    const many = 120;
    const [wide, high] = [(right - left) / many, (bottom - top) / many];
    let count = 0;
    for (let i = 0; i < many * many; i++) {
      const x = left + ((i % many) + 0.5) * wide;
      const y = top + (Math.floor(i / many) + 0.5) * high;
      count += ownerAt([x, y]) === k ? 1 : 0;
    }
    return count * wide * high;
  });
  const total = areas.reduce((sum, one) => sum + one, 0);
  /** m of a grain, and of a cell */
  const size = Math.max(0.01, Math.sqrt(total / most));
  const cell = size * FINE;
  const radius = size / 2;
  const starts: { x: number; y: number; of: number }[] = [];
  liquids.forEach((_, k) => {
    const [left, top, right, bottom] = spans[k];
    const columns = Math.max(1, Math.round((right - left) / size));
    const rows = Math.max(1, Math.round((bottom - top) / size));
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const x = left + ((column + 0.5) * (right - left)) / columns;
        const y = bottom - ((row + 0.5) * (bottom - top)) / rows;
        if (ownerAt([x, y]) === k) {
          // not all in one row: a heavy liquid on a light one has to tip
          const off = ((starts.length * 0.618) % 1) - 0.5;
          starts.push({ x: x + off * size * 0.1, y, of: k });
        }
      }
    }
  });
  const many = starts.length;
  const kinds = liquids.length;
  /** m² that each takes: rows and columns are never just as many as wished */
  const takes = many ? total / many : 0;
  /** m³ of each grain of a liquid: together they are what was drawn */
  const volumes = liquids.map((_, k) => {
    const count = starts.filter(({ of }) => of === k).length;
    return count ? (areas[k] * depth) / count : 0;
  });

  const make = () => new Float64Array(many);
  const [x, y, px, py, vx, vy] = [
    make(),
    make(),
    make(),
    make(),
    make(),
    make(),
  ];
  /** how the speed changes around it: of u by x and y, of v by x and y */
  const [uxs, uys, vxs, vys] = [make(), make(), make(), make()];
  const density = make();
  /** of each grain, how much of it is of which liquid */
  const shares = new Float64Array(many * kinds);
  const gone = new Uint8Array(many);
  const polar = make();
  const weigh = (i: number) => {
    let mass = 0;
    let volume = 0;
    let kind = 0;
    for (let k = 0; k < kinds; k++) {
      const one = shares[i * kinds + k];
      mass += one * liquids[k].density;
      kind += one * liquids[k].polar;
      volume += one;
    }
    density[i] = mass / volume;
    polar[i] = kind / volume;
  };
  const segments = walls.map(({ points, closed }) =>
    points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length];
      return !closed && i === points.length - 1
        ? []
        : [[a[0], a[1], b[0], b[1]] as const];
    }),
  );
  const bounds = walls.map(({ points }) =>
    Math.max(...points.map(([a, b]) => Math.hypot(a, b))),
  );
  let before = walls.map(({ pose }) => pose());
  let after = before;

  /** Whether a way goes through a wall, as that sees it. */
  const crosses = (w: number, ax: number, ay: number, bx: number, by: number) =>
    segments[w].some(([cx, cy, ex, ey]) => {
      const side = (px: number, py: number) =>
        (ex - cx) * (py - cy) - (ey - cy) * (px - cx);
      const of = (px: number, py: number) =>
        (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      return side(ax, ay) * side(bx, by) < 0 && of(cx, cy) * of(ex, ey) <= 0;
    });
  /** Nobody gets through a wall, whichever of both moves. */
  const collide = () => {
    walls.forEach(({ thick = 0 }, w) => {
      const was = before[w];
      const is = after[w];
      const keep = radius * 0.98 + thick;
      const far = bounds[w] + keep;
      for (let i = 0; i < many; i++) {
        if (gone[i]) {
          continue;
        }
        const ox = px[i] - is.x;
        const oy = py[i] - is.y;
        if (ox * ox + oy * oy > (far + size) ** 2) {
          const qx = x[i] - was.x;
          const qy = y[i] - was.y;
          if (qx * qx + qy * qy > (far + size) ** 2) {
            continue;
          }
        }
        // as the wall sees it: where it was, and where it is
        let a = is.cos * ox + is.sin * oy;
        let b = -is.sin * ox + is.cos * oy;
        const rx = x[i] - was.x;
        const ry = y[i] - was.y;
        const fromA = was.cos * rx + was.sin * ry;
        const fromB = -was.sin * rx + was.cos * ry;
        let isMoved = false;
        for (let turn = 0; turn < 2; turn++) {
          let isHit = false;
          for (const [ax, ay, bx, by] of segments[w]) {
            const ux = bx - ax;
            const uy = by - ay;
            const long = Math.hypot(ux, uy);
            if (long < 1e-9) {
              continue;
            }
            const nx = -uy / long;
            const ny = ux / long;
            const now = (a - ax) * nx + (b - ay) * ny;
            const then = (fromA - ax) * nx + (fromB - ay) * ny;
            const along = ((a - ax) * ux + (b - ay) * uy) / long;
            if (now * then < 0) {
              const part = then / (then - now);
              const ca = fromA + (a - fromA) * part;
              const cb = fromB + (b - fromB) * part;
              const at = ((ca - ax) * ux + (cb - ay) * uy) / long;
              if (at >= 0 && at <= long) {
                const out = Math.sign(then) * keep - now;
                a += nx * out;
                b += ny * out;
                isHit = true;
                continue;
              }
            }
            if (along >= 0 && along <= long) {
              if (Math.abs(now) < keep) {
                const out = (then < 0 ? -keep : keep) - now;
                a += nx * out;
                b += ny * out;
                isHit = true;
              }
            } else {
              const [ex, ey] = along < 0 ? [ax, ay] : [bx, by];
              const away = Math.hypot(a - ex, b - ey);
              if (away < keep && away > 1e-9) {
                a = ex + ((a - ex) * keep) / away;
                b = ey + ((b - ey) * keep) / away;
                isHit = true;
              }
            }
          }
          if (!isHit) {
            break;
          }
          isMoved = true;
        }
        if (isMoved) {
          if (crosses(w, fromA, fromB, a, b)) {
            // out of one it would go through the next: it stays with the wall
            a = fromA;
            b = fromB;
          }
          px[i] = is.x + is.cos * a - is.sin * b;
          py[i] = is.y + is.sin * a + is.cos * b;
        }
      }
    });
  };

  // ---- the grid: where it is, it stays from step to step ----

  let columns = 0;
  let rows = 0;
  let left = 0;
  let top = 0;
  const grid = {
    // at the left and the upper edge of each cell
    u: new Float64Array(0),
    v: new Float64Array(0),
    mu: new Float64Array(0),
    mv: new Float64Array(0),
    wu: new Float64Array(0),
    wv: new Float64Array(0),
    // NaN: open, else the speed of the wall there
    bu: new Float64Array(0),
    bv: new Float64Array(0),
    // how far from the middle of the cell before it is
    tu: new Float64Array(0),
    tv: new Float64Array(0),
    // of each cell
    pressure: new Float64Array(0),
    old: new Float64Array(0),
    more: new Float64Array(0),
    fill: new Float64Array(0),
    dense: new Float64Array(0),
    right: new Float64Array(0),
    diagonal: new Float64Array(0),
    ku: new Float64Array(0),
    kv: new Float64Array(0),
    way: new Float64Array(0),
    by: new Float64Array(0),
    wet: new Uint8Array(0),
  };
  const layOut = () => {
    let a = Infinity;
    let b = Infinity;
    let c = -Infinity;
    let d = -Infinity;
    for (let i = 0; i < many; i++) {
      if (!gone[i]) {
        a = Math.min(a, px[i]);
        b = Math.min(b, py[i]);
        c = Math.max(c, px[i]);
        d = Math.max(d, py[i]);
      }
    }
    if (!(c >= a)) {
      return false;
    }
    const newLeft = Math.floor(a / cell) - 2;
    const newTop = Math.floor(b / cell) - 2;
    const wide = Math.floor(c / cell) + 4 - newLeft;
    const high = Math.floor(d / cell) + 4 - newTop;
    if (wide * high > MOST_CELLS) {
      return false;
    }
    const count = wide * high;
    // what was pressed is a good guess of what is
    const last = grid.pressure;
    const guess = new Float64Array(count);
    for (let row = 0; row < rows; row++) {
      const to = row + top - newTop;
      if (to >= 0 && to < high) {
        for (let column = 0; column < columns; column++) {
          const at = column + left - newLeft;
          if (at >= 0 && at < wide) {
            guess[to * wide + at] = last[row * columns + column];
          }
        }
      }
    }
    for (const key of Object.keys(grid) as (keyof typeof grid)[]) {
      if (key === "wet") {
        grid.wet = new Uint8Array(count);
      } else {
        grid[key] = new Float64Array(count);
      }
    }
    grid.pressure = guess;
    grid.bu.fill(NaN);
    grid.bv.fill(NaN);
    columns = wide;
    rows = high;
    left = newLeft;
    top = newTop;
    return true;
  };

  /** Between which cells there is a wall, and how fast it goes there. */
  const block = (seconds: number) => {
    walls.forEach((_, w) => {
      const { x: wx, y: wy, cos, sin } = after[w];
      const was = before[w];
      const speedAt = (a: number, b: number, isUp: boolean) => {
        // where that spot of the wall was a step ago
        const ox = cos * (a - wx) + sin * (b - wy);
        const oy = -sin * (a - wx) + cos * (b - wy);
        return isUp
          ? (b - (was.y + was.sin * ox + was.cos * oy)) / seconds
          : (a - (was.x + was.cos * ox - was.sin * oy)) / seconds;
      };
      for (const [ax, ay, bx, by] of segments[w]) {
        // in cells, whose middles are whole
        const fromX = (wx + cos * ax - sin * ay) / cell - left - 0.5;
        const fromY = (wy + sin * ax + cos * ay) / cell - top - 0.5;
        const toX = (wx + cos * bx - sin * by) / cell - left - 0.5;
        const toY = (wy + sin * bx + cos * by) / cell - top - 0.5;
        const up = Math.max(1, Math.ceil(Math.min(fromX, toX)));
        const upTo = Math.min(columns - 1, Math.floor(Math.max(fromX, toX)));
        for (let column = up; column <= upTo; column++) {
          const at =
            fromY + ((column - fromX) / (toX - fromX || 1)) * (toY - fromY);
          const row = Math.floor(at) + 1;
          if (row >= 1 && row < rows) {
            grid.bv[row * columns + column] = speedAt(
              (column + left + 0.5) * cell,
              (at + top + 0.5) * cell,
              true,
            );
            grid.tv[row * columns + column] = at - row + 1;
          }
        }
        const along = Math.max(1, Math.ceil(Math.min(fromY, toY)));
        const alongTo = Math.min(rows - 1, Math.floor(Math.max(fromY, toY)));
        for (let row = along; row <= alongTo; row++) {
          const at =
            fromX + ((row - fromY) / (toY - fromY || 1)) * (toX - fromX);
          const column = Math.floor(at) + 1;
          if (column >= 1 && column < columns) {
            grid.bu[row * columns + column] = speedAt(
              (at + left + 0.5) * cell,
              (row + top + 0.5) * cell,
              false,
            );
            grid.tu[row * columns + column] = at - column + 1;
          }
        }
      }
    });
  };

  /** From the grains to the edges of the cells. */
  const gather = () => {
    const { u, v, mu, mv, wu, wv, fill, dense, wet } = grid;
    const whole = takes * depth;
    for (let i = 0; i < many; i++) {
      if (gone[i]) {
        continue;
      }
      const a = px[i] / cell - left;
      const b = py[i] / cell - top;
      const own = Math.floor(b) * columns + Math.floor(a);
      wet[own] = 1;
      const mass = density[i] * whole;
      // u: at whole columns, in the middle of rows
      let column = Math.floor(a);
      let row = Math.floor(b - 0.5);
      let fa = a - column;
      let fb = b - 0.5 - row;
      for (let k = 0; k < 4; k++) {
        const right = k & 1;
        const low = k >> 1;
        const weight = (right ? fa : 1 - fa) * (low ? fb : 1 - fb);
        const at = (row + low) * columns + column + right;
        const speed =
          vx[i] + uxs[i] * (right - fa) * cell + uys[i] * (low - fb) * cell;
        u[at] += weight * mass * speed;
        mu[at] += weight * mass;
        wu[at] += weight * whole;
      }
      column = Math.floor(a - 0.5);
      row = Math.floor(b);
      fa = a - 0.5 - column;
      fb = b - row;
      for (let k = 0; k < 4; k++) {
        const right = k & 1;
        const low = k >> 1;
        const weight = (right ? fa : 1 - fa) * (low ? fb : 1 - fb);
        const at = (row + low) * columns + column + right;
        const speed =
          vy[i] + vxs[i] * (right - fa) * cell + vys[i] * (low - fb) * cell;
        v[at] += weight * mass * speed;
        mv[at] += weight * mass;
        wv[at] += weight * whole;
      }
      row = Math.floor(b - 0.5);
      fb = b - 0.5 - row;
      for (let k = 0; k < 4; k++) {
        const right = k & 1;
        const low = k >> 1;
        const weight = (right ? fa : 1 - fa) * (low ? fb : 1 - fb);
        const at = (row + low) * columns + column + right;
        fill[at] += weight;
        dense[at] += weight * density[i];
      }
    }
    for (let at = 0; at < u.length; at++) {
      if (mu[at]) {
        u[at] /= mu[at];
        mu[at] /= wu[at];
      }
      if (mv[at]) {
        v[at] /= mv[at];
        mv[at] /= wv[at];
      }
      if (fill[at]) {
        dense[at] /= fill[at];
        fill[at] *= takes / cell / cell;
      }
    }
  };

  /** How hard each cell is pushed so that `right` leaves it, from a guess. */
  const press = (pressure: Float64Array) => {
    const { wet, right, diagonal, ku, kv, way, by, old: rest } = grid;
    const apply = (from: Float64Array, to: Float64Array) => {
      for (const at of spots) {
        to[at] =
          diagonal[at] * from[at] -
          ku[at] * from[at - 1] -
          ku[at + 1] * from[at + 1] -
          kv[at] * from[at - columns] -
          kv[at + columns] * from[at + columns];
      }
    };
    for (let at = 0; at < wet.length; at++) {
      if (!wet[at]) {
        pressure[at] = 0;
      }
    }
    apply(pressure, by);
    let all = 0;
    let wanted = 0;
    for (const at of spots) {
      wanted = Math.max(wanted, Math.abs(right[at]));
      rest[at] = right[at] - by[at];
      way[at] = rest[at] / diagonal[at];
      all += rest[at] * way[at];
    }
    for (let turn = 0; turn < TURNS && all > 0; turn++) {
      apply(way, by);
      let along = 0;
      for (const at of spots) {
        along += way[at] * by[at];
      }
      if (!(along > 0)) {
        break;
      }
      const far = all / along;
      let next = 0;
      let worst = 0;
      for (const at of spots) {
        pressure[at] += far * way[at];
        rest[at] -= far * by[at];
        worst = Math.max(worst, Math.abs(rest[at]));
        next += (rest[at] * rest[at]) / diagonal[at];
      }
      if (worst < EXACT * wanted + 1e-7) {
        break;
      }
      const share = next / all;
      all = next;
      for (const at of spots) {
        way[at] = rest[at] / diagonal[at] + share * way[at];
      }
    }
  };
  /** cells that have something in them */
  let spots: number[] = [];
  /** those that are shut in on all sides, as inside of a thick wall */
  let pockets: number[][] = [];
  const findPockets = () => {
    const { wet, ku, kv } = grid;
    const seen = new Uint8Array(wet.length);
    pockets = [];
    for (const first of spots) {
      if (seen[first]) {
        continue;
      }
      seen[first] = 1;
      const own = [first];
      let isOpen = false;
      for (let i = 0; i < own.length; i++) {
        const at = own[i];
        for (const [next, way] of [
          [at - 1, ku[at]],
          [at + 1, ku[at + 1]],
          [at - columns, kv[at]],
          [at + columns, kv[at + columns]],
        ]) {
          if (!way) {
            continue;
          }
          if (!wet[next]) {
            isOpen = true;
          } else if (!seen[next]) {
            seen[next] = 1;
            own.push(next);
          }
        }
      }
      if (!isOpen) {
        pockets.push(own);
      }
    }
  };
  /** Out of a pocket nothing goes: else no pressure at all would do. */
  const evenPockets = () => {
    const { right } = grid;
    for (const own of pockets) {
      let sum = 0;
      for (const at of own) {
        sum += right[at];
      }
      for (const at of own) {
        right[at] -= sum / own.length;
      }
    }
  };

  /** What can't be pressed together pushes until as much leaves each cell as
   * comes. */
  const solve = (seconds: number) => {
    const { u, v, mu, mv, bu, bv, wet, pressure, right, diagonal } = grid;
    const { ku, kv } = grid;
    const scale = seconds / cell / cell;
    spots = [];
    for (let row = 1; row < rows; row++) {
      for (let column = 1; column < columns; column++) {
        const at = row * columns + column;
        if (wet[at]) {
          spots.push(at);
        }
        if (!Number.isNaN(bu[at])) {
          u[at] = bu[at];
        } else if (wet[at] || wet[at - 1]) {
          ku[at] = scale / (mu[at] || 1000);
        }
        if (!Number.isNaN(bv[at])) {
          v[at] = bv[at];
        } else if (wet[at] || wet[at - columns]) {
          kv[at] = scale / (mv[at] || 1000);
        }
      }
    }
    for (const at of spots) {
      right[at] = -(u[at + 1] - u[at] + v[at + columns] - v[at]) / cell;
      diagonal[at] =
        (ku[at] + ku[at + 1] + kv[at] + kv[at + columns]) * (1 + 1e-9) || 1e-9;
    }
    findPockets();
    evenPockets();
    press(pressure);
    for (let at = columns; at < wet.length; at++) {
      if (ku[at]) {
        u[at] -= ku[at] * cell * (pressure[at] - pressure[at - 1]);
      }
      if (kv[at]) {
        v[at] -= kv[at] * cell * (pressure[at] - pressure[at - columns]);
      }
    }
  };

  /** Where it has become too crowded, or too empty, grains are moved a bit.
   * That is a matter of numbers: they get no speed by it. */
  const settle = (seconds: number) => {
    const { bu, bv, tu, tv, wet, fill, right, ku, kv, more, u, v } = grid;
    for (const at of spots) {
      // a wall takes some of the place that is looked at
      const shutOf = (one: number, walled: Float64Array, away: number) =>
        Number.isNaN(walled[one]) ? 0 : away ** 2 / 2;
      const before = shutOf(at, bu, tu[at]);
      const behind = shutOf(at + 1, bu, 1 - tu[at + 1]);
      const above = shutOf(at, bv, tv[at]);
      const below = shutOf(at + columns, bv, 1 - tv[at + columns]);
      const open = (1 - before - behind) * (1 - above - below) || 1;
      const isDeep =
        (wet[at - 1] || before) &&
        (wet[at + 1] || behind) &&
        (wet[at - columns] || above) &&
        (wet[at + columns] || below);
      const over = Math.min(0.5, fill[at] / open - 1);
      right[at] = (Math.max(isDeep ? -0.5 : 0, over) * EVENS) / seconds;
    }
    evenPockets();
    press(more);
    for (let at = columns; at < wet.length; at++) {
      u[at] = -ku[at] * cell * (more[at] - more[at - 1]);
      v[at] = -kv[at] * cell * (more[at] - more[at - columns]);
    }
    widen(u, ku, bu);
    widen(v, kv, bv);
    for (let i = 0; i < many; i++) {
      if (!gone[i]) {
        const a = px[i] / cell - left;
        const b = py[i] / cell - top;
        px[i] += seconds * between(u, a, b - 0.5);
        py[i] += seconds * between(v, a - 0.5, b);
      }
    }
  };
  const between = (of: Float64Array, a: number, b: number) => {
    const column = Math.floor(a);
    const row = Math.floor(b);
    const fa = a - column;
    const fb = b - row;
    const at = row * columns + column;
    return (
      (1 - fb) * ((1 - fa) * of[at] + fa * of[at + 1]) +
      fb * ((1 - fa) * of[at + columns] + fa * of[at + columns + 1])
    );
  };

  /** Beside what was reckoned it is as there: else what lies beyond a wall
   * would go on falling. */
  const widen = (
    of: Float64Array,
    solved: Float64Array,
    walled: Float64Array,
  ) => {
    const isKnown = (at: number) => solved[at] > 0 || !Number.isNaN(walled[at]);
    for (let row = 1; row < rows - 1; row++) {
      for (let column = 1; column < columns - 1; column++) {
        const at = row * columns + column;
        if (isKnown(at)) {
          continue;
        }
        let sum = 0;
        let count = 0;
        for (let down = -1; down <= 1; down++) {
          for (let along = -1; along <= 1; along++) {
            const other = at + down * columns + along;
            if (isKnown(other)) {
              const weight = down && along ? 1 : 4;
              sum += of[other] * weight;
              count += weight;
            }
          }
        }
        of[at] = count ? sum / count : 0;
      }
    }
  };

  /** And back to the grains: the speed there, and how it changes. */
  const spread = () => {
    const { u, v } = grid;
    for (let i = 0; i < many; i++) {
      if (gone[i]) {
        continue;
      }
      const a = px[i] / cell - left;
      const b = py[i] / cell - top;
      for (let way = 0; way < 2; way++) {
        const of = way ? v : u;
        const ga = way ? a - 0.5 : a;
        const gb = way ? b : b - 0.5;
        const column = Math.floor(ga);
        const row = Math.floor(gb);
        const fa = ga - column;
        const fb = gb - row;
        const at = row * columns + column;
        const upper = (1 - fa) * of[at] + fa * of[at + 1];
        const lower = (1 - fa) * of[at + columns] + fa * of[at + columns + 1];
        const speed = (1 - fb) * upper + fb * lower;
        const byX =
          ((1 - fb) * (of[at + 1] - of[at]) +
            fb * (of[at + columns + 1] - of[at + columns])) /
          cell;
        const byY = (lower - upper) / cell;
        if (way) {
          vy[i] = speed;
          vxs[i] = byX;
          vys[i] = byY;
        } else {
          vx[i] = speed;
          uxs[i] = byX;
          uys[i] = byY;
        }
      }
    }
  };

  // ---- grains by themselves ----

  let heads = new Int32Array(1);
  const next = new Int32Array(many);
  /** Two at one place go apart; and where they meet, they mix. */
  const part = (seconds: number) => {
    const count = columns * rows;
    if (heads.length < count) {
      heads = new Int32Array(count);
    }
    heads.fill(-1);
    for (let i = 0; i < many; i++) {
      if (!gone[i]) {
        const own =
          Math.floor(py[i] / cell - top) * columns +
          Math.floor(px[i] / cell - left);
        next[i] = heads[own];
        heads[own] = i;
      }
    }
    const least = size * 0.8;
    for (let own = columns; own < count - columns; own++) {
      for (let i = heads[own]; i >= 0; i = next[i]) {
        for (let k = 0; k < 5; k++) {
          const other =
            k === 0 ? own : k === 1 ? own + 1 : own + columns + k - 3;
          for (let j = k ? heads[other] : next[i]; j >= 0; j = next[j]) {
            const a = px[j] - px[i];
            const b = py[j] - py[i];
            const square = a * a + b * b;
            if (square < cell * cell && kinds > 1) {
              mix(i, j, seconds);
            }
            if (square < least * least && square > 1e-16) {
              const away = Math.sqrt(square);
              const by = ((least - away) * 0.25) / away;
              px[i] -= a * by;
              py[i] -= b * by;
              px[j] += a * by;
              py[j] += b * by;
            }
          }
        }
      }
    }
  };
  const mix = (i: number, j: number, seconds: number) => {
    if (
      (density[i] === density[j] && shares[i * kinds] === shares[j * kinds]) ||
      Math.abs(polar[i] - polar[j]) > 0.5
    ) {
      return;
    }
    const a = vx[i] - vx[j];
    const b = vy[i] - vy[j];
    const past = Math.sqrt(a * a + b * b);
    const share = Math.min(0.1, (STIRRED * past * seconds) / cell);
    for (let k = 0; k < kinds; k++) {
      const goes = (shares[i * kinds + k] - shares[j * kinds + k]) * share;
      shares[i * kinds + k] -= goes;
      shares[j * kinds + k] += goes;
    }
    weigh(i);
    weigh(j);
  };

  /** What is lighter than what is around it rises through it, slowly. */
  const drift = (seconds: number, gx: number, gy: number) => {
    const { dense } = grid;
    for (let i = 0; i < many; i++) {
      if (gone[i]) {
        continue;
      }
      const a = px[i] / cell - left - 0.5;
      const b = py[i] / cell - top - 0.5;
      const column = Math.floor(a);
      const row = Math.floor(b);
      const fa = a - column;
      const fb = b - row;
      let sum = 0;
      let all = 0;
      for (let k = 0; k < 4; k++) {
        const at = (row + (k >> 1)) * columns + column + (k & 1);
        if (dense[at]) {
          const weight = (k & 1 ? fa : 1 - fa) * (k >> 1 ? fb : 1 - fb);
          sum += weight * dense[at];
          all += weight;
        }
      }
      const by = all ? ((density[i] * all) / sum - 1) * DRIFTS * seconds : 0;
      px[i] += by * gx;
      py[i] += by * gy;
    }
  };

  const reset = () => {
    starts.forEach(({ x: a, y: b, of }, i) => {
      x[i] = px[i] = a;
      y[i] = py[i] = b;
      vx[i] = vy[i] = 0;
      uxs[i] = uys[i] = vxs[i] = vys[i] = 0;
      gone[i] = 0;
      for (let k = 0; k < kinds; k++) {
        shares[i * kinds + k] = k === of ? volumes[of] : 0;
      }
      weigh(i);
    });
    before = walls.map(({ pose }) => pose());
    after = before;
    columns = rows = 0;
    layOut();
  };
  reset();

  return {
    ...{ many, size, cell, depth, kinds },
    /** m² that each takes */
    taken: takes,
    x,
    y,
    vx,
    vy,
    density,
    gone,
    /** of a grain: m³ of each liquid */
    shareOf: (i: number, k: number) => shares[i * kinds + k],
    kindOf: (i: number) => {
      let best = 0;
      for (let k = 1; k < kinds; k++) {
        if (shares[i * kinds + k] > shares[i * kinds + best]) {
          best = k;
        }
      }
      return best;
    },
    reset,
    hold: () => ({
      ...{ kinds, volumes, of: starts.map(({ of }) => of) },
      ...{ x: x.slice(), y: y.slice(), vx: vx.slice(), vy: vy.slice() },
      ...{ gone: gone.slice(), shares: shares.slice() },
    }),
    /**
     * Goes on as another; `from` says which of its liquids each of these is,
     * or -1. It may have been cut into more grains, or fewer.
     */
    takeOver: (held: Held, from: readonly number[]) => {
      from.forEach((was, k) => {
        const olds = held.of.flatMap((of, i) => (of === was ? i : []));
        const news = starts.flatMap(({ of }, i) => (of === k ? i : []));
        if (was < 0 || !olds.length) {
          return;
        }
        news.forEach((i, n) => {
          const place = (n * olds.length) / news.length;
          const old = olds[Math.floor(place)];
          // two of one: beside each other
          const off = (place % 1) * size * 0.5;
          x[i] = px[i] = held.x[old] + off;
          y[i] = py[i] = held.y[old] - off;
          [vx[i], vy[i], gone[i]] = [
            held.vx[old],
            held.vy[old],
            held.gone[old],
          ];
          const share = volumes[k] / held.volumes[was];
          let all = 0;
          for (let other = 0; other < kinds; other++) {
            const its = from[other];
            const own =
              its < 0 ? 0 : held.shares[old * held.kinds + its] * share;
            shares[i * kinds + other] = own;
            all += own;
          }
          // what was mixed into it and is no more there leaves its room to it
          shares[i * kinds + k] += Math.max(0, volumes[k] - all);
          weigh(i);
        });
      });
      before = walls.map(({ pose }) => pose());
      after = before;
      columns = rows = 0;
      layOut();
    },
    /** What is beyond `ends`, in m from the middle, has left the drawing. */
    tick: (seconds: number, [gx, gy]: XY, ends: readonly number[]) => {
      before = after;
      after = walls.map(({ pose }) => pose());
      const fastest = (cell * 0.9) / seconds;
      for (let i = 0; i < many; i++) {
        if (gone[i]) {
          continue;
        }
        const speed = Math.hypot(vx[i], vy[i]);
        const slow = speed > fastest ? fastest / speed : 1;
        px[i] = x[i] + vx[i] * slow * seconds;
        py[i] = y[i] + vy[i] * slow * seconds;
        if (
          px[i] < ends[0] ||
          py[i] < ends[1] ||
          px[i] > ends[2] ||
          py[i] > ends[3]
        ) {
          gone[i] = 1;
        }
      }
      if (layOut()) {
        part(seconds);
      }
      collide();
      for (let i = 0; i < many; i++) {
        if (!gone[i]) {
          vx[i] += gx * seconds;
          vy[i] += gy * seconds;
        }
      }
      if (layOut()) {
        gather();
        block(seconds);
        solve(seconds);
        widen(grid.u, grid.ku, grid.bu);
        widen(grid.v, grid.kv, grid.bv);
        spread();
        settle(seconds);
        if (kinds > 1) {
          drift(seconds, gx, gy);
        }
        collide();
      }
      x.set(px);
      y.set(py);
    },
    /** kg of each: all of it, and what has left the drawing */
    masses: () =>
      liquids.map(({ id, density: own }, k) => {
        let all = 0;
        let left = 0;
        for (let i = 0; i < many; i++) {
          const mass = shares[i * kinds + k] * own;
          all += mass;
          left += gone[i] ? mass : 0;
        }
        return { id, mass: all, left };
      }),
  };
};
export type LiquidPlay = ReturnType<typeof createLiquid>;
