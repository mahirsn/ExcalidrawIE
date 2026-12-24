/**
 * Magnets, and straight wires that go through the page. A magnet has two
 * poles, five sixths of its length apart as those of a bar have, whose field
 * goes by the inverse square. A wire is infinitely long; its field goes round
 * it. All in the plane of the page: m, y downwards, T, A and A·m.
 */
import { coilAt } from "./coil";

import type { LiveCoil } from "./coil";

type XY = readonly [number, number];

/** μ₀/4π in N/A² */
const SHARE = 1e-7;
/** m: nearer than this, they count as if they were so far apart */
const NEAREST = 0.05;
const APART = 5 / 6;

/** `of`: which thing it belongs to; those of one do nothing to each other */
export type Pole = { of: number; at: XY; strength: number };
export type Wire = {
  of: number;
  at: XY;
  /** A out of the page */
  current: number;
  /** m of it that others push */
  long: number;
};
export type Magnets = {
  poles: readonly Pole[];
  wires: readonly Wire[];
  /** that stay where they are, whatever pushes them */
  coils?: readonly LiveCoil[];
};
export type Push = { of: number; at: XY; force: XY };

/** Half of the way from the south end to the north one, of a shape. */
export const halfOf = (corners: readonly XY[], radius: number | null): XY => {
  const between = (a: XY, b: XY): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const long = ([x, y]: XY) => Math.hypot(x, y);
  if (radius !== null || corners.length < 4) {
    return [radius ?? 0, 0];
  }
  const count = corners.length;
  const isBox =
    count === 4 &&
    Math.abs(long(corners[0]) - long(corners[1])) < 0.01 * long(corners[0]);
  // of a box the middles of its sides, of a rhombus its corners, and of an
  // ellipse what lies between the two next to its end
  const [right, up] = isBox
    ? [between(corners[1], corners[2]), between(corners[0], corners[1])]
    : count === 4
    ? [corners[1], corners[0]]
    : count === 8
    ? [between(corners[0], corners[7]), between(corners[5], corners[6])]
    : [corners[0], corners[0]];
  return long(up) > 1.01 * long(right) ? up : right;
};

/** The poles of a magnet of so many A·m²; `half` in m. */
export const polesOf = (
  of: number,
  [x, y]: XY,
  half: XY,
  moment: number,
): Pole[] => {
  const [dx, dy] = [half[0] * APART, half[1] * APART];
  const strength = moment / (2 * Math.hypot(dx, dy) || 1);
  return [
    { of, at: [x + dx, y + dy], strength },
    { of, at: [x - dx, y - dy], strength: -strength },
  ];
};

/** T at a place, without what `except` makes. */
export const magneticAt = (
  { poles, wires, coils = [] }: Magnets,
  [x, y]: XY,
  except = -1,
): [number, number] => {
  let [bx, by] = [0, 0];
  for (const { of, at, strength } of poles) {
    if (of !== except) {
      const [dx, dy] = [x - at[0], y - at[1]];
      const far = Math.max(NEAREST, Math.hypot(dx, dy));
      bx += (SHARE * strength * dx) / far ** 3;
      by += (SHARE * strength * dy) / far ** 3;
    }
  }
  for (const { of, at, current } of wires) {
    if (of !== except) {
      const [dx, dy] = [x - at[0], y - at[1]];
      const far = Math.max(NEAREST, Math.hypot(dx, dy));
      // seen on the page, it goes round against the clock
      bx += (2 * SHARE * current * dy) / far ** 2;
      by -= (2 * SHARE * current * dx) / far ** 2;
    }
  }
  for (const coil of coils) {
    const [cx, cy] = coilAt(coil, [x, y]);
    bx += cx;
    by += cy;
  }
  return [bx, by];
};

/** N on a wire that lies in a field. */
export const onWire = (
  { current, long }: Pick<Wire, "current" | "long">,
  [bx, by]: XY,
): XY => [current * long * by, -current * long * bx];

/**
 * What they do to each other: on each pole and on each wire. A pole and a
 * wire push each other with what the whole wire does; two wires with what
 * the shorter one of them feels.
 */
export const pushes = ({ poles, wires }: Magnets): Push[] => {
  const found = [...poles, ...wires].map(({ of, at }) => ({
    ...{ of, at },
    force: [0, 0] as [number, number],
  }));
  const push = (i: number, k: number, fx: number, fy: number) => {
    found[i].force[0] += fx;
    found[i].force[1] += fy;
    found[k].force[0] -= fx;
    found[k].force[1] -= fy;
  };
  const only = (one: Partial<Magnets>) => ({ poles: [], wires: [], ...one });
  poles.forEach((pole, i) => {
    for (let k = i + 1; k < poles.length; k++) {
      if (poles[k].of !== pole.of) {
        const [bx, by] = magneticAt(only({ poles: [poles[k]] }), pole.at);
        push(i, k, pole.strength * bx, pole.strength * by);
      }
    }
    wires.forEach((wire, k) => {
      if (wire.of !== pole.of) {
        const [bx, by] = magneticAt(only({ wires: [wire] }), pole.at);
        push(i, poles.length + k, pole.strength * bx, pole.strength * by);
      }
    });
  });
  wires.forEach((wire, i) => {
    for (let k = i + 1; k < wires.length; k++) {
      const field = magneticAt(only({ wires: [wires[k]] }), wire.at);
      const long = Math.min(wire.long, wires[k].long);
      push(
        poles.length + i,
        poles.length + k,
        ...onWire({ current: wire.current, long }, field),
      );
    }
  });
  return found;
};

/**
 * J that a magnet has in its place among others: half of what is between two
 * that move. Things from `moving` on stay where they are.
 */
export const storedIn = (poles: readonly Pole[], of: number, moving: number) =>
  poles
    .filter((pole) => pole.of === of)
    .reduce(
      (sum, one) =>
        sum +
        poles
          .filter((pole) => pole.of !== of)
          .reduce(
            (part, { of: other, at, strength }) =>
              part +
              (SHARE * one.strength * strength * (other < moving ? 0.5 : 1)) /
                Math.max(
                  NEAREST,
                  Math.hypot(at[0] - one.at[0], at[1] - one.at[1]),
                ),
            0,
          ),
      0,
    );
