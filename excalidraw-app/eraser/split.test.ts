import { eraseFromStroke } from "./split";
import { readSize } from "./state";

import type { Ink } from "../shapes/strokeParts";

const line: Ink[] = [
  [0, 0, 0],
  [50, 0, 0.5],
  [100, 0, 1],
];

describe("the area eraser", () => {
  it("leaves a stroke it missed", () => {
    expect(eraseFromStroke(line, [50, 30], [60, 30], 10)).toBeNull();
    expect(eraseFromStroke(line, [-20, 0], [-15, 0], 10)).toBeNull();
  });

  it("cuts a stroke in two where it went across", () => {
    const pieces = eraseFromStroke(line, [40, -30], [40, 30], 10)!;
    expect(pieces).toHaveLength(2);
    expect(pieces[0]).toEqual([
      [0, 0, 0],
      [30, 0, 0.3],
    ]);
    expect(pieces[1][0][0]).toBeCloseTo(50);
    expect(pieces[1][pieces[1].length - 1]).toEqual([100, 0, 1]);
  });

  it("misses nothing between two far spots", () => {
    // the eraser is on neither side of the stroke when it is reported
    expect(eraseFromStroke(line, [70, -500], [70, 500], 5)).toHaveLength(2);
  });

  it("shortens a stroke from its end", () => {
    const pieces = eraseFromStroke(line, [100, 0], [100, 0], 20)!;
    expect(pieces).toHaveLength(1);
    const [x, , pressure] = pieces[0][pieces[0].length - 1];
    expect(x).toBeCloseTo(80);
    expect(pressure).toBeCloseTo(0.8);
  });

  it("removes a stroke and a dot it covers", () => {
    expect(eraseFromStroke(line, [0, 0], [100, 0], 5)).toEqual([]);
    expect(eraseFromStroke([[5, 5, 0.5]], [0, 0], [0, 0], 10)).toEqual([]);
    expect(eraseFromStroke([[25, 5, 0.5]], [0, 0], [0, 0], 10)).toBeNull();
  });

  it("leaves no crumbs", () => {
    expect(eraseFromStroke(line, [12, 0], [100, 0], 10, 3)).toEqual([]);
  });

  it("cuts every part of a stroke that comes back", () => {
    const zigzag: Ink[] = [
      [0, 0, 1],
      [100, 0, 1],
      [100, 10, 1],
      [0, 10, 1],
    ];
    expect(eraseFromStroke(zigzag, [50, -20], [50, 40], 5)).toHaveLength(3);
  });

  it("stands points that repeat", () => {
    const pieces = eraseFromStroke(
      [line[0], line[0], line[1], line[1], line[2]],
      [50, 0],
      [50, 0],
      10,
    )!;
    expect(pieces).toHaveLength(2);
    expect(pieces.flat(2).every(Number.isFinite)).toBe(true);
  });
});

describe("the eraser's size", () => {
  it("is kept from before the slider, and within limits", () => {
    expect(["small", "medium", "large"].map(readSize)).toEqual([16, 32, 64]);
    expect([40, 1, 1e4, undefined, "?"].map(readSize)).toEqual([
      40, 8, 128, 32, 32,
    ]);
  });
});
