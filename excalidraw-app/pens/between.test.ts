import { between } from "./between";

import type { Sample } from "./between";

const at = (x: number, y: number, pressure = 0.5): Sample => [x, y, pressure];

describe("what a pen went through between two points", () => {
  it("is left out on a straight line", () => {
    expect(
      between(at(0, 0), [at(3, 0.1), at(6, -0.1)], at(9, 0), 0.3, 100),
    ).toEqual([]);
    expect(between(at(0, 0), [], at(9, 0), 0.3, 100)).toEqual([]);
  });

  it("is kept where the line turns, in its order", () => {
    const [a, b, c] = [at(4, 4), at(8, 0.05, 0.7), at(12, -4)];
    expect(between(at(0, 0), [a, b, c], at(16, 0), 0.3, 100)).toEqual([a, c]);
    const loop = [at(5, 0), at(5, 5), at(0, 5)];
    expect(between(at(0, 0), loop, at(0, 0), 0.3, 100)).toEqual(loop);
  });

  it("follows a circle closely with few points", () => {
    const circle = (i: number) =>
      at(50 * Math.cos(i / 20), 50 * Math.sin(i / 20));
    const samples = Array.from({ length: 19 }, (_, i) => circle(i + 1));
    const kept = between(circle(0), samples, circle(20), 0.3, 100);
    expect(kept.length > 2 && kept.length < 10).toBe(true);
  });

  it("has points on a long way too", () => {
    const samples = Array.from({ length: 9 }, (_, i) => at(i + 1, 0));
    const kept = between(at(0, 0), samples, at(10, 0), 0.3, 4);
    const way = [0, ...kept.map(([x]) => x), 10];
    expect(way.slice(1).every((x, i) => x - way[i] <= 4)).toBe(true);
    expect(kept.length < 4).toBe(true);
  });
});
