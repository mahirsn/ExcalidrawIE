/** Grains on their way down and at the bottom, and the color of a liquid. */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import type { Shape, XY } from "../scenes/shapes";
import type { SolutionView } from "./solutions";

/** grains that are seen, however many there are */
const MOST = 90;
/** m/s at which nothing stays at the bottom */
const WHIRLS = 0.4;

/** 0 to 1, always the same for a grain. */
const chance = (i: number, k: number) => {
  const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export const drawSolutions = (
  views: readonly SolutionView[],
  boxOf: (id: string) => ExcalidrawElement | undefined,
  time: number,
  /** those are painted, and tinted, where they are */
  flows: (id: string) => boolean = () => false,
): Shape[] =>
  views.flatMap(({ pool, heaps, falling, tints, speed }): Shape[] => {
    const box = boxOf(pool);
    if (!box) {
      return [];
    }
    const { x, y, width, height } = box;
    const isRound = box.type === "ellipse";
    const seen = flows(pool) ? [] : tints;
    const shapes: Shape[] = seen.map(({ color, share }) =>
      isRound
        ? {
            ...{ kind: "circle", x: x + width / 2, y: y + height / 2 },
            ...{ r: Math.min(width, height) / 2, fill: color },
            opacity: Math.round(75 * share),
          }
        : {
            ...{ kind: "box", x, y, width, height, fill: color },
            opacity: Math.round(75 * share),
          },
    );
    /** where the bottom is there */
    const bottomAt = (px: number) => {
      if (!isRound) {
        return y + height - 2;
      }
      const u = (2 * (px - x)) / width - 1;
      return y + (height / 2) * (1 + Math.sqrt(Math.max(0, 1 - u * u))) - 2;
    };
    const whirl = Math.min(1, speed / WHIRLS);
    let floor = 0;
    for (const { id, area, color } of heaps) {
      if (area <= 0) {
        continue;
      }
      const ground = floor;
      const drop = falling.find((one) => one.id === id);
      // it lies as wide as four times its height, unless the walls are nearer
      const wide = Math.min(
        width * (isRound ? 0.5 : 0.96),
        Math.sqrt(area * 6),
      );
      const high = Math.min(height * 0.9, (1.5 * area) / wide);
      const middle = Math.min(
        x + width - wide / 2 - 2,
        Math.max(x + wide / 2 + 2, drop?.from[0] ?? x + width / 2),
      );
      const lies = (1 - whirl) * (drop ? drop.share : 1);
      if (lies > 0.05 && high > 0.5) {
        const steps = 16;
        const top = Array.from({ length: steps + 1 }, (_, i): XY => {
          const u = (2 * i) / steps - 1;
          const px = middle + (u * wide) / 2;
          return [px, bottomAt(px) - ground - high * lies * (1 - u * u)];
        });
        for (let i = 0; i < steps; i++) {
          const [a, b] = [top[i], top[i + 1]];
          const base = bottomAt(a[0]) - ground;
          const up = Math.max(1, base - Math.min(a[1], b[1]));
          shapes.push({
            ...{ kind: "box", x: a[0], y: base - up },
            ...{ width: b[0] - a[0] + 0.5, height: up, fill: color },
          });
        }
        shapes.push({
          ...{ kind: "line", points: top, stroke: "#868e96", thick: 1 },
        });
      }
      const count = Math.min(MOST, Math.ceil(4 + Math.sqrt(area) * 0.9));
      for (let i = 0; i < count; i++) {
        const [a, b] = [chance(i, 1), chance(i, 2)];
        const spread = middle + (a - 0.5) * wide * 0.9;
        const u = (2 * (spread - middle)) / wide;
        const rest: XY = [
          spread,
          bottomAt(spread) - ground - high * lies * (1 - u * u) * b - 1,
        ];
        const turn = time * (1 + 2 * b) * (0.5 + speed) + 6.28 * a;
        const stirred: XY = [
          x + width * (0.5 + 0.42 * Math.cos(turn) * (isRound ? 0.7 : 1)),
          y + height * (0.5 + 0.38 * Math.sin(turn) * (0.4 + 0.6 * b)),
        ];
        // each begins to fall at a time of its own
        const fallen = drop
          ? Math.min(1, Math.max(0, drop.share * 1.6 - b * 0.6)) ** 2
          : 1;
        const from: XY = drop
          ? [drop.from[0] + (a - 0.5) * 30, drop.from[1] + (b - 0.5) * 20]
          : rest;
        const at = [0, 1].map(
          (k) =>
            (from[k] + (rest[k] - from[k]) * fallen) * (1 - whirl) +
            stirred[k] * whirl,
        );
        shapes.push({
          ...{ kind: "circle", x: at[0], y: at[1], r: 1.6 + b },
          ...{ fill: color, stroke: "#868e96", thick: 0.75 },
        });
      }
      floor += high * lies * 0.5;
    }
    return shapes;
  });
