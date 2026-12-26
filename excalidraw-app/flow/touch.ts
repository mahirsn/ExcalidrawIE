/**
 * Where liquids that flow are, and along what length they touch others: for
 * what goes from one to the other there, as heat. In units of the drawing.
 */
import type { LiquidPlay } from "./liquid";

type Box = readonly [left: number, top: number, right: number, bottom: number];

const METRE = 100;
/** m that two may be apart and still touch: hands draw it */
const NEAR = 0.06;

export const createTouch = (ids: readonly string[], liquid: LiquidPlay) => {
  const { x, y, vx, vy, gone, many, size, cell, kindOf } = liquid;
  const eachOf = (id: string, act: (x: number, y: number) => void) => {
    const own = ids.indexOf(id);
    for (let i = 0; i < many; i++) {
      if (!gone[i] && kindOf(i) === own) {
        act(x[i], y[i]);
      }
    }
  };
  return {
    has: (id: string) => ids.includes(id),
    /** Around all there is of it; null when it has all run away. */
    bounds: (id: string): Box | null => {
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, 0];
      bottom = -Infinity;
      eachOf(id, (a, b) => {
        left = Math.min(left, a);
        top = Math.min(top, b);
        right = Math.max(right, a);
        bottom = Math.max(bottom, b);
      });
      const half = size / 2;
      return right >= left
        ? [
            ...([(left - half) * METRE, (top - half) * METRE] as const),
            ...([(right + half) * METRE, (bottom + half) * METRE] as const),
          ]
        : null;
    },
    isAt: (id: string, [a, b]: readonly [number, number]) => {
      let isThere = false;
      eachOf(id, (px, py) => {
        isThere ||= Math.hypot(px - a / METRE, py - b / METRE) < size;
      });
      return isThere;
    },
    /** m/s, the root of the mean square: so it is stirred by itself. */
    speed: (id: string) => {
      const own = ids.indexOf(id);
      let [count, sum] = [0, 0];
      for (let i = 0; i < many; i++) {
        if (!gone[i] && kindOf(i) === own) {
          count++;
          sum += vx[i] ** 2 + vy[i] ** 2;
        }
      }
      return count ? Math.sqrt(sum / count) : 0;
    },
    /** The length of the sides of a box that it lies against. */
    along: (id: string, box: Box) => {
      const [left, top, right, bottom] = box.map((one) => one / METRE);
      const reach = Math.max(size, NEAR + size / 2);
      const met = new Map<string, number>();
      eachOf(id, (a, b) => {
        const away = [left - a, top - b, a - right, b - bottom];
        const most = Math.max(...away);
        if (most > reach) {
          return;
        }
        const side = away.indexOf(most);
        const [at, from, to] = side % 2 ? [a, left, right] : [b, top, bottom];
        // a piece as long as a cell: a grain alone may miss its place
        const piece = Math.floor((at - from) / cell);
        const long =
          Math.min(to, from + (piece + 1) * cell) -
          Math.max(from, from + piece * cell);
        if (long > 0) {
          met.set(`${side} ${piece}`, long);
        }
      });
      return [...met.values()].reduce((sum, one) => sum + one, 0) * METRE;
    },
    /** The length along which two of them lie against each other. */
    between: (one: string, other: string) => {
      const [a, b] = [ids.indexOf(one), ids.indexOf(other)];
      // 1: the one is there, 2: the other, 3: both are
      const there = new Map<number, number>();
      const WIDE = 100_000;
      for (let i = 0; i < many; i++) {
        const own = gone[i] ? -1 : kindOf(i);
        if (own === a || own === b) {
          const at = Math.floor(y[i] / cell) * WIDE + Math.floor(x[i] / cell);
          there.set(at, (there.get(at) ?? 0) | (own === a ? 1 : 2));
        }
      }
      let faces = 0;
      there.forEach((own, at) => {
        if (own === 3) {
          faces++;
          return;
        }
        for (const next of [at + 1, at + WIDE]) {
          faces +=
            own + (there.get(next) ?? 0) === 3 && there.get(next) !== 3 ? 1 : 0;
        }
      });
      return faces * cell * METRE;
    },
  };
};
export type Touch = ReturnType<typeof createTouch>;
