import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createMotion } from "../physics/engine";
import { findScene } from "../physics/scene";

import { surfacesOf } from "./surface";
import { createLiquid } from "./liquid";

import type { XY } from "./liquid";

const base = { isDeleted: false, groupIds: [], boundElements: null, angle: 0 };
const box = (
  id: string,
  [x, y]: XY,
  [width, height]: XY,
  physics: object = {},
  more: object = {},
) =>
  ({
    ...{ ...base, id, type: "rectangle", x, y, width, height },
    ...{ customData: { physics }, ...more },
  } as unknown as ExcalidrawElement);
const line = (id: string, points: readonly XY[], more: object = {}) => {
  const [x, y] = points[0];
  return {
    ...{ ...base, id, type: "line", x, y, width: 0, height: 0 },
    points: points.map(([a, b]) => [a - x, b - y]),
    customData: { physics: { behaves: "stays" } },
    ...more,
  } as unknown as ExcalidrawElement;
};
const liquid = (id: string, at: XY, size: XY, density: number) =>
  box(id, at, size, { behaves: "fluid", flows: true, density });
/** 4 m wide and 3 m high, open above */
const TUB = line("tub", [
  [0, 0],
  [0, 300],
  [400, 300],
  [400, 0],
]);

const play = (...elements: ExcalidrawElement[]) =>
  createMotion(
    findScene(
      elements,
      Object.fromEntries(elements.map(({ id }) => [id, true as const])),
    )!,
  );
const run = (motion: ReturnType<typeof play>, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) {
    motion.tick(1 / 120);
  }
};
const areaOf = (points: readonly XY[]) =>
  points.reduce((sum, [x, y], i) => {
    const [a, b] = points[(i + 1) % points.length];
    return sum + (x * b - y * a) / 2;
  }, 0);

describe("the surface of a liquid", () => {
  it("goes around it, clockwise, and is as large", () => {
    const calm = createLiquid(
      [
        {
          ...{ id: "water", density: 1000, polar: 1 },
          outline: [
            [0, 1],
            [4, 1],
            [4, 3],
            [0, 3],
          ],
        },
      ],
      [],
    );
    const [{ outlines }] = surfacesOf(calm);
    expect(outlines).toHaveLength(1);
    expect(areaOf(outlines[0])).toBeCloseTo(8, 0);
    // straight where it is calm: little more than its corners
    expect(outlines[0].length).toBeLessThan(20);
  });
});

describe("liquids that flow in a scene", () => {
  it("stay in what holds them, though drawn over its edges", () => {
    const motion = play(
      TUB,
      liquid("water", [-6, 150], [412, 156], 1000),
      box("ball", [-300, 0], [20, 20]),
    );
    const [before] = motion.flow!.masses();
    // what lies beyond the walls was a slip of the hand
    expect(before.mass / (4 * 1.5 * 0.1 * 1000)).toBeCloseTo(1, 1);
    run(motion, 3);
    const [after] = motion.flow!.masses();
    expect(after.mass).toBeCloseTo(before.mass, 6);
    expect(after.left).toBe(0);
  });

  it("lie calm between walls that are thick", () => {
    // some squares of the grid are shut in inside of such a wall
    const stays = { behaves: "stays" };
    for (const wide of [460, 470, 480, 490]) {
      const motion = play(
        box("left", [50, 220], [10, 250], stays),
        box("bottom", [50, 470], [wide + 20, 10], stays),
        box("right", [60 + wide, 220], [10, 250], stays),
        liquid("water", [60, 330], [wide, 140], 1000),
        box("ball", [-300, 0], [20, 20]),
      );
      run(motion, 1);
      expect(motion.flow!.masses()[0].left).toBe(0);
      const [{ outlines }] = motion.flow!.surfaces();
      const top = Math.min(...outlines.flat().map(([, y]) => y));
      expect(Math.abs(top - 3.3)).toBeLessThan(0.1);
    }
  }, 60_000);

  it("hold up a body by what stands beside it: a third in water", () => {
    const motion = play(
      TUB,
      liquid("water", [0, 200], [400, 100], 1000),
      liquid("oil", [0, 100], [400, 100], 850),
      box("block", [170, 170], [60, 60], { density: 900 }),
    );
    run(motion, 12);
    const { at, buoyancy, weight, under } = motion.read("block")!;
    // the block takes 0.36 of the 4 m² of water: what is between rises
    const level = () => {
      const [, oil] = motion.flow!.surfaces();
      const lowest = Math.max(
        ...oil.outlines.flatMap((points) => points.map(([, y]) => y)),
      );
      return lowest;
    };
    const inWater = (at[1] + 0.3 - level()) / 0.6;
    expect(inWater).toBeGreaterThan(0.2);
    expect(inWater).toBeLessThan(0.47);
    expect(under).toBeCloseTo(1, 1);
    expect(-buoyancy[1] / weight[1]).toBeCloseTo(1, 1);
  }, 60_000);

  it("runs out where there is a hole, and all of it is counted", () => {
    const motion = play(
      line("left", [
        [0, 0],
        [0, 300],
        [180, 300],
      ]),
      line("right", [
        [220, 300],
        [400, 300],
        [400, 0],
      ]),
      liquid("water", [0, 200], [400, 100], 1000),
      box("ball", [-300, 0], [20, 20], { behaves: "moves" }),
    );
    run(motion, 6);
    const [water] = motion.flow!.masses();
    expect(water.mass).toBeCloseTo(400, 0);
    expect(water.left / water.mass).toBeGreaterThan(0.8);
  });

  it("flow where nothing else moves", () => {
    const motion = play(TUB, liquid("water", [0, 100], [100, 200], 1000));
    run(motion, 2);
    const [{ outlines }] = motion.flow!.surfaces();
    const right = Math.max(...outlines.flat().map(([x]) => x));
    expect(right).toBeGreaterThan(3.5);
  }, 30_000);

  it("begins as before when it is set back", () => {
    const motion = play(
      TUB,
      liquid("water", [0, 100], [150, 200], 1000),
      box("ball", [-300, 0], [20, 20]),
    );
    const start = JSON.stringify(motion.flow!.surfaces());
    run(motion, 1);
    expect(JSON.stringify(motion.flow!.surfaces())).not.toBe(start);
    motion.reset();
    expect(JSON.stringify(motion.flow!.surfaces())).toBe(start);
    expect(motion.sound()).toBe(true);
  });
});
