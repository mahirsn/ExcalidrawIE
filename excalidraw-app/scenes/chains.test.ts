/**
 * The first six acceptance tests: things that hand their energy on, swing and
 * bounce. How far off a number may be was fixed before it was measured, and
 * is told at each. A step is 1/120 s.
 */
import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { measure } from "./measure";
import { TICK } from "./player";

const G = 9.81;
const seconds = (time: number) => Math.round(time / TICK);
const make = (
  type: string,
  id: string,
  [x, y, width, height]: number[],
  physics: {},
  more: {} = {},
) =>
  ({
    ...{ id, type, x, y, width, height, angle: 0, isDeleted: false },
    ...{ locked: false, groupIds: [], frameId: "f", version: 1 },
    customData: { physics },
    ...more,
  } as unknown as ExcalidrawElement);
const line = (id: string, points: number[][], physics = {}) => {
  const [[x, y]] = points;
  return make("line", id, [x, y, 0, 0], physics, {
    points: points.map((point) => [point[0] - x, point[1] - y]),
  });
};
const ball = (id: string, x: number, y: number, r: number, physics = {}) =>
  make("ellipse", id, [x - r, y - r, 2 * r, 2 * r], physics);
const stays = { behaves: "stays" };
/** a rod whose other end is fixed in the air */
const hangs = { behaves: "rod" };

