/**
 * A gas as what it is: discs that fly straight, and give each other and the
 * walls pushes without loss. Temperature and pressure aren't told to it, they
 * are read from how fast its discs are and how hard they hit.
 *
 * It lies in a plane, so each disc has two ways to move and carries k·T in
 * them. For a pressure in Pa the box is as deep as `DEPTH`.
 */
export type XY = readonly [x: number, y: number];
/** units for a nm: a box of 400 is 40 nm wide */
export const PER_NM = 10;
/** ps that go by in a second of the scene: slow enough to be seen */
export const PER_SECOND = 50;
/** nm into the page */
export const DEPTH = 10;
/** kB over u, in (nm/ps)²/K */
const BOLTZMANN = 0.00831446261815324;
/** kB in J/K */
const JOULE = 1.380649e-23;
/** units/s for a nm/ps */
const SPEED = PER_NM * PER_SECOND;
/** s: what the pressure is the mean of */
const OVER = 1;
/** units/s: no faster goes a side that is moved, or it would only heat */
const PISTON = 40;

export type Kind = {
  id: string;
  /** where its discs are at the start: left, top, right, bottom */
  region: readonly [number, number, number, number];
  count: number;
  /** K */
  temperature: number;
  /** u */
  mass: number;
  /** units */
  radius: number;
};
/** Upright, right across the box: its place from the left, in units. */
export type Wall = { id: string; at: number; open: boolean };
export type Box = readonly [number, number, number, number];
export type Told = {
  /** K; NaN where there is none */
  temperature: number;
  /** kPa, over the last second */
  pressure: number;
  count: number;
};

