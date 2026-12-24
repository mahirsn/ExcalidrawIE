/**
 * The electric field of point charges, in the plane they are drawn on: how
 * strong it is, its potential, its lines, and the lines of equal potential.
 * Places in m, y downwards, charges in µC.
 */
export type XY = readonly [number, number];
export type Charge = { readonly at: XY; readonly charge: number };
/** m */
export type Region = {
  readonly from: XY;
  readonly to: XY;
};

/** N·m²/C², for charges in µC */
const COULOMB = 8.9875517923e9 * 1e-6;
/** m: as near as the forces between charges are reckoned, see mutual.ts */
const NEAREST = 0.05;

/** V/m */
export const fieldAt = (
  charges: readonly Charge[],
  [x, y]: XY,
): [number, number] => {
  let [ex, ey] = [0, 0];
  for (const { at, charge } of charges) {
    const [dx, dy] = [x - at[0], y - at[1]];
    const far = Math.max(NEAREST, Math.hypot(dx, dy));
    const share = (COULOMB * charge) / far ** 3;
    ex += share * dx;
    ey += share * dy;
  }
  return [ex, ey];
};

/** V, none infinitely far away */
export const potentialAt = (charges: readonly Charge[], [x, y]: XY) =>
  charges.reduce(
    (sum, { at, charge }) =>
      sum +
      (COULOMB * charge) / Math.max(NEAREST, Math.hypot(x - at[0], y - at[1])),
    0,
  );

/** lines that leave the strongest charge; others have their share of them */
const MOST = 16;
/** of all lines together */
const LINES = 120;
const POINTS = 400;

/**
 * Lines that go as the field does: out of what is positive, into what is
 * negative. As many begin at each as it has of the charge.
 */
export const fieldLines = (
  charges: readonly Charge[],
  { from, to }: Region,
  /** m between two points of a line */
  step: number,
) => {
  const all = charges.filter(({ charge }) => charge);
  const strongest = Math.max(0, ...all.map(({ charge }) => Math.abs(charge)));
  const lines: XY[][] = [];
  if (!strongest) {
    return lines;
  }
  const begin = 1.5 * step;
  /** at each charge, the directions from which lines came to it */
  const came = new Map<Charge, number[]>(all.map((one) => [one, []]));
  const margin = 0.5 * Math.hypot(to[0] - from[0], to[1] - from[1]);
  const follow = (one: Charge, angle: number) => {
    const sign = Math.sign(one.charge);
    let at: XY = [
      one.at[0] + begin * Math.cos(angle),
      one.at[1] + begin * Math.sin(angle),
    ];
    const line: XY[] = [one.at, at];
    const way = (place: XY): XY | null => {
      const [ex, ey] = fieldAt(all, place);
      const strong = Math.hypot(ex, ey);
      return strong > 1e-9
        ? [(sign * ex) / strong, (sign * ey) / strong]
        : null;
    };
    for (let i = 0; i < POINTS; i++) {
      const first = way(at);
      const half =
        first &&
        way([at[0] + (step / 2) * first[0], at[1] + (step / 2) * first[1]]);
      if (!half) {
        break;
      }
      const next: XY = [at[0] + step * half[0], at[1] + step * half[1]];
      at = next;
      const met = all.find(
        (other) =>
          other.charge * sign < 0 &&
          Math.hypot(next[0] - other.at[0], next[1] - other.at[1]) < begin,
      );
      if (met) {
        came.get(met)!.push(Math.atan2(at[1] - met.at[1], at[0] - met.at[0]));
        line.push(met.at);
        break;
      }
      line.push(at);
      // it may come back, but not from very far
      if (
        at[0] < from[0] - margin ||
        at[0] > to[0] + margin ||
        at[1] < from[1] - margin ||
        at[1] > to[1] + margin
      ) {
        break;
      }
    }
    lines.push(sign > 0 ? line : line.reverse());
  };
  const share = Math.min(
    MOST,
    (LINES * strongest) /
      all.reduce((sum, { charge }) => sum + Math.abs(charge), 0),
  );
  const sum = all.reduce((total, { charge }) => total + charge, 0);
  // from the kind there is more of: its lines reach all of the others
  const first = sum < 0 ? -1 : 1;
  for (const kind of [first, -first]) {
    for (const one of all) {
      if (one.charge * kind < 0) {
        continue;
      }
      const count = Math.max(
        1,
        Math.round((share * Math.abs(one.charge)) / strongest),
      );
      const there = came.get(one)!;
      const wide = (2 * Math.PI) / count;
      for (let i = 0; i < count; i++) {
        const angle = (i + 0.5) * wide;
        // where one came in already, no other begins
        const isTaken = there.some((other) => {
          const apart = Math.abs(other - angle) % (2 * Math.PI);
          return Math.min(apart, 2 * Math.PI - apart) < wide / 2;
        });
        if (there.length < count && !isTaken) {
          follow(one, angle);
        }
      }
    }
  }
  return lines;
};

/** Pieces of the lines on which the potential is one of `levels`. */
export const equalPotential = (
  charges: readonly Charge[],
  { from, to }: Region,
  levels: readonly number[],
  /** m */
  cell: number,
) => {
  const columns = Math.max(1, Math.ceil((to[0] - from[0]) / cell));
  const rows = Math.max(1, Math.ceil((to[1] - from[1]) / cell));
  const placeOf = (column: number, row: number): XY => [
    from[0] + ((to[0] - from[0]) * column) / columns,
    from[1] + ((to[1] - from[1]) * row) / rows,
  ];
  const values = new Float64Array((columns + 1) * (rows + 1));
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      values[row * (columns + 1) + column] = potentialAt(
        charges,
        placeOf(column, row),
      );
    }
  }
  const pieces: { level: number; from: XY; to: XY }[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      // two triangles: in them a line has only one way to go
      const corners = [
        [column, row],
        [column + 1, row],
        [column + 1, row + 1],
        [column, row + 1],
      ] as const;
      for (const three of [
        [0, 1, 2],
        [0, 2, 3],
      ]) {
        const spots = three.map((i) => {
          const [c, r] = corners[i];
          return { at: placeOf(c, r), value: values[r * (columns + 1) + c] };
        });
        for (const level of levels) {
          const cuts: XY[] = [];
          for (let i = 0; i < 3; i++) {
            const [a, b] = [spots[i], spots[(i + 1) % 3]];
            const [isLow, isNextLow] = [a.value < level, b.value < level];
            if (isLow !== isNextLow) {
              const t = (level - a.value) / (b.value - a.value);
              cuts.push([
                a.at[0] + t * (b.at[0] - a.at[0]),
                a.at[1] + t * (b.at[1] - a.at[1]),
              ]);
            }
          }
          if (cuts.length === 2) {
            pieces.push({ level, from: cuts[0], to: cuts[1] });
          }
        }
      }
    }
  }
  return pieces;
};
