/**
 * A string that was drawn as a line: its first end is swung, waves run along
 * it by u_tt + 2·d·u_t = c²·u_xx, and come back from the other end. A line
 * that isn't straight is a string that was plucked: it starts in that shape.
 */
import type { XY } from "./tank";

/** what its last point is tied to: a wall, nothing, or more of the string */
export const ENDS = ["fixed", "loose", "open"] as const;
export type End = typeof ENDS[number];

export type StringSetup = {
  /** units of the drawing in a second */
  speed: number;
  /** 1/s */
  damping: number;
  /** Hz, and how far in units */
  frequency: number;
  swing: number;
  /** one bump instead of waves without an end */
  once: boolean;
  end: End;
};

const CELLS = 240;

export type HeldString = {
  now: Float64Array;
  speeds: Float64Array;
  turns: number;
};
export type StringWave = {
  set(setup: StringSetup): void;
  tick(seconds: number): void;
  reset(): void;
  hold(): HeldString;
  takeOver(held: HeldString): void;
  /** where all of it is now */
  path(): XY[];
  /** how far it is off its rest there, or null if that isn't beside it */
  at(point: XY): number | null;
  readonly cell: number;
};

export const createString = (
  points: readonly XY[],
  fine = 1,
): StringWave | null => {
  const [from, to] = [points[0], points[points.length - 1]];
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (!(long > 1)) {
    return null;
  }
  const count = Math.round(CELLS * Math.min(2, Math.max(0.5, fine)));
  const cell = long / count;
  const along: XY = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  // up, for a string that goes to the right
  const up: XY = [along[1], -along[0]];
  const split = ([x, y]: XY): XY => {
    const [dx, dy] = [x - from[0], y - from[1]];
    return [dx * along[0] + dy * along[1], dx * up[0] + dy * up[1]];
  };
  const drawn = points.map(split);
  const start = Float64Array.from({ length: count + 1 }, (_, i) => {
    const s = i * cell;
    for (let k = 1; k < drawn.length; k++) {
      const [[a, u], [b, v]] = [drawn[k - 1], drawn[k]];
      if (b > a && s >= a - 1e-9 && s <= b + 1e-9) {
        return u + ((v - u) * (s - a)) / (b - a);
      }
    }
    return 0;
  });
  let setup: StringSetup = {
    ...{ speed: 100, damping: 0, frequency: 0, swing: 0 },
    ...{ once: false, end: "fixed" },
  };
  let now = start.slice();
  let speeds = new Float64Array(count + 1);
  /** turns of the hand so far: it goes on smoothly when it gets quicker */
  let turns = 0;

  const hand = () => {
    const { swing, once } = setup;
    return once
      ? turns < 1
        ? swing * Math.sin(Math.PI * turns) ** 2
        : 0
      : swing * Math.sin(2 * Math.PI * turns);
  };
  const step = (seconds: number) => {
    const { speed, damping, frequency, end } = setup;
    const pull = (speed / cell) ** 2 * seconds;
    const lost = damping * seconds;
    const [last, before] = [now[count], now[count - 1]];
    for (let i = 1; i < count || (i === count && end === "loose"); i++) {
      const next = i === count ? now[i - 1] : now[i + 1];
      speeds[i] =
        (speeds[i] * (1 - lost) + pull * (now[i - 1] + next - 2 * now[i])) /
        (1 + lost);
    }
    for (let i = 1; i < count || (i === count && end === "loose"); i++) {
      now[i] += speeds[i] * seconds;
    }
    turns += frequency * seconds;
    now[0] = hand();
    if (end === "open") {
      // as if it went on: nothing comes back
      const share = (speed * seconds) / cell;
      now[count] =
        before + ((share - 1) / (share + 1)) * (now[count - 1] - last);
    }
  };
  return {
    cell,
    set: (next) => {
      setup = next;
    },
    tick: (seconds) => {
      const steps = Math.max(1, Math.ceil((setup.speed * seconds) / cell));
      for (let i = 0; i < steps; i++) {
        step(seconds / steps);
      }
    },
    hold: () => ({ now: now.slice(), speeds: speeds.slice(), turns }),
    takeOver: (held) => {
      if (held.now.length === count + 1) {
        [now, speeds, turns] = [
          held.now.slice(),
          held.speeds.slice(),
          held.turns,
        ];
      }
    },
    reset: () => {
      now = start.slice();
      speeds = new Float64Array(count + 1);
      turns = 0;
    },
    path: () =>
      Array.from(now, (off, i) => [
        from[0] + along[0] * i * cell + up[0] * off,
        from[1] + along[1] * i * cell + up[1] * off,
      ]),
    at: (point) => {
      const place = split(point)[0] / cell;
      if (place < 0 || place > count) {
        return null;
      }
      const i = Math.min(count - 1, Math.floor(place));
      return now[i] + (now[i + 1] - now[i]) * (place - i);
    },
  };
};