describe("things one after the other", () => {
  it("01: a ball gives its energy to one that hangs, and that rises as high", () => {
    const still = { friction: 0, bounce: 1, mass: 1 };
    const { samples, energy, worstGap } = measure(
      [
        // 0.80 m down a slope that ends level
        line(
          "slope",
          [
            [0, 0],
            [200, 80],
            [320, 80],
          ],
          { ...stays, friction: 0, bounce: 0 },
        ),
        ball("a", 10, -10, 12, { ...still, bounce: 0 }),
        ball("b", 340, 68, 12, still),
        line(
          "rod",
          [
            [340, -332],
            [340, 68],
          ],
          hangs,
        ),
      ],
      { steps: seconds(3), every: 1 },
    )!;
    const of = (id: string) =>
      samples.map(({ bodies }) => bodies.find((body) => body.id === id)!);
    const [a, b] = [of("a"), of("b")];
    const arrives = Math.max(...a.map(({ speed }) => speed));
    const fell = (68 - a[0].y) / 100;
    // the corner in the slope takes some: at most what is across the level
    expect(arrives / Math.sqrt(2 * G * fell)).toBeGreaterThan(0.9);
    expect(arrives / Math.sqrt(2 * G * fell)).toBeLessThan(1.01);
    // 3 %: a ball that hangs weighs what it is told to, and none is lost
    const level = a[a.findIndex(({ x }) => x > 300)].speed;
    const rises = (b[0].y - Math.min(...b.map(({ y }) => y))) / 100;
    expect(Math.abs(rises / (level ** 2 / (2 * G)) - 1)).toBeLessThan(0.03);
    // nothing comes from nowhere: 1 % of what it had, counted from the start
    expect(energy.most - energy.start).toBeLessThan(0.01 * G * fell);
    expect(worstGap).toBeLessThan(0.005);
  });

  it("02: fifteen dominoes fall in their order, and all of them", () => {
    const count = 15;
    const { samples, sound } = measure(
      [
        line(
          "floor",
          [
            [-200, 200],
            [900, 200],
          ],
          { ...stays, friction: 0.6 },
        ),
        ...Array.from({ length: count }, (_, i) =>
          make("rectangle", `d${i}`, [i * 36, 120, 12, 80], {
            // as thin as that it would be a floor
            ...{ behaves: "moves", mass: 0.5, friction: 0.4, bounce: 0 },
          }),
        ),
        ball("push", -40, 135, 12, { mass: 0.5, speedX: 2.5, gravity: 0 }),
      ],
      { steps: seconds(5), every: 1 },
    )!;
    const falls = Array.from({ length: count }, (_, i) =>
      samples.findIndex(
        ({ bodies }) =>
          Math.abs(bodies.find(({ id }) => id === `d${i}`)!.angle) > 20,
      ),
    );
    expect(sound).toBe(true);
    expect(falls.every((step, i) => step > (falls[i - 1] ?? 0))).toBe(true);
    // it goes on evenly once it is under way: the last ones within a third
    const gaps = falls.slice(8).map((step, i) => step - falls[7 + i]);
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThan(1.34);
    const [last] = samples.slice(-1);
    expect(last.bodies.every(({ y }) => y < 200)).toBe(true);
  });

  it("03: balls of a Galton board all arrive, mostly in the middle", () => {
    const [rows, apart, bins] = [8, 30, 15];
    const top = 100;
    const bottom = top + rows * 30 + 160;
    const pegs = Array.from({ length: rows }, (_, row) =>
      // over all of its width, every other row between the ones above
      Array.from({ length: bins - (row % 2) }, (_, i) =>
        ball(
          `p${row}-${i}`,
          (i - (bins - 1 - (row % 2)) / 2) * apart,
          top + row * 30,
          5,
          {
            ...stays,
            bounce: 0.3,
          },
        ),
      ),
    ).flat();
    const edge = (bins / 2 + 0.5) * apart;
    const walls = [
      -edge,
      ...Array.from({ length: bins - 1 }, (_, i) => (i + 1 - bins / 2) * apart),
      edge,
    ].map((x, i) =>
      line(
        `w${i}`,
        [
          [x, i % bins ? bottom - 120 : -900],
          [x, bottom],
        ],
        stays,
      ),
    );
    const floor = line(
      "floor",
      [
        [-400, bottom],
        [400, bottom],
      ],
      stays,
    );
    const count = 40;
    const drop = (which: number[], time: number) =>
      measure(
        [
          ...pegs,
          ...walls,
          floor,
          ...which.map((i) =>
            // as if by chance, but the same each time
            ball(
              `b${i}`,
              (((i * 7919) % 41) - 20.5) * 0.3,
              60 - (i % 40) * 22,
              7,
              {
                ...{ bounce: 0.3, friction: 0.1, mass: 1 },
              },
            ),
          ),
        ],
        { steps: seconds(time), every: seconds(time) },
      )!;
    const arrived = (bodies: readonly { x: number; y: number }[]) =>
      bodies.filter(
        ({ x, y }) => y < bottom && y > bottom - 120 && Math.abs(x) < edge,
      ).length;

    // all in one crowd: none is lost or stuck, and it is the same each time
    const all = Array.from({ length: count }, (_, i) => i);
    const crowd = drop(all, 8);
    expect(crowd.sound).toBe(true);
    expect(arrived(crowd.samples[1].bodies)).toBe(count);
    expect(drop(all, 8).samples[1]).toEqual(crowd.samples[1]);

    // one by one, so that only the pegs decide
    const ends = all.map((i) => drop([i * 40], 4).samples[1].bodies[0]);
    expect(arrived(ends)).toBe(count);
    // a third of the bins
    const middle = ends.filter(({ x }) => Math.abs(x) < 2.5 * apart).length;
    expect(middle / count).toBeGreaterThan(0.5);
    // neither left nor right: within three times the error of a mean of 40
    const mean = ends.reduce((sum, { x }) => sum + x, 0) / count;
    const spread = Math.sqrt(
      ends.reduce((sum, { x }) => sum + (x - mean) ** 2, 0) / count,
    );
    expect(Math.abs(mean)).toBeLessThan((3 * spread) / Math.sqrt(count));
    // forty boards take their time
  }, 30_000);

  it("04: a weight on a spring swings in 2π√(m/k), whatever it weighs", () => {
    for (const mass of [0.5, 1, 2]) {
      const zigzag = Array.from({ length: 13 }, (_, i) => [
        i % 12 ? (i % 2 ? 25 : -25) : 0,
        i * 12.5,
      ]);
      const { samples } = measure(
        [
          line("s", zigzag, { behaves: "spring", stiffness: 40 }),
          ball("b", 0, 170, 20, { mass }),
        ],
        { steps: seconds(8), every: 1 },
      )!;
      const middle = 170 + (100 * mass * G) / 40;
      const passed = samples.flatMap(({ time, bodies: [{ y }] }, i) => {
        const before = samples[i - 1]?.bodies[0].y;
        return before < middle && y >= middle
          ? time - (TICK * (y - middle)) / (y - before)
          : [];
      });
      const period =
        (passed[passed.length - 1] - passed[0]) / (passed.length - 1);
      // 1 %
      const formula = 2 * Math.PI * Math.sqrt(mass / 40);
      expect(Math.abs(period / formula - 1)).toBeLessThan(0.01);
    }
  });

  it("05: a ball comes back up to e² of its height", () => {
    const bounces = [0.25, 0.5, 0.75, 0.9, 1];
    const { samples } = measure(
      [
        line(
          "floor",
          [
            [-100, 300],
            [1000, 300],
          ],
          stays,
        ),
        ...bounces.map((bounce, i) =>
          ball(`b${i}`, i * 150, 80, 20, { bounce, mass: 1 }),
        ),
      ],
      { steps: seconds(2), every: 1 },
    )!;
    bounces.forEach((bounce, i) => {
      const heights = samples.map(({ bodies }) => 280 - bodies[i].y);
      const down = heights.findIndex((height) => height < 3);
      const after = heights.slice(down);
      const up = after.findIndex(
        (height, k) => k > 2 && after[k + 1] < height && height > 3,
      );
      // 3 % of the drop: at 6.3 m/s a step is 5 cm, and the hit is within one
      expect(Math.abs(after[up] / 200 - bounce ** 2)).toBeLessThan(0.03);
    });
  });

  it("06: pendulums of a wave part, and are together again in time", () => {
    // in 20 s they swing 10, 11, … 16 times, by the formula for small angles
    const swings = [10, 11, 12, 13, 14, 15, 16];
    const lean = 0.08;
    // the first term of the series for that angle
    const longer = 1 + lean ** 2 / 16;
    const { samples, worstGap } = measure(
      swings.flatMap((count, i) => {
        // the ball turns with its rod: L + r²/2L is what swings
        const swinging = 100 * G * (20 / count / longer / (2 * Math.PI)) ** 2;
        const length = (swinging + Math.sqrt(swinging ** 2 - 2 * 10 ** 2)) / 2;
        const [x, y] = [
          i * 200 + length * Math.sin(lean),
          length * Math.cos(lean),
        ];
        return [
          line(
            `r${i}`,
            [
              [i * 200, 0],
              [x, y],
            ],
            hangs,
          ),
          ball(`b${i}`, x, y, 10, { mass: 1 }),
        ];
      }),
      { steps: seconds(20), every: 1 },
    )!;
    const shares = (step: number) =>
      swings.map(
        (_, i) =>
          (samples[step].bodies[i].x - i * 200) /
          (samples[0].bodies[i].x - i * 200),
      );
    // half way through every other one is on the other side
    shares(seconds(10)).forEach((share, i) =>
      expect(share * (swings[i] % 2 ? -1 : 1)).toBeGreaterThan(0.9),
    );
    // cos of a twentieth of a swing is 0.95
    expect(Math.min(...shares(seconds(20)))).toBeGreaterThan(0.95);
    expect(worstGap).toBeLessThan(0.002);
  });
});
