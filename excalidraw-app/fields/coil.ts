/**
 * A coil that is seen from its side: rings on one axis, which lies in the
 * page. What goes through it of the field of magnets, and the field it makes
 * itself. In m, y downwards, T, Wb and A.
 */
import type { Pole } from "./magnets";

type XY = readonly [number, number];

/** μ₀ in N/A² */
export const MU = 4e-7 * Math.PI;
/** m: nearer to its wire than this, the field grows no more */
const NEAREST = 0.05;
/**
 * Rings that stand for all turns: where they are along it, and which share of
 * the turns each has. By Gauss, so that five do as well as many.
 */
const RINGS = [
  [0.046910077030668, 0.1184634425280945],
  [0.2307653449471584, 0.2393143352496832],
  [0.5, 0.2844444444444444],
  [0.7692346550528415, 0.2393143352496832],
  [0.9530899229693319, 0.1184634425280945],
] as const;
/** points of a ring */
const POINTS = 48;

export type Coil = {
  /** middles of its rings */
  rings: readonly XY[];
  /** along its axis: a current that flows this way in it makes a field so */
  axis: XY;
  radius: number;
};
/** With what flows: ampere-turns of all of it. */
export type LiveCoil = Coil & { flow: number };

export const coilOf = ([a, b]: readonly [XY, XY], radius: number): Coil => {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return {
    rings: RINGS.map(
      ([at]): XY => [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at],
    ),
    axis: [(b[0] - a[0]) / long, (b[1] - a[1]) / long],
    radius,
  };
};

/** Where a place is, seen from the middle of a ring: along and aside. */
const seen = ([x, y]: XY, [cx, cy]: XY, [ux, uy]: XY) => {
  const [dx, dy] = [x - cx, y - cy];
  return [dx * ux + dy * uy, dy * ux - dx * uy] as const;
};

/**
 * How much of what comes out of a point goes through a ring: the solid angle
 * it is seen under, over all there is. The way round it is gone once, with
 * the angle each piece has around the foot of the point.
 */
export const shareThrough = (along: number, aside: number, radius: number) => {
  const [z, off] = [Math.abs(along), Math.abs(aside)];
  let sum = 0;
  for (let i = 0; i < POINTS; i++) {
    const cos = Math.cos((2 * Math.PI * (i + 0.5)) / POINTS);
    const near = radius ** 2 + off ** 2 + 2 * radius * off * cos;
    sum +=
      ((radius ** 2 + radius * off * cos) / near) *
      (1 - z / Math.sqrt(z ** 2 + near));
  }
  return sum / (2 * POINTS);
};

/** Wb through one turn, on average of all: two poles make a magnet. */
export const fluxThrough = (
  { rings, axis, radius }: Coil,
  poles: readonly Pole[],
) => {
  let all = 0;
  rings.forEach((ring, k) => {
    let sum = 0;
    for (let i = 0; i < poles.length; i += 2) {
      const [north, south] = [poles[i], poles[i + 1]];
      const [a, asideA] = seen(north.at, ring, axis);
      const [b, asideB] = seen(south.at, ring, axis);
      // from where it is, the field goes away on both sides
      sum -=
        MU *
        north.strength *
        (Math.sign(a) * shareThrough(a, asideA, radius) -
          Math.sign(b) * shareThrough(b, asideB, radius));
      // within a magnet that is in the ring, it all goes back to the north
      const [fromA, fromB] = [a > 0, b > 0];
      if (fromA !== fromB) {
        const through = asideB + ((asideA - asideB) * b) / (b - a);
        if (Math.abs(through) < radius) {
          sum += MU * north.strength * Math.sign(a - b);
        }
      }
    }
    all += RINGS[k][1] * sum;
  });
  return all;
};

/** Both complete elliptic integrals, by the mean of Gauss. */
const elliptic = (m: number) => {
  let [a, b, power] = [1, Math.sqrt(1 - m), 0.5];
  let sum = power * m;
  for (let i = 0; i < 10 && Math.abs(a - b) > 1e-13; i++) {
    const c = (a - b) / 2;
    [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
    power *= 2;
    sum += power * c * c;
  }
  const k = Math.PI / (2 * a);
  return [k, k * (1 - sum)] as const;
};

/** T at a place, by what flows in a coil. */
export const coilAt = (
  { rings, axis, radius, flow }: LiveCoil,
  at: XY,
): [number, number] => {
  let [along, across] = [0, 0];
  if (!flow) {
    return [0, 0];
  }
  rings.forEach((ring, i) => {
    const [z, aside] = seen(at, ring, axis);
    const off = Math.abs(aside);
    const near = Math.max(NEAREST ** 2, (radius - off) ** 2 + z ** 2);
    const far = (radius + off) ** 2 + z ** 2;
    const [k, e] = elliptic(Math.min(1 - 1e-9, (4 * radius * off) / far));
    const share = (MU * flow * RINGS[i][1]) / (2 * Math.PI * Math.sqrt(far));
    along += share * (k + ((radius ** 2 - off ** 2 - z ** 2) / near) * e);
    if (off > 1e-6) {
      across +=
        ((share * z) / aside) *
        (((radius ** 2 + off ** 2 + z ** 2) / near) * e - k);
    }
  });
  const [ux, uy] = axis;
  return [along * ux - across * uy, along * uy + across * ux];
};

/**
 * H of a coil of so many turns, by Wheeler: right within a hundredth for
 * those that are longer than 0.8 of their radius.
 */
export const inductanceOf = (turns: number, radius: number, long: number) =>
  (MU * turns ** 2 * Math.PI * radius ** 2) / (long + 0.9 * radius);
