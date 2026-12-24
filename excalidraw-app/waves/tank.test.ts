import { describe, expect, it } from "vitest";

import { behind } from "./slits";
import { createTank } from "./tank";

import type { Setting, Tank, XY } from "./tank";

const STILL: Setting = {
  ...{ speed: 100, damping: 0 },
  ...{ sources: [], barriers: [], media: [] },
};
const WALLS: XY[][] = [
  [
    [-900, 0],
    [1500, 0],
  ],
  [
    [-900, 200],
    [1500, 200],
  ],
];
const upright = (x: number, from = -80, to = 580): XY[] => [
  [x, from],
  [x, to],
];
const source = (points: readonly XY[], frequency = 2) => ({
  ...{ points, frequency },
  ...{ amplitude: 1, phase: 0 },
});
const run = (tank: Tank, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) {
    tank.tick(1 / 60);
  }
};

describe("a tank of water", () => {
  it("lets a straight wave run on as high as it began", () => {
    const tank = createTank([0, 0, 600, 200]);
    tank.set({ ...STILL, sources: [source(upright(100))], barriers: WALLS });
    run(tank, 10);
    for (const x of [200, 350, 500]) {
      expect(Math.abs(tank.heightAt([x, 100]) - 1)).toBeLessThan(0.06);
    }
  });

  it("makes a wave of a point lower with the root of the way", () => {
    const tank = createTank([0, 0, 600, 500]);
    tank.set({ ...STILL, sources: [source([[300, 250]])] });
    run(tank, 8);
    const ratio = tank.heightAt([350, 250]) / tank.heightAt([500, 250]);
    expect(Math.abs(ratio - 2)).toBeLessThan(0.1);
  });

  it("lets nothing through a wall, slanted or not", () => {
    const tank = createTank([0, 0, 600, 200]);
    const slanted: XY[] = [
      [480, -60],
      [560, 260],
    ];
    tank.set({
      ...STILL,
      sources: [source(upright(300))],
      barriers: [...WALLS, slanted],
    });
    run(tank, 6);
    expect(tank.heightAt([590, 100])).toBe(0);
    expect(tank.heightAt([400, 100])).toBeGreaterThan(0.01);
  });

  it("shows bright and dark places behind two slits", () => {
    const tank = createTank([0, 0, 600, 500]);
    tank.set({
      ...STILL,
      sources: [source(upright(100), 4)],
      barriers: [
        upright(200, -80, 180),
        upright(200, 210, 290),
        upright(200, 320, 580),
      ],
    });
    run(tank, 7);
    // sin θ = λ/d: 25/110, at 300 behind the slits
    const [middle, dark, bright] = [250, 284, 320].map((y) =>
      tank.heightAt([500, y]),
    );
    const [exact] = behind(
      [
        [180, 210],
        [290, 320],
      ],
      25,
      [[300, 250]],
    );
    expect(Math.abs(middle / exact - 1)).toBeLessThan(0.05);
    expect(dark).toBeLessThan(middle / 2);
    expect(bright).toBeGreaterThan(1.5 * dark);
  });
});
