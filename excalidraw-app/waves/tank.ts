/**
 * A tank of water seen from above, as physics has it: the wave equation
 * u_tt = c²·∇²u, solved step by step on a grid. What waves do there — bend
 * round corners, go through slits, add up, slow down — isn't told to them.
 *
 * Its edges take waves in, as if it went on; barriers give them back as a
 * hard wall does. Sources only add to what is there, so that waves go
 * through them and two of them are the sum of each.
 */
export type XY = readonly [x: number, y: number];
export type Source = {
  /** units; one place, or the ends of a line */
  points: readonly XY[];
  frequency: number;
  amplitude: number;
  /** radians */
  phase: number;
};
export type Setting = {
  /** units/s */
  speed: number;
  /** 1/s */
  damping: number;
  sources: readonly Source[];
  /** lines without thickness, through which nothing goes */
  barriers: readonly (readonly XY[])[];
  media: readonly { holds(point: XY): boolean; speed: number }[];
};

/** cells along the longer side */
const CELLS = 200;
/** around it, where waves die away */
const AROUND = 0.18;
/** how much it takes from them: more would throw them back by itself */
const STRONG = 10;
/** c·dt/h: over 0.7 it would become infinite */
export const FASTEST = 0.6;
/** the mean is taken over about so many waves: of one frequency, height and
 * speed together tell how high it goes at any moment */
const [ONE, MANY] = [0.5, 4];

export type Tank = {
  /** units for a cell */
  readonly cell: number;
  set(setting: Setting): void;
  tick(seconds: number): void;
  at(point: XY): number;
  /** follows how high waves go at a place, from now on */
  watch(id: string, point: XY): number;
  /** how high waves go there: √2 times the root of the mean square */
  heightAt(point: XY): number;
  /** left to right, top to bottom, each -1 to 1 for ±`most` */
  paint(columns: number, rows: number, most: number): Float32Array;
  reset(): void;
  hold(): HeldTank;
  /** Goes on as another did in the same place. */
  takeOver(held: HeldTank): void;
  readonly time: number;
};
export type HeldTank = {
  count: number;
  now: Float64Array;
  before: Float64Array;
  mean: Float64Array;
  /** the same three at a place, for one with other cells */
  at(point: XY): readonly [number, number, number];
  gauges: ReadonlyMap<string, { at: XY; was: number; mean: number }>;
  time: number;
};

/**
 * How much of the way from one cell to the next a wall leaves open. It is
 * asked where the line between their middles meets the wall; near the end of
 * a wall only a part is shut, so that a slit is as wide as it was drawn and
 * not as wide as cells happen to lie.
 */
const openAt = (
  { a, b, isFirst, isLast }: Wall,
  /** the line: x, or else y, is `at` */
  isUpright: boolean,
  at: number,
  from: number,
  cell: number,
): number => {
  const [along, across] = isUpright ? [0, 1] : [1, 0];
  const way = b[along] - a[along];
  if (Math.abs(way) < 1e-9) {
    return 1;
  }
  const share = (at - a[along]) / way;
  const met = a[across] + share * (b[across] - a[across]);
  if (met < from || met >= from + cell) {
    return 1;
  }
  // in cells, from each end of it, inwards
  const [begun, left] = [
    (share * Math.abs(way)) / cell,
    ((1 - share) * Math.abs(way)) / cell,
  ];
  // where it goes on in another piece, that one has the rest
  const shut = Math.min(
    isFirst ? begun + 0.5 - SHORTER : begun >= 0 ? 1 : 0,
    isLast ? left + 0.5 - SHORTER : left >= 0 ? 1 : 0,
  );
  return 1 - Math.min(1, Math.max(0, shut));
};
/**
 * Near the end of a wall water is quicker than a grid can tell, and so the
 * end seems to be longer, by the same part of a cell whatever its size.
 */
const SHORTER = 0.3;
type Wall = { a: XY; b: XY; isFirst: boolean; isLast: boolean };

/** One step for every cell. By itself, as it is where all the time goes. */
const spreadOut = (
  now: Float64Array,
  before: Float64Array,
  next: Float64Array,
  twice: Float64Array,
  back: Float64Array,
  spread: Float64Array,
  /** how open the way is to the right, and down */
  right: Float64Array,
  down: Float64Array,
  wide: number,
  high: number,
) => {
  for (let row = 1; row < high - 1; row++) {
    const end = (row + 1) * wide - 1;
    for (let i = row * wide + 1; i < end; i++) {
      const u = now[i];
      next[i] =
        twice[i] * u -
        back[i] * before[i] +
        spread[i] *
          (right[i - 1] * (now[i - 1] - u) +
            right[i] * (now[i + 1] - u) +
            down[i - wide] * (now[i - wide] - u) +
            down[i] * (now[i + wide] - u));
    }
  }
};
/**
 * A wave that turned by `angle` since the last step has changed by at most
 * 2·sin(angle/2): what that has to be multiplied by, squared.
 */
