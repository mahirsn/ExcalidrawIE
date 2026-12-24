import { boxOf } from "./layers";

const canvas = { width: 1000, height: 800 };

describe("the part of the canvas a stroke takes", () => {
  it("is moved and scaled with it", () => {
    expect(
      boxOf({ a: 2, b: 0, c: 0, d: 2, e: 10, f: 20 }, [5, 5, 100, 50], canvas),
    ).toEqual({ x: 20, y: 30, width: 200, height: 100 });
  });

  it("holds a turned one", () => {
    expect(
      boxOf({ a: 0, b: 1, c: -1, d: 0, e: 300, f: 0 }, [0, 0, 100, 50], canvas),
    ).toEqual({ x: 250, y: 0, width: 50, height: 100 });
  });

  it("ends with the canvas, and is nothing outside", () => {
    const still = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    expect(boxOf(still, [-50, 700, 100, 200], canvas)).toEqual({
      x: 0,
      y: 700,
      width: 50,
      height: 100,
    });
    expect(boxOf(still, [1001, 0, 10, 10], canvas)).toBeNull();
  });
});
