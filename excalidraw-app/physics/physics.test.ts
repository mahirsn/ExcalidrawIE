import { newElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createSwing } from "./engine";
import { findPendulum } from "./pendulum";

const stroke = (
  type: "line" | "freedraw",
  id: string,
  x: number,
  y: number,
  points: number[][],
) => ({ id, type, x, y, angle: 0, points } as unknown as ExcalidrawElement);

const circle = (id: string, x: number, y: number, r: number) =>
  ({
    ...newElement({
      type: "ellipse",
      x: x - r,
      y: y - r,
      width: 2 * r,
      height: 2 * r,
    }),
    id,
  } as ExcalidrawElement);

const all = (...ids: string[]) =>
  Object.fromEntries(ids.map((id) => [id, true]));

describe("what is a pendulum", () => {
  const line = stroke("line", "line", 100, 100, [
    [0, 0],
    [0, 200],
  ]);

  it("is a line with a ball at its end, whichever was drawn first", () => {
    const ball = circle("ball", 100, 310, 20);
    const other = stroke("line", "line", 100, 300, [
      [0, 0],
      [0, -200],
    ]);
    for (const elements of [
      [line, ball],
      [ball, other],
    ]) {
      expect(findPendulum(elements, all("line", "ball"))).toMatchObject({
        pivot: [100, 100],
        ball: [100, 310],
        radius: 20,
      });
    }
  });

  it("takes the text in the ball along", () => {
    const text = { id: "t", type: "text", containerId: "ball" };
    const elements = [
      line,
      circle("ball", 100, 310, 20),
      text as unknown as ExcalidrawElement,
    ];
    expect(findPendulum(elements, all("line", "ball"))?.ids).toEqual([
      "line",
      "ball",
      "t",
    ]);
    // one alone, or more than the two, may be anything
    expect(findPendulum(elements, all("ball"))).toBe(null);
  });

  it("can be drawn by hand", () => {
    const round = Array.from({ length: 30 }, (_, i) => [
      20 * Math.cos((i / 29) * 6.2) - 20,
      20 * Math.sin((i / 29) * 6.2),
    ]);
    const ball = stroke("freedraw", "ball", 120, 310, round);
    const string = stroke("freedraw", "line", 100, 100, [
      [0, 0],
      [3, 90],
      [0, 195],
    ]);
    const found = findPendulum([string, ball], all("line", "ball"));
    expect(found?.ball[1]).toBeCloseTo(310, 0);
    expect(found?.pivot).toEqual([100, 100]);
  });

  it("isn't a ball beside the line, or two lines", () => {
    expect(
      findPendulum([line, circle("b", 200, 200, 20)], all("line", "b")),
    ).toBe(null);
    expect(findPendulum([line, { ...line, id: "b" }], all("line", "b"))).toBe(
      null,
    );
    expect(findPendulum([line], {})).toBe(null);
  });
});

describe("how it swings", () => {
  const start = () =>
    createSwing({ pivot: [0, 0], ball: [0, 200], radius: 20 });

  /** The mean time of a swing, and how high it still goes. */
  const watch = (angle: number, seconds: number) => {
    const swing = start();
    swing.set(angle, 0);
    const passed: number[] = [];
    let highest = 0;
    let last = swing.angle;
    for (let frame = 1; frame <= seconds * 240; frame++) {
      swing.advance(1 / 240);
      if (last > 0 && swing.angle <= 0) {
        passed.push((frame - swing.angle / (swing.angle - last)) / 240);
      }
      last = swing.angle;
      if (frame > (seconds - 4) * 240) {
        highest = Math.max(highest, Math.abs(last));
      }
    }
    return {
      period: (passed.at(-1)! - passed[0]) / (passed.length - 1),
      highest,
    };
  };

  // T = 2π √(I / m g L), with the ball's own inertia
  const small = 2 * Math.PI * Math.sqrt((2 ** 2 + 0.2 ** 2 / 2) / (9.81 * 2));

  it("takes as long as the formula says, in small swings", () => {
    const { period } = watch(0.05, 30);
    expect(Math.abs(period / small - 1)).toBeLessThan(0.005);
  });

  it("takes longer when it goes far", () => {
    // 1.0732 times at 60 degrees, by the elliptic integral
    const { period } = watch(Math.PI / 3, 20);
    expect(Math.abs(period / small / 1.0732 - 1)).toBeLessThan(0.01);
  });

  it("nearly keeps its energy", () => {
    const { highest } = watch(Math.PI / 3, 30);
    expect(highest).toBeGreaterThan(0.94 * (Math.PI / 3));
    expect(highest).toBeLessThan(1.001 * (Math.PI / 3));
  });

  it("hangs still when it hangs down", () => {
    const swing = start();
    swing.advance(0.05);
    expect(Math.abs(swing.angle)).toBeLessThan(1e-6);
  });

  it("goes on with the speed it is let go with", () => {
    const swing = start();
    swing.set(0, 1);
    swing.advance(0.02);
    expect(swing.speed).toBeGreaterThan(0.98);
    expect(swing.angle).toBeGreaterThan(0.015);
  });
});
