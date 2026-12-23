import { pointFrom } from "@excalidraw/math";

import type { ExcalidrawFreeDrawElement } from "@excalidraw/element/types";
import type { LocalPoint, Radians } from "@excalidraw/math";

import { tidy } from "./tidy";

type Ink = Pick<
  ExcalidrawFreeDrawElement,
  "id" | "x" | "y" | "angle" | "points"
>;

/** A letter of 20 × 30, some reaching higher or lower. */
const letter = (id: string, x: number, y: number, reach = 0): Ink => ({
  id,
  x,
  y,
  angle: 0 as Radians,
  points: [
    [0, 0],
    [10, 30 + Math.max(0, reach)],
    [20, Math.min(0, reach)],
  ].map(([px, py]) => pointFrom<LocalPoint>(px, py)),
});

const REACH = [0, -8, 0, 8, 0, 0, -8, 8, 0, 0];

/** Ten letters that go down by `slope`. */
const line = (name: string, x: number, y: number, slope: number) =>
  REACH.map((reach, i) =>
    letter(`${name}${i}`, x + i * 26, y + i * 26 * slope, reach),
  );

const after = (inks: Ink[]) => {
  const changes = tidy(inks);
  return new Map(
    inks.map((ink) => [ink.id, { ...ink, ...changes.get(ink.id) }]),
  );
};

describe("straightening writing", () => {
  it("makes sloping lines level, each by itself", () => {
    const done = after([
      ...line("a", 100, 100, 0.2),
      ...line("b", 104, 190, 0.1),
      ...line("c", 100, 290, -0.12),
    ]);
    for (const name of "abc") {
      const [first, last] = [done.get(`${name}0`)!, done.get(`${name}9`)!];
      expect(Math.abs(last.y - first.y)).toBeLessThan(6);
    }
    // they stay in their order, apart from each other
    const middle = (name: string) => done.get(`${name}4`)!.y;
    expect(middle("b") - middle("a")).toBeGreaterThan(50);
    expect(middle("c") - middle("b")).toBeGreaterThan(40);
    // and begin at the same place
    const lefts = [..."abc"].map((name) => {
      const { x, points } = done.get(`${name}0`)!;
      return x + Math.min(...points.map((point) => point[0]));
    });
    expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThan(0.01);
  });

  it("leaves what is straight, and what was indented", () => {
    expect(
      tidy([...line("a", 100, 100, 0), ...line("b", 200, 190, 0)]).size,
    ).toBe(0);
  });

  it("leaves what is too short or too steep to tell", () => {
    expect(tidy([letter("a", 0, 0)]).size).toBe(0);
    expect(tidy([]).size).toBe(0);
    const steep = [0, 1, 2, 3].map((i) => letter(`s${i}`, i * 26, i * 26));
    expect(tidy(steep).size).toBe(0);
  });

  it("keeps the shape of the ink", () => {
    const inks = line("a", 100, 100, 0.2);
    const done = after(inks);
    for (const ink of inks) {
      const [from, to] = [ink.points, done.get(ink.id)!.points];
      expect(to[0][0]).toBeCloseTo(0);
      expect(to[0][1]).toBeCloseTo(0);
      expect(Math.hypot(...(to[2] as unknown as number[]))).toBeCloseTo(
        Math.hypot(...(from[2] as unknown as number[])),
      );
    }
  });

  it("levels one long stroke, also when it was turned before", () => {
    const long: Ink = {
      id: "l",
      x: 0,
      y: 0,
      angle: 0 as Radians,
      points: Array.from({ length: 40 }, (_, i) =>
        pointFrom<LocalPoint>(i * 10, i * 2 + (i % 4) * 4),
      ),
    };
    const level = after([long]).get("l")!;
    expect(Math.abs(level.points[36][1] - level.points[0][1])).toBeLessThan(6);
    const turned = { ...long, angle: 0.1 as Radians };
    const again = after([turned]).get("l")!;
    // a slope of 0.2 and what it was turned by, both taken back
    expect(
      Math.atan2(Math.sin(again.angle), Math.cos(again.angle)),
    ).toBeCloseTo(-Math.atan(0.2), 1);
  });
});
