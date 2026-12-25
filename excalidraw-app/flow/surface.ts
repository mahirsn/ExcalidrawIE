/** The outlines of liquids that flow, from the grains they are made of. */
import type { LiquidPlay, XY } from "./liquid";

/** of the size of a grain: a calm surface is straight, not nearly so */
const SMOOTH = 0.35;

/** Without the points that lie nearly on the line between others. */
const straightened = (points: readonly XY[], miss: number): XY[] => {
  const kept = new Uint8Array(points.length);
  kept[0] = kept[points.length - 1] = 1;
  const open: [number, number][] = [[0, points.length - 1]];
  while (open.length) {
    const [from, to] = open.pop()!;
    const [ax, ay] = points[from];
    const [bx, by] = points[to];
    const long = Math.hypot(bx - ax, by - ay);
    let [worst, at] = [miss, -1];
    for (let i = from + 1; i < to; i++) {
      const [x, y] = points[i];
      const away =
        long > 1e-9
          ? Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / long
          : Math.hypot(x - ax, y - ay);
      if (away > worst) {
        [worst, at] = [away, i];
      }
    }
    if (at >= 0) {
      kept[at] = 1;
      open.push([from, at], [at, to]);
    }
  }
  return points.filter((_, i) => kept[i]);
};

/** As it is all around: from its first point to the farthest, and back. */
const evened = (points: readonly XY[], miss: number): XY[] => {
  const away = points.map(([x, y]) =>
    Math.hypot(x - points[0][0], y - points[0][1]),
  );
  const far = away.indexOf(Math.max(...away));
  return [
    ...straightened(points.slice(0, far + 1), miss).slice(0, -1),
    ...straightened([...points.slice(far), points[0]], miss).slice(0, -1),
  ];
};

/**
 * Around all where the field is more than a half. Each edge between two nodes
 * is met once by a line that goes on into the next square.
 */
const outlinesOf = (
  field: Float64Array,
  columns: number,
  rows: number,
  place: (column: number, row: number) => XY,
): XY[][] => {
  const next = new Map<number, number>();
  const spots = new Map<number, XY>();
  // edges: twice the node they begin at, and one more if they go down
  const spot = (a: number, isDown: boolean) => {
    const key = 2 * a + (isDown ? 1 : 0);
    if (!spots.has(key)) {
      const b = isDown ? a + columns : a + 1;
      const part = (0.5 - field[a]) / (field[b] - field[a]);
      const [column, row] = [a % columns, Math.floor(a / columns)];
      spots.set(
        key,
        place(column + (isDown ? 0 : part), row + (isDown ? part : 0)),
      );
    }
    return key;
  };
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const a = row * columns + column;
      const [ul, ur, dr, dl] = [a, a + 1, a + columns + 1, a + columns].map(
        (one) => field[one] > 0.5,
      );
      const kind = (ul ? 1 : 0) + (ur ? 2 : 0) + (dr ? 4 : 0) + (dl ? 8 : 0);
      if (!kind || kind === 15) {
        continue;
      }
      const up = () => spot(a, false);
      const right = () => spot(a + 1, true);
      const down = () => spot(a + columns, false);
      const left = () => spot(a, true);
      // what is in lies to the right of the way: clockwise on the screen
      const ways: [() => number, () => number][] = (
        {
          1: [[up, left]],
          2: [[right, up]],
          3: [[right, left]],
          4: [[down, right]],
          5: [
            [up, left],
            [down, right],
          ],
          6: [[down, up]],
          7: [[down, left]],
          8: [[left, down]],
          9: [[up, down]],
          10: [
            [right, up],
            [left, down],
          ],
          11: [[right, down]],
          12: [[left, right]],
          13: [[up, right]],
          14: [[left, up]],
        } as Record<number, [() => number, () => number][]>
      )[kind];
      for (const [from, to] of ways) {
        next.set(from(), to());
      }
    }
  }
  const all: XY[][] = [];
  while (next.size) {
    const first: number = next.keys().next().value!;
    const points: XY[] = [];
    let at: number | undefined = first;
    while (at !== undefined && next.has(at)) {
      points.push(spots.get(at)!);
      const to: number = next.get(at)!;
      next.delete(at);
      at = to;
    }
    if (points.length > 3) {
      all.push(points);
    }
  }
  return all;
};

export type Surface = { of: number; outlines: XY[][] };

export const surfacesOf = (liquid: LiquidPlay): Surface[] => {
  const { x, y, gone, many, size, kinds, taken } = liquid;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < many; i++) {
    if (!gone[i]) {
      left = Math.min(left, x[i]);
      top = Math.min(top, y[i]);
      right = Math.max(right, x[i]);
      bottom = Math.max(bottom, y[i]);
    }
  }
  if (!(right >= left)) {
    return [];
  }
  const [startX, startY] = [left - 3 * size, top - 3 * size];
  const columns = Math.ceil((right - left) / size) + 7;
  const rows = Math.ceil((bottom - top) / size) + 7;
  const fields = Array.from(
    { length: kinds },
    () => new Float64Array(columns * rows),
  );
  // each is spread over two sizes to all sides: together they are one
  const part = taken / size / size / 4;
  for (let i = 0; i < many; i++) {
    if (gone[i]) {
      continue;
    }
    const a = (x[i] - startX) / size;
    const b = (y[i] - startY) / size;
    const [column, row] = [Math.floor(a), Math.floor(b)];
    let volume = 0;
    for (let k = 0; k < kinds; k++) {
      volume += liquid.shareOf(i, k);
    }
    for (let down = -1; down <= 2; down++) {
      for (let along = -1; along <= 2; along++) {
        const weight =
          (1 - Math.abs(column + along - a) / 2) *
          (1 - Math.abs(row + down - b) / 2);
        const at = (row + down) * columns + column + along;
        for (let k = 0; k < kinds; k++) {
          fields[k][at] += (part * weight * liquid.shareOf(i, k)) / volume;
        }
      }
    }
  }
  const whole = new Float64Array(columns * rows);
  for (const field of fields) {
    for (let at = 0; at < whole.length; at++) {
      whole[at] += field[at];
    }
  }
  const place = (column: number, row: number): XY => [
    startX + column * size,
    startY + row * size,
  ];
  return [whole, ...fields.slice(1)].map((field, of) => ({
    of,
    outlines: outlinesOf(field, columns, rows, place).map((points) =>
      evened(points, SMOOTH * size),
    ),
  }));
};