const turnOf = (angle: number) => 1 / (2 * Math.sin(angle / 2)) ** 2;

/** What is known of the height of waves, brought up to now. */
const average = (
  mean: Float64Array,
  now: Float64Array,
  before: Float64Array,
  keep: number,
  /** (1/(ω·dt))², or 0 for waves of several frequencies */
  turn: number,
) => {
  const gain = (1 - keep) / (turn ? 2 : 1);
  for (let i = 0; i < mean.length; i++) {
    const u = now[i];
    const by = u - before[i];
    mean[i] = mean[i] * keep + gain * (u * u + turn * by * by);
  }
};

/** of a wave, from the mean of its squares */
const heightOf = (square: number) => Math.sqrt(2 * Math.max(0, square));

export const createTank = (
  [left, top, width, height]: readonly [number, number, number, number],
  cells = CELLS,
): Tank => {
  const cell = Math.max(width, height) / cells;
  const PAD = Math.round(cells * AROUND);
  const wide = Math.ceil(width / cell) + 2 * PAD;
  const high = Math.ceil(height / cell) + 2 * PAD;
  const count = wide * high;
  let now = new Float64Array(count);
  let before = new Float64Array(count);
  let next = new Float64Array(count);
  /** (c·dt/h)² for dt = 1, and 0 in a wall */
  const fast = new Float32Array(count);
  const right = new Float64Array(count).fill(1);
  const down = new Float64Array(count).fill(1);
  const slow = new Float32Array(count);
  /** of the squares of what waves are there */
  const mean = new Float64Array(count);
  let sources: {
    source: Source;
    /** what each cell takes of it, in all 1 for a point, or for each row */
    cells: [index: number, share: number][];
    strength: number;
    omega: number;
  }[] = [];
  let quickest = 1;
  let slowest = 0;
  /** rad/s, if all have the same */
  let shared = 0;
  let time = 0;
  /** between cells the squares can't be told from those around */
  const gauges = new Map<string, { at: XY; was: number; mean: number }>();

  const placeOf = (i: number): XY => [
    left + ((i % wide) - PAD + 0.5) * cell,
    top + (Math.floor(i / wide) - PAD + 0.5) * cell,
  ];
  const cellOf = ([x, y]: XY) => {
    const column = Math.floor((x - left) / cell) + PAD;
    const row = Math.floor((y - top) / cell) + PAD;
    return column > 0 && row > 0 && column < wide - 1 && row < high - 1
      ? row * wide + column
      : -1;
  };
  /** Between the middles of four cells. */
  const between = (
    values: Float64Array,
    [x, y]: XY,
    of: (value: number) => number = Number,
  ) => {
    const column = Math.min(
      wide - 2,
      Math.max(0, (x - left) / cell + PAD - 0.5),
    );
    const row = Math.min(high - 2, Math.max(0, (y - top) / cell + PAD - 0.5));
    const i = Math.floor(row) * wide + Math.floor(column);
    const [a, b] = [column % 1, row % 1];
    return (
      (of(values[i]) * (1 - a) + of(values[i + 1]) * a) * (1 - b) +
      (of(values[i + wide]) * (1 - a) + of(values[i + wide + 1]) * a) * b
    );
  };

  const set = ({ speed, damping, barriers, media, ...given }: Setting) => {
    quickest = Math.max(speed, ...media.map((one) => one.speed));
    for (let i = 0; i < count; i++) {
      const place = placeOf(i);
      const inside = media.filter(({ holds }) => holds(place)).pop();
      const c = inside?.speed ?? speed;
      fast[i] = (c / cell) ** 2;
      // the pad takes waves in the slower the nearer they are to the tank,
      // or else they would be given back at its edge
      const [column, row] = [i % wide, Math.floor(i / wide)];
      const deep =
        Math.max(
          PAD - column,
          column - (wide - 1 - PAD),
          PAD - row,
          row - (high - 1 - PAD),
          0,
        ) / PAD;
      slow[i] = damping + ((STRONG * c) / (PAD * cell)) * deep ** 2;
    }
    right.fill(1);
    down.fill(1);
    for (const points of barriers) {
      points.slice(1).forEach((b, k) => {
        const a = points[k];
        const [first, final] = [points[0], points[points.length - 1]];
        // the outline of a shape has no ends
        const isRound = first[0] === final[0] && first[1] === final[1];
        const wall = {
          ...{ a, b },
          isFirst: !isRound && !k,
          isLast: !isRound && k === points.length - 2,
        };
        const columns = [a[0], b[0]].map((x) => (x - left) / cell + PAD);
        const rows = [a[1], b[1]].map((y) => (y - top) / cell + PAD);
        const till = (all: number[], most: number) =>
          Math.min(most - 2, Math.ceil(Math.max(...all)) + 1);
        const since = (all: number[]) =>
          Math.max(0, Math.floor(Math.min(...all)) - 2);
        for (let row = since(rows); row <= till(rows, high); row++) {
          for (
            let column = since(columns);
            column <= till(columns, wide);
            column++
          ) {
            const i = row * wide + column;
            const [x, y] = placeOf(i);
            right[i] = Math.min(right[i], openAt(wall, false, y, x, cell));
            down[i] = Math.min(down[i], openAt(wall, true, x, y, cell));
          }
        }
      });
    }
    tuned = 0;
    slowest = 0;
    sources = given.sources.flatMap((source) => {
      const { points, frequency, amplitude } = source;
      const omega = 2 * Math.PI * frequency;
      if (!frequency || !amplitude) {
        return [];
      }
      slowest = slowest ? Math.min(slowest, frequency) : frequency;
      const shares = new Map<number, number>();
      const add = ([x, y]: XY, share: number) => {
        // over four cells, so that it moves smoothly when it is dragged
        const [column, row] = [(x - left) / cell - 0.5, (y - top) / cell - 0.5];
        const [a, b] = [column - Math.floor(column), row - Math.floor(row)];
        for (const [dx, dy, part] of [
          [0, 0, (1 - a) * (1 - b)],
          [1, 0, a * (1 - b)],
          [0, 1, (1 - a) * b],
          [1, 1, a * b],
        ]) {
          const i = cellOf([
            left + (Math.floor(column) + dx + 0.5) * cell,
            top + (Math.floor(row) + dy + 0.5) * cell,
          ]);
          if (i >= 0 && part > 1e-9) {
            shares.set(i, (shares.get(i) ?? 0) + share * part);
          }
        }
      };
      const long = points
        .slice(1)
        .reduce(
          (sum, [x, y], k) =>
            sum + Math.hypot(x - points[k][0], y - points[k][1]),
          0,
        );
      const inside = media.filter(({ holds }) => holds(points[0])).pop();
      const c = inside?.speed ?? speed;
      let strength: number;
      if (long < cell) {
        add(points[0], 1);
        // u = S/(4c²)·|H₀(k·r)| ≈ S/(4c²)·√(2/(π·k·r)), and k·r = 2π
        strength = (amplitude * 4 * c * c * Math.PI) / cell ** 2;
      } else {
        // u = S/(2c·ω) on both sides of a line
        const parts = Math.ceil((2 * long) / cell);
        const each = long / parts;
        for (let k = 0; k <= parts; k++) {
          let left = k * each;
          let i = 1;
          let size = 0;
          for (; i < points.length; i++) {
            size = Math.hypot(
              points[i][0] - points[i - 1][0],
              points[i][1] - points[i - 1][1],
            );
            if (left <= size || i === points.length - 1) {
              break;
            }
            left -= size;
          }
          const share = size ? Math.min(1, left / size) : 0;
          const [a, b] = [points[i - 1], points[i]];
          add(
            [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share],
            (k % parts ? 1 : 0.5) * (each / cell),
          );
        }
        strength = (amplitude * 2 * c * omega) / cell;
      }
      return { source, cells: [...shares], strength, omega };
    });
    shared = sources.every(({ omega }) => omega === sources[0].omega)
      ? sources[0]?.omega ?? 0
      : 0;
  };

  /** by cell, for steps of `tuned` seconds: they change only with the setting */
  const [twice, back, spread] = [0, 1, 2].map(() => new Float64Array(count));
  let tuned = 0;
  /** At the rim: what comes goes on outwards, as if there was more water. */
  const letOut = (dt: number) => {
    const out = (rim: number, inner: number) => {
      const share = Math.sqrt(fast[rim]) * dt;
      next[rim] =
        now[inner] + ((share - 1) / (share + 1)) * (next[inner] - now[rim]);
    };
    for (let row = 1; row < high - 1; row++) {
      out(row * wide, row * wide + 1);
      out((row + 1) * wide - 1, (row + 1) * wide - 2);
    }
    for (let column = 0; column < wide; column++) {
      out(column, column + wide);
      out(count - 1 - column, count - 1 - column - wide);
    }
  };
  const tune = (dt: number) => {
    tuned = dt;
    for (let i = 0; i < count; i++) {
      const lose = (slow[i] * dt) / 2;
      twice[i] = 2 / (1 + lose);
      back[i] = (1 - lose) / (1 + lose);
      spread[i] = (fast[i] * dt * dt) / (1 + lose);
    }
  };

  const step = (dt: number) => {
    if (dt !== tuned) {
      tune(dt);
    }
    spreadOut(now, before, next, twice, back, spread, right, down, wide, high);
    for (const { source, cells, strength, omega } of sources) {
      // it sets in gently, over two waves: at once, it would send out all
      // others too, and leave the water higher or lower for long
      const begun =
        Math.sin((Math.PI / 2) * Math.min(1, (time * source.frequency) / 2)) **
        2;
      const push =
        strength * begun * Math.cos(omega * time - source.phase) * dt * dt;
      for (const [i, share] of cells) {
        next[i] += push * share;
      }
    }
    letOut(dt);
    [before, now, next] = [now, next, before];
    time += dt;
    if (!slowest) {
      return;
    }
    const keep = Math.exp((-dt * slowest) / (shared ? ONE : MANY));
    average(mean, now, before, keep, shared && turnOf(shared * dt));
  };

  return {
    cell,
    set,
    tick: (seconds) => {
      const steps = Math.max(
        1,
        Math.ceil((quickest * seconds) / (FASTEST * cell)),
      );
      for (let i = 0; i < steps; i++) {
        step(seconds / steps);
      }
      if (!slowest) {
        return;
      }
      const keep = Math.exp((-seconds * slowest) / (shared ? ONE : MANY));
      const angle = shared * seconds;
      // too quick for the clock: only what the cells know is left
      const turn = shared && angle < 2 ? turnOf(angle) : 0;
      for (const gauge of gauges.values()) {
        const u = between(now, gauge.at);
        const by = u - gauge.was;
        gauge.was = u;
        gauge.mean =
          gauge.mean * keep +
          ((1 - keep) / (turn ? 2 : 1)) * (u * u + turn * by * by);
      }
    },
    at: (point) => between(now, point),
    watch: (id, point) => {
      const known = gauges.get(id);
      if (known?.at[0] === point[0] && known.at[1] === point[1]) {
        return heightOf(known.mean);
      }
      const square = between(mean, point, heightOf) ** 2 / 2;
      gauges.set(id, {
        ...{ at: [point[0], point[1]], was: between(now, point) },
        mean: square,
      });
      return heightOf(square);
    },
    heightAt: (point) => between(mean, point, heightOf),
    paint: (columns, rows, most) => {
      const spots = new Float32Array(columns * rows);
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const value =
            between(now, [
              left + ((column + 0.5) * width) / columns,
              top + ((row + 0.5) * height) / rows,
            ]) / most;
          spots[row * columns + column] = Math.max(-1, Math.min(1, value));
        }
      }
      return spots;
    },
    reset: () => {
      for (const values of [now, before, next, mean]) {
        values.fill(0);
      }
      gauges.clear();
      time = 0;
    },
    hold: () => {
      const all = [now.slice(), before.slice(), mean.slice()] as const;
      return {
        ...{ count, now: all[0], before: all[1], mean: all[2], time },
        at: (point) =>
          [
            between(all[0], point),
            between(all[1], point),
            between(all[2], point),
          ] as const,
        gauges: new Map([...gauges].map(([id, gauge]) => [id, { ...gauge }])),
      };
    },
    takeOver: (held) => {
      if (held.count === count) {
        now.set(held.now);
        before.set(held.before);
        mean.set(held.mean);
      } else {
        for (let i = 0; i < count; i++) {
          [now[i], before[i], mean[i]] = held.at(placeOf(i));
        }
      }
      held.gauges.forEach((gauge, id) => gauges.set(id, { ...gauge }));
      time = held.time;
    },
    get time() {
      return time;
    },
  };
};
