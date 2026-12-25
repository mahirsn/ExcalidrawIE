import type { ExcalidrawElement } from "@excalidraw/element/types";

import { areaIn, eraseFromArea, isInside } from "./area";
import { outlineOf } from "./outline";

import type { Spot } from "./split";

const BOX: Spot[] = [
  [0, 0],
  [200, 0],
  [200, 100],
  [0, 100],
];
const total = (pieces: Spot[][]) =>
  pieces.reduce((sum, piece) => sum + areaIn(piece), 0);

describe("what is left of a filled shape", () => {
  it("is all of it when the eraser missed it", () => {
    expect(eraseFromArea(BOX, [-50, 0], [-50, 100], 20)).toBeNull();
  });

  it("is two when it went across", () => {
    const pieces = eraseFromArea(BOX, [100, -50], [100, 150], 10)!;
    expect(pieces).toHaveLength(2);
    expect(total(pieces)).toBeCloseTo(18_000, 3);
  });

  it("has a bite when it came from the side", () => {
    const pieces = eraseFromArea(BOX, [-50, 50], [50, 50], 10)!;
    expect(pieces).toHaveLength(1);
    // 24 straight pieces stand for the circle
    expect(20_000 - total(pieces)).toBeCloseTo(50 * 20 + 50 * Math.PI, -1);
    expect(isInside([30, 50], pieces[0])).toBe(false);
    expect(isInside([70, 50], pieces[0])).toBe(true);
  });

  it("has a hole, through which one sees", () => {
    const [piece, ...none] = eraseFromArea(BOX, [100, 50], [100, 50], 20)!;
    expect(none).toEqual([]);
    expect(isInside([100, 50], piece)).toBe(false);
    expect(isInside([100, 90], piece)).toBe(true);
    // and it can be cut again, right through the hole
    const halves = eraseFromArea(piece, [100, -50], [100, 150], 10, 1)!;
    expect(halves.length).toBeGreaterThan(1);
    expect(areaIn(piece) - total(halves)).toBeGreaterThan(20 * 60 - 60);
    expect(halves.some((half) => isInside([100, 90], half))).toBe(false);
  });

  it("is nothing when all is covered", () => {
    expect(eraseFromArea(BOX, [0, 50], [200, 50], 200)).toEqual([]);
  });

  it("doesn't mind corners that lie on an edge", () => {
    const pieces = eraseFromArea(BOX, [10, 0], [10, 100], 10)!;
    expect(Math.abs(total(pieces) - 18_000)).toBeLessThan(60);
  });

  it("is the same however it was drawn, and after many steps", () => {
    let forth: Spot[][] = [BOX];
    let back: Spot[][] = [[...BOX].reverse()];
    for (let i = 0; i < 24; i++) {
      const [a, b]: Spot[] = [
        [60 + 4 * i, 50 + 45 * Math.sin(i / 3)],
        [64 + 4 * i, 50 + 45 * Math.sin((i + 1) / 3)],
      ];
      const cut = (all: Spot[][]) =>
        all.flatMap((piece) => eraseFromArea(piece, a, b, 7) ?? [piece]);
      [forth, back] = [cut(forth), cut(back)];
    }
    expect(total(forth)).toBeCloseTo(total(back), 3);
    expect(total(forth)).toBeLessThan(18_500);
    expect(total(forth)).toBeGreaterThan(14_000);
  });
});

describe("the outline of a shape", () => {
  const shape = (more: Record<string, unknown>) =>
    ({
      ...{ x: 0, y: 0, width: 200, height: 100, angle: 0, roundness: null },
      ...more,
    } as unknown as ExcalidrawElement);
  const spots = (one: ExcalidrawElement, radius?: number) =>
    outlineOf(one, radius)!.points.map(([x, y]): Spot => [x, y]);

  it("holds as much as the shape", () => {
    expect(areaIn(spots(shape({ type: "rectangle" })))).toBe(20_000);
    expect(areaIn(spots(shape({ type: "diamond" })))).toBe(10_000);
    expect(areaIn(spots(shape({ type: "ellipse" })))).toBeCloseTo(
      Math.PI * 5000,
      -1,
    );
    const round = areaIn(spots(shape({ type: "rectangle" }), 20));
    expect(round).toBeLessThan(20_000);
    expect(round).toBeGreaterThan(19_400);
  });

  it("turns with it", () => {
    const [first] = spots(shape({ type: "rectangle", angle: Math.PI / 2 }));
    expect(first[0]).toBeCloseTo(150);
    expect(first[1]).toBeCloseTo(-50);
  });

  it("goes through the points of a curve", () => {
    const line = shape({
      ...{ type: "line", roundness: { type: 2 } },
      points: [
        [0, 0],
        [100, 50],
        [200, 0],
      ],
    });
    const { points, isClosed, isCurved } = outlineOf(line)!;
    expect([isClosed, isCurved]).toEqual([false, true]);
    expect(points.find(([, , along]) => along === 1)).toEqual([100, 50, 1]);
  });
});
