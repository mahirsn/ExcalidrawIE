import { glideAt, glideOf } from "./glide";

describe("gliding on", () => {
  it("goes farther and longer the faster it was", () => {
    const [slow, fast] = [glideOf(1000), glideOf(4000)];
    expect(fast.distance).toBeGreaterThan(slow.distance * 5);
    expect(fast.duration).toBeGreaterThan(slow.duration * 2);
    expect(glideOf(-1000)).toEqual(slow);
    expect(glideOf(0)).toEqual({ duration: 0, distance: 0 });
  });

  it("takes as long as Samsung Notes did on the tablet", () => {
    // 800 of its pixels in 150 ms, 2.125 to one of ours: measured from the
    // start of the swipe, it took 1.23 to 1.25 s until the page stood still
    const { duration, distance } = glideOf(800 / 2.125 / 0.15);
    expect(duration + 150).toBeGreaterThan(1200);
    expect(duration + 150).toBeLessThan(1280);
    expect(distance).toBeGreaterThan(900);
    expect(distance).toBeLessThan(1000);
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
