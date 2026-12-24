import { describe, expect, it } from "vitest";

import { readWave } from "./model";
import { createString } from "./string";

const setup = {
  ...{ speed: 200, damping: 0, frequency: 1, swing: 10 },
  ...{ once: false, end: "open" as const },
};
const run = (string: ReturnType<typeof createString>, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) {
    string!.tick(1 / 120);
  }
};

describe("a wave on a string", () => {
  it("dies away on its way as the equation says", () => {
    const string = createString([
      [0, 0],
      [400, 0],
    ])!;
    string.set({ ...setup, damping: 0.5 });
    run(string, 6);
    // k = √(ω² − 2iωd)/c: its imaginary part is what is lost for each unit
    const omega = 2 * Math.PI;
    const size = Math.sqrt(Math.hypot(omega ** 2, omega));
    const lost = (size * Math.sin(Math.atan2(omega, omega ** 2) / 2)) / 200;
    let most = 0;
    for (let i = 0; i < 120; i++) {
      string.tick(1 / 120);
      most = Math.max(most, Math.abs(string.at([200, 0])!));
    }
    expect(most / (10 * Math.exp(-200 * lost))).toBeCloseTo(1, 1);
  });

  it("sends one bump, and is still when that has gone", () => {
    const string = createString([
      [0, 0],
      [400, 0],
    ])!;
    string.set({ ...setup, once: true });
    run(string, 1.5);
    expect(string.at([200, 0])).toBeCloseTo(10, 1);
    run(string, 4);
    expect(Math.max(...string.path().map(([, y]) => Math.abs(y)))).toBeLessThan(
      0.01,
    );
  });

  it("stays sound at any speed, also when that changes on the way", () => {
    const string = createString([
      [0, 0],
      [30, 40],
    ])!;
    for (const speed of [500, 5, 300, 77]) {
      string.set({ ...setup, damping: 1, end: "fixed", speed });
      run(string, 3);
    }
    expect(
      string.path().every((at) => at.every((v) => Math.abs(v) < 500)),
    ).toBe(true);
    expect(createString([[1, 1]])).toBe(null);
  });

  it("is read from a document as far as it is known", () => {
    expect(
      readWave({
        customData: {
          wave: { is: "string", swing: 1e9, end: "x", once: 1, phase: 3 },
        },
      }),
    ).toEqual({ is: "string", swing: 100 });
  });
});
