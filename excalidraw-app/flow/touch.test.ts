import { describe, expect, it } from "vitest";

import { createLiquid } from "./liquid";
import { createTouch } from "./touch";

import type { XY } from "./liquid";

const box = (x: number, y: number, width: number, height: number): XY[] => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
];
const touch = createTouch(
  ["water", "oil"],
  createLiquid(
    [
      { id: "water", density: 1000, polar: 1, outline: box(0, 2, 4, 1) },
      { id: "oil", density: 850, polar: 0, outline: box(0, 1, 4, 1) },
    ],
    [],
  ),
);

describe("what a liquid that flows touches", () => {
  it("is as long as they lie against each other", () => {
    // 400 units of a plate below it, 100 of one beside it
    expect(touch.along("water", [0, 300, 400, 340])).toBeCloseTo(400, 0);
    expect(touch.along("water", [400, 100, 440, 300]) / 100).toBeCloseTo(1, 0);
    expect(touch.along("oil", [0, 300, 400, 340])).toBe(0);
    expect(touch.along("water", [900, 0, 950, 50])).toBe(0);
    expect(touch.between("water", "oil") / 400).toBeCloseTo(1, 1);
  });

  it("is where it is", () => {
    expect(touch.isAt("water", [200, 250])).toBe(true);
    expect(touch.isAt("water", [200, 150])).toBe(false);
    expect(touch.isAt("oil", [200, 150])).toBe(true);
    const [left, top, right, bottom] = touch.bounds("water")!;
    expect(
      [left, top, right, bottom].map((one) => Math.round(one / 10) + 0),
    ).toEqual([0, 20, 40, 30]);
  });
});
