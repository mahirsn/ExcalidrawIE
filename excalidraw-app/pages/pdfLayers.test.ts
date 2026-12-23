import { inRuns, readTransform, toCubic } from "./pdfLayers";

describe("what is drawn, taken apart for a PDF", () => {
  it("keeps its order", () => {
    const runs = inRuns([1, 3, 2, 5, 7], (n) => n % 2 === 1);
    expect(runs.map(({ items }) => items)).toEqual([[1, 3], [2], [5, 7]]);
    expect(runs.map(({ is }) => is)).toEqual([true, false, true]);
  });

  it("is moved and turned in place", () => {
    expect(readTransform("translate(10 -20.5) rotate(0 5 5)")).toEqual([
      1, 0, -0, 1, 10, -20.5,
    ]);
    const [a, b, c, d, e, f] = readTransform(
      "translate(100 200) rotate(90 10 20)",
    )!;
    // the middle stays where it is
    expect(Math.round(a * 10 + c * 20 + e)).toBe(110);
    expect(Math.round(b * 10 + d * 20 + f)).toBe(220);
    expect(Math.round(e)).toBe(130);
    expect(Math.round(f)).toBe(210);
  });

  it("has the same curves", () => {
    expect(toCubic("M 0,0 Q 3,6 6,0 9,-6 12,0 L 0,1e-7 Z")).toBe(
      "M0 0C2 4 4 4 6 0C8 -4 10 -4 12 0L0 0Z",
    );
    expect(toCubic("M 0 0 T 5 5")).toBe(null);
    expect(toCubic("M 0 0 Q 5 5")).toBe(null);
    expect(toCubic("")).toBe(null);
  });

  it("isn't guessed at", () => {
    expect(readTransform("")).toBe(null);
    expect(readTransform("scale(2) translate(1 2) rotate(0 1 1)")).toBe(null);
  });
});