/** Numbers that look like chance, the same each time. */
const chanceOf = (seed: number) => {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const createGas = (
  first: Box,
  kinds: readonly Kind[],
  drawnWalls: readonly Wall[],
  seed = 1,
) => {
  const total = kinds.reduce((sum, { count }) => sum + count, 0);
  const [x, y, vx, vy] = [0, 1, 2, 3].map(() => new Float64Array(total));
  const kindOf = new Uint8Array(total);
  let box = first;
  let walls = drawnWalls.map((wall) => ({ ...wall }));
  /** K of the sides; null: they give back what comes */
  let sides: number | null = null;
  /** where its right side is on its way to */
  let right = first[2];
  let chance = chanceOf(seed);
  let time = 0;
  /** u·units/s given to the four sides, by moment, for the last second */
  let hits: { at: number; push: number }[] = [];
  let sum = 0;
  const largest = Math.max(1, ...kinds.map(({ radius }) => radius));

  const normal = () =>
    Math.sqrt(-2 * Math.log(1 - chance())) * Math.cos(2 * Math.PI * chance());
  /** units/s in each direction, the root of the mean square */
  const usual = (temperature: number, mass: number) =>
    Math.sqrt((BOLTZMANN * temperature) / mass) * SPEED;

  const begin = () => {
    chance = chanceOf(seed);
    [time, sum, hits] = [0, 0, []];
    [box, sides, right] = [first, null, first[2]];
    walls = drawnWalls.map((wall) => ({ ...wall }));
    let i = 0;
    kinds.forEach((kind, k) => {
      const { count, temperature, mass, radius } = kind;
      const from = [
        Math.max(kind.region[0], box[0]) + radius,
        Math.max(kind.region[1], box[1]) + radius,
      ];
      const long = [
        Math.max(0, Math.min(kind.region[2], box[2]) - radius - from[0]),
        Math.max(0, Math.min(kind.region[3], box[3]) - radius - from[1]),
      ];
      // in rows, so that none lies on another
      const columns = Math.max(
        1,
        Math.ceil(Math.sqrt((count * long[0]) / (long[1] || 1))),
      );
      const rows = Math.ceil(count / columns);
      const start = i;
      const own = usual(temperature, mass);
      for (let n = 0; n < count; n++, i++) {
        x[i] = from[0] + (((n % columns) + 0.5) * long[0]) / columns;
        y[i] = from[1] + ((Math.floor(n / columns) + 0.5) * long[1]) / rows;
        [vx[i], vy[i]] = [own * normal(), own * normal()];
        kindOf[i] = k;
      }
      // as a whole it doesn't fly off, and is just as warm as it was said
      const mean = [vx, vy].map((v) =>
        count > 1
          ? v.subarray(start, i).reduce((all, one) => all + one, 0) / count
          : 0,
      );
      let square = 0;
      for (let n = start; n < i; n++) {
        vx[n] -= mean[0];
        vy[n] -= mean[1];
        square += vx[n] ** 2 + vy[n] ** 2;
      }
      const right = Math.sqrt((2 * count * own ** 2) / (square || 1));
      for (let n = start; n < i; n++) {
        vx[n] *= right;
        vy[n] *= right;
      }
    });
  };
  begin();

  /** From a side with a temperature of its own, it flies off as warm as that. */
  const leave = (i: number, along: Float64Array, across: Float64Array) => {
    if (sides === null) {
      return;
    }
    const own = usual(sides, kinds[kindOf[i]].mass);
    along[i] = own * normal();
    across[i] =
      Math.sign(across[i]) * own * Math.sqrt(-2 * Math.log(1 - chance()));
  };

  const step = (dt: number) => {
    const pushed = { at: time, push: 0 };
    const piston = Math.max(-PISTON, Math.min(PISTON, (right - box[2]) / dt));
    box = [box[0], box[1], box[2] + piston * dt, box[3]];
    for (let i = 0; i < total; i++) {
      const { radius, mass } = kinds[kindOf[i]];
      const was = x[i];
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
      for (const { at, open } of walls) {
        const isLeft = was < at;
        if (!open && (isLeft ? x[i] + radius > at : x[i] - radius < at)) {
          const isIn = isLeft ? vx[i] > 0 : vx[i] < 0;
          x[i] = at + (isLeft ? -radius : radius);
          vx[i] = isIn ? -vx[i] : vx[i];
        }
      }
      for (const [place, v, other, low, high] of [
        [x, vx, vy, box[0], box[2]],
        [y, vy, vx, box[1], box[3]],
      ] as const) {
        const past =
          place[i] - radius < low ? -1 : place[i] + radius > high ? 1 : 0;
        if (!past) {
          continue;
        }
        const before = v[i];
        // as a ball from a racket: seen from the side it only turns round
        const side = past > 0 && v === vx ? piston : 0;
        // as far back as it went too far
        const edge = past < 0 ? low + radius : high - radius;
        place[i] = Math.max(
          low + radius,
          Math.min(high - radius, 2 * edge - place[i]),
        );
        if ((before - side) * past > 0) {
          v[i] = 2 * side - before;
          leave(i, other, v);
          pushed.push += mass * Math.abs(v[i] - before);
        }
      }
    }
    meet();
    time += dt;
    hits.push(pushed);
    sum += pushed.push;
    while (hits.length && hits[0].at < time - OVER) {
      sum -= hits.shift()!.push;
    }
  };

  /** Two that touch and come closer push each other, along their middles. */
  const meet = () => {
    const cell = 2 * largest;
    const columns = Math.max(1, Math.floor((box[2] - box[0]) / cell));
    const rows = Math.max(1, Math.floor((box[3] - box[1]) / cell));
    const heads = new Int32Array(columns * rows).fill(-1);
    const next = new Int32Array(total);
    for (let i = 0; i < total; i++) {
      const column = Math.max(
        0,
        Math.min(columns - 1, Math.floor((x[i] - box[0]) / cell)),
      );
      const row = Math.max(
        0,
        Math.min(rows - 1, Math.floor((y[i] - box[1]) / cell)),
      );
      for (
        let r = Math.max(0, row - 1);
        r <= Math.min(rows - 1, row + 1);
        r++
      ) {
        for (
          let c = Math.max(0, column - 1);
          c <= Math.min(columns - 1, column + 1);
          c++
        ) {
          for (let k = heads[r * columns + c]; k >= 0; k = next[k]) {
            push(i, k);
          }
        }
      }
      next[i] = heads[row * columns + column];
      heads[row * columns + column] = i;
    }
  };
  const push = (i: number, k: number) => {
    const [a, b] = [kinds[kindOf[i]], kinds[kindOf[k]]];
    const [dx, dy] = [x[i] - x[k], y[i] - y[k]];
    const square = dx * dx + dy * dy;
    if (square >= (a.radius + b.radius) ** 2 || !square) {
      return;
    }
    // not through a wall between them
    const isBetween = (at: number) => {
      const [one, other] = [x[i] < at, x[k] < at];
      return one !== other;
    };
    if (walls.some(({ at, open }) => !open && isBetween(at))) {
      return;
    }
    const closing = (vx[i] - vx[k]) * dx + (vy[i] - vy[k]) * dy;
    if (closing >= 0) {
      return;
    }
    const share = (2 * closing) / ((a.mass + b.mass) * square);
    vx[i] -= share * b.mass * dx;
    vy[i] -= share * b.mass * dy;
    vx[k] += share * a.mass * dx;
    vy[k] += share * a.mass * dy;
  };

  /** K of those that `holds` says yes to, and how many they are. */
  const warmth = (holds: (i: number) => boolean) => {
    let [count, energy] = [0, 0];
    for (let i = 0; i < total; i++) {
      if (holds(i)) {
        count++;
        energy += (kinds[kindOf[i]].mass * (vx[i] ** 2 + vy[i] ** 2)) / 2;
      }
    }
    return {
      count,
      temperature: count ? energy / count / BOLTZMANN / SPEED ** 2 : NaN,
    };
  };

  return {
    kinds,
    total,
    x,
    y,
    kindOf,
    get box() {
      return box;
    },
    get walls() {
      return walls;
    },
    tick: (seconds: number, steps = 1) => {
      // none goes farther in a step than it is large
      let fastest = 0;
      for (let i = 0; i < total; i++) {
        fastest = Math.max(fastest, Math.hypot(vx[i], vy[i]));
      }
      const least = Math.min(...kinds.map(({ radius }) => radius));
      const parts = Math.min(
        40,
        Math.max(steps, Math.ceil((fastest * seconds) / (least / 2))),
      );
      for (let n = 0; n < parts; n++) {
        step(seconds / parts);
      }
    },
    /** Its right side goes there, pushing what it meets. */
    resize: (to: number) => {
      right = Math.max(box[0] + 6 * largest, to);
    },
    setSides: (temperature: number | null) => {
      sides = temperature;
    },
    open: (id: string, isOpen: boolean) => {
      walls = walls.map((wall) =>
        wall.id === id ? { ...wall, open: isOpen } : wall,
      );
    },
    /** Makes all of a kind so warm at once. */
    warm: (id: string, temperature: number) => {
      const kind = kinds.findIndex((one) => one.id === id);
      const now = warmth((i) => kindOf[i] === kind).temperature;
      const by = now > 0 ? Math.sqrt(temperature / now) : 0;
      for (let i = 0; i < total; i++) {
        if (kindOf[i] === kind) {
          vx[i] *= by;
          vy[i] *= by;
        }
      }
    },
    read: (): Told => {
      const round = 2 * (box[2] - box[0] + box[3] - box[1]);
      const over = Math.min(OVER, time);
      const force = over ? sum / over / round : 0;
      // a push over a length is an energy over an area, and by the depth
      // over a volume: from u·(units/s)² over units² to J/m³
      const pascal =
        ((force / SPEED ** 2) * (JOULE / BOLTZMANN) * PER_NM ** 2) /
        (DEPTH * 1e-27);
      return { ...warmth(() => true), pressure: pascal / 1000 };
    },
    readKind: (id: string) => {
      const kind = kinds.findIndex((one) => one.id === id);
      return warmth((i) => kindOf[i] === kind);
    },
    readRegion: ([left, top, right, bottom]: Box) =>
      warmth(
        (i) => x[i] >= left && x[i] <= right && y[i] >= top && y[i] <= bottom,
      ),
    reset: begin,
  };
};
export type Gas = ReturnType<typeof createGas>;

/** kPa that N discs at T should have on a box so large, by k·N·T/V. */
export const idealPressure = (
  count: number,
  temperature: number,
  [left, top, right, bottom]: Box,
) =>
  (count * JOULE * temperature) /
  (((right - left) * (bottom - top) * DEPTH) / PER_NM ** 2) /
  1e-27 /
  1000;
