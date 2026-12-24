/**
 * What gets through slits in a hard wall, to compare the tank with. No
 * approximation as that of Huygens, who takes the water in a slit to move as
 * if there was no wall: how it moves there is solved for, so that the waves
 * on both sides fit together (Rayleigh's integral, by moments).
 */
type XY = readonly [number, number];

/** Bessel's J₀ and Y₀, which waves of a point are made of. */
const reckoned = new Map<number, XY>();
export const bessel = (x: number): XY => {
  const known = reckoned.get(x);
  if (known) {
    return known;
  }
  const count = 600;
  let [j, y] = [0, 0];
  for (let i = 0; i < count; i++) {
    const share = (i + 0.5) / count;
    const at = x * Math.sin(Math.PI * share);
    j += Math.cos(at) / count;
    y += Math.sin(at) / count;
    y -= ((12 / Math.PI) * Math.exp(-x * Math.sinh(6 * share))) / count;
  }
  reckoned.set(x, [j, y]);
  return [j, y];
};

const times = ([a, b]: XY, [c, d]: XY): XY => [a * c - b * d, a * d + b * c];
const over = ([a, b]: XY, [c, d]: XY): XY => {
  const size = c * c + d * d;
  return [(a * c + b * d) / size, (b * c - a * d) / size];
};

/** Of complex numbers; the greatest of a column goes first. */
const solve = (rows: XY[][], given: XY[]): XY[] => {
  const all = rows.map((row, i) => [...row, given[i]]);
  const count = all.length;
  for (let k = 0; k < count; k++) {
    let best = k;
    for (let i = k + 1; i < count; i++) {
      if (Math.hypot(...all[i][k]) > Math.hypot(...all[best][k])) {
        best = i;
      }
    }
    [all[k], all[best]] = [all[best], all[k]];
    for (let i = k + 1; i < count; i++) {
      const by = over(all[i][k], all[k][k]);
      for (let c = k; c <= count; c++) {
        const [x, y] = times(by, all[k][c]);
        all[i][c] = [all[i][c][0] - x, all[i][c][1] - y];
      }
    }
  }
  const found: XY[] = Array.from({ length: count }, () => [0, 0]);
  for (let k = count - 1; k >= 0; k--) {
    let [x, y] = all[k][count];
    for (let c = k + 1; c < count; c++) {
      const [px, py] = times(all[k][c], found[c]);
      [x, y] = [x - px, y - py];
    }
    found[k] = over([x, y], all[k][k]);
  }
  return found;
};

const through = (
  slits: readonly XY[],
  wavelength: number,
  places: readonly XY[],
  /** pieces that a slit is taken in */
  count: number,
): number[] => {
  const k = (2 * Math.PI) / wavelength;
  const pieces = slits.flatMap(([from, to]) =>
    Array.from({ length: count }, (_, i) => {
      const size = (to - from) / count;
      return { at: from + (i + 0.5) * size, size };
    }),
  );
  /** what a piece sends to a place so far away, if it moves by 1 */
  const sent = (away: number, size: number): XY => {
    const [j, y] = away
      ? bessel(k * away)
      : // the mean over the piece itself; Euler's constant is in it
        [1, (2 / Math.PI) * (Math.log((k * size) / 4) + 0.5772156649 - 1)];
    return [(k / 2) * size * j, (k / 2) * size * y];
  };
  const moves = solve(
    pieces.map(({ at }) =>
      pieces.map((other) => sent(Math.abs(at - other.at), other.size)),
    ),
    pieces.map(() => [1, 0]),
  );
  return places.map(([x, y]) => {
    const parts = pieces.map(({ at, size }, i) =>
      times(moves[i], sent(Math.hypot(x, y - at), size)),
    );
    return Math.hypot(
      parts.reduce((sum, [a]) => sum + a, 0),
      parts.reduce((sum, [, b]) => sum + b, 0),
    );
  });
};

/**
 * Straight waves of height 1 come upon a wall along the y axis with `slits`,
 * each from and to. How high they go at places behind it.
 */
export const behind = (
  slits: readonly XY[],
  wavelength: number,
  places: readonly XY[],
): number[] => {
  // at an edge the water is infinitely quick: twice as many pieces are half
  // as far off, which tells where it goes
  const [some, more] = [20, 40].map((count) =>
    through(slits, wavelength, places, count),
  );
  return more.map((height, i) => 2 * height - some[i]);
};
