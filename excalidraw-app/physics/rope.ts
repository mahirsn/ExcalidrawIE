/**
 * A rope as it lies and hangs: always as long as it was drawn, straight when
 * it is pulled, hanging down when it isn't, and falling where nothing holds
 * it. In metres, y down.
 *
 * It has no mass: what it does to the bodies on it is up to a joint of the
 * engine. So it lies on things, but doesn't press on them, and what hangs on
 * it isn't turned aside by an edge that it lies on.
 */
export type Spot = readonly [x: number, y: number];

/** a piece is as long as this, in metres, unless there would be too many */
const PIECE = 0.12;
const FEWEST = 6;
const MOST = 40;
/** how often each piece is put right in one step */
const ROUNDS = 6;
/** what the air takes of its speed in a second */
const AIR = 1.2;
/** what is left of its speed along something that it lies on, in a step */
const SLIDES = 0.98;
/** it looks for things in its way once in so many steps */
const LOOKS = 4;
/** pulled over an edge by more than this, it goes through */
const STRETCHED = 1.01;

/** from this share of its length on it is drawn straight, wholly at 1 */
const TAUT = 0.995;

const far = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lengthOf = (path: readonly Spot[]) =>
  path.reduce((sum, spot, i) => (i ? sum + far(spot, path[i - 1]) : 0), 0);

/** The place on a way, as a share of its length. */
export const spotAt = (path: readonly Spot[], share: number): Spot => {
  let left = share * lengthOf(path);
  for (let i = 1; i < path.length; i++) {
    const long = far(path[i - 1], path[i]);
    if (left <= long && long > 0) {
      const part = left / long;
      const [[ax, ay], [bx, by]] = [path[i - 1], path[i]];
      return [ax + part * (bx - ax), ay + part * (by - ay)];
    }
    left -= long;
  }
  return path[path.length - 1];
};

export type Hold = { share: number; at: () => Spot };
/** Where the way from one place to another is first stopped, and by what side. */
export type Stops = (from: Spot, to: Spot) => { at: Spot; side: Spot } | null;

export const createRope = (
  path: readonly Spot[],
  holds: readonly Hold[],
  stops: Stops,
) => {
  const long = lengthOf(path);
  const pieces = Math.min(MOST, Math.max(FEWEST, Math.round(long / PIECE)));
  const piece = long / pieces;
  const now = Array.from(
    { length: pieces + 1 },
    (_, i) => [...spotAt(path, i / pieces)] as [number, number],
  );
  // none stands upright by itself: a push of a mm in a second tells it where
  const before = now.map(([x, y], i): [number, number] => [
    x + 1e-6 * Math.sin(2.4 * i),
    y,
  ]);
  const seen = now.map(([x, y]): [number, number] => [x, y]);
  const held = new Map(
    holds.map(({ share, at }) => [Math.round(share * pieces), at]),
  );
  let count = 0;

  const hold = () =>
    held.forEach((at, i) => {
      const [x, y] = at();
      [now[i][0], now[i][1]] = [x, y];
      [before[i][0], before[i][1]] = [x, y];
    });

  const ends = [...held.keys()].sort((a, b) => a - b);
  /** What is pulled between two that hold it has no belly left. */
  const straighten = () =>
    ends.slice(1).forEach((last, k) => {
      const first = ends[k];
      const [a, b] = [now[first], now[last]];
      const pulled = far(a, b) / ((last - first) * piece);
      const share = Math.min(1, (pulled - TAUT) / (0.999 - TAUT));
      for (let i = first + 1; share > 0 && i < last; i++) {
        const part = (i - first) / (last - first);
        for (const n of [0, 1] as const) {
          now[i][n] += share * (a[n] + part * (b[n] - a[n]) - now[i][n]);
        }
      }
    });

  const lie = () => {
    const isPulled = lengthOf(now) > STRETCHED * long;
    now.forEach((spot, i) => {
      const hit = held.has(i) || isPulled ? null : stops(seen[i], [...spot]);
      if (hit) {
        const [nx, ny] = hit.side;
        const [vx, vy] = [spot[0] - before[i][0], spot[1] - before[i][1]];
        const into = vx * nx + vy * ny;
        // a little above it, so that it is stopped again next time
        spot[0] = hit.at[0] + nx * 0.01;
        spot[1] = hit.at[1] + ny * 0.01;
        before[i][0] = spot[0] - (vx - into * nx) * SLIDES;
        before[i][1] = spot[1] - (vy - into * ny) * SLIDES;
      }
      [seen[i][0], seen[i][1]] = spot;
    });
  };

  const all = [now, before, seen];
  return {
    path: (): readonly Spot[] => now,
    hold: () => all.map((spots) => spots.map(([x, y]): Spot => [x, y])),
    /** Goes on as another that was as long. */
    takeOver: (was: readonly (readonly Spot[])[]) => {
      if (was[0].length === now.length) {
        all.forEach((spots, k) =>
          spots.forEach((spot, i) => ([spot[0], spot[1]] = was[k][i])),
        );
      }
    },
    step: (time: number, gravity: number) => {
      const left = Math.exp(-AIR * time);
      now.forEach((spot, i) => {
        const [x, y] = spot;
        spot[0] += (x - before[i][0]) * left;
        spot[1] += (y - before[i][1]) * left + gravity * time * time;
        [before[i][0], before[i][1]] = [x, y];
      });
      hold();
      for (let round = 0; round < ROUNDS; round++) {
        for (let k = 0; k < pieces; k++) {
          // from both ends in turn, so that neither is favoured
          const i = round % 2 ? pieces - 1 - k : k;
          const [a, b] = [now[i], now[i + 1]];
          const [isA, isB] = [held.has(i), held.has(i + 1)];
          const away = far(a, b);
          if ((isA && isB) || !away) {
            continue;
          }
          const off = (away - piece) / away / (isA || isB ? 1 : 2);
          const [dx, dy] = [(b[0] - a[0]) * off, (b[1] - a[1]) * off];
          if (!isA) {
            a[0] += dx;
            a[1] += dy;
          }
          if (!isB) {
            b[0] -= dx;
            b[1] -= dy;
          }
        }
      }
      straighten();
      if (++count % LOOKS === 0) {
        lie();
      }
    },
  };
};
export type Rope = ReturnType<typeof createRope>;
