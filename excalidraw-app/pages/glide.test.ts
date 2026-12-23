import { glideAt, glideOf } from "./glide";

describe("gliding on", () => {
  it("goes farther and longer the faster it was", () => {
    const [slow, fast] = [glideOf(2000), glideOf(8000)];
    expect(fast.distance).toBeGreaterThan(slow.distance * 5);
    expect(fast.duration).toBeGreaterThan(slow.duration * 2);
    expect(glideOf(-2000)).toEqual(slow);
    expect(glideOf(0)).toEqual({ duration: 0, distance: 0 });
  });

  it("takes as long as Android's formula says", () => {
    const { duration, distance } = glideOf(5333);
    expect(duration).toBeCloseTo(686, -1);
    expect(distance).toBeCloseTo(1281, -1);
  });

  it("only slows down, and starts about as fast as it was let go", () => {
    const steps = Array.from({ length: 21 }, (_, i) => glideAt(i / 20));
    expect(steps[0]).toBe(0);
    expect(steps[20]).toBe(1);
    const ways = steps.slice(1).map((step, i) => step - steps[i]);
    ways.slice(1).forEach((way, i) => expect(way).toBeLessThan(ways[i] + 1e-6));

    const { duration, distance } = glideOf(5333);
    const first = (glideAt(0.01) * distance) / (duration / 100_000);
    expect(first / 5333).toBeGreaterThan(0.85);
    expect(first / 5333).toBeLessThan(1.15);
  });
});
