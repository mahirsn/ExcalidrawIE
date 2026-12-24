import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createSession } from "../scenes/session";

import { createFieldDrawer } from "./draw";
import { halfOf, magneticAt, polesOf, pushes } from "./magnets";

const drawn = (
  id: string,
  type: string,
  [x, y, width, height]: readonly number[],
  physics: Record<string, unknown>,
) =>
  ({
    ...{ id, type, x, y, width, height, angle: 0, isDeleted: false },
    ...{ locked: false, groupIds: [], frameId: null, version: 1 },
    ...{ strokeColor: "#1e1e1e", boundElements: null },
    customData: { physics },
  } as unknown as ExcalidrawElement);

describe("magnets", () => {
  it("have their north at the right end, or at the upper one", () => {
    const box = (a: number, b: number) =>
      halfOf(
        [
          [-a, -b],
          [a, -b],
          [a, b],
          [-a, b],
        ],
        null,
      );
    expect(box(4, 1)).toEqual([4, 0]);
    expect(box(1, 4)).toEqual([0, -4]);
    expect(halfOf([], 3)).toEqual([3, 0]);
  });

  it("push each other as hard, and turn nothing by themselves", () => {
    const all = {
      poles: [
        ...polesOf(0, [0, 0], [0.5, 0.1], 5000),
        ...polesOf(1, [1.3, 0.7], [-0.2, 0.4], 3000),
      ],
      wires: [
        { of: 2, at: [0.4, 1.5], current: 4000, long: 1 },
        { of: 3, at: [-0.9, 0.8], current: -2500, long: 0.5 },
      ] as const,
    };
    const found = pushes(all);
    const sum = (of: (one: typeof found[number]) => number) =>
      found.reduce((total, one) => total + of(one), 0);
    const largest = Math.max(...found.map(({ force }) => Math.hypot(...force)));
    expect(largest > 0.1).toBe(true);
    expect(Math.abs(sum(({ force }) => force[0])) < 1e-9).toBe(true);
    expect(Math.abs(sum(({ force }) => force[1])) < 1e-9).toBe(true);
  });

  it("have a field that goes round a wire against the clock", () => {
    const wires = [{ of: 0, at: [0, 0], current: 5000, long: 1 }] as const;
    // to the right of it, up; above it, to the left
    const [, up] = magneticAt({ poles: [], wires }, [1, 0]);
    const [left] = magneticAt({ poles: [], wires }, [0, -1]);
    expect(up).toBeCloseTo(-0.001, 9);
    expect(left).toBeCloseTo(-0.001, 9);
  });

  it("turn a compass to where the field points, and it stays there", () => {
    const session = createSession([
      drawn("wire", "ellipse", [-10, -10, 20, 20], {
        ...{ behaves: "stays", current: 5000, collides: false },
      }),
      drawn("needle", "rectangle", [70, -6, 60, 12], {
        ...{ gravity: 0, mass: 0.01, magnet: 20, collides: false },
      }),
      drawn("pin", "ellipse", [96, -4, 8, 8], {
        ...{ behaves: "hinge", hingeDamping: 0.002 },
      }),
    ] as any);
    for (let i = 0; i < 5 * 120; i++) {
      session.tick();
    }
    const now = (property: string) =>
      Number(session.current({ of: "needle", property }));
    // up is a quarter against the clock
    expect(Math.abs(now("angleNow") + 90) < 1).toBe(true);
    expect(Math.abs(now("spinNow")) < 0.02).toBe(true);
    expect(now("magnetNow")).toBeCloseTo(1, 6);
  });

  it("keep their energy as they turn and pull each other", () => {
    const magnet = { gravity: 0, mass: 2, magnet: 8000, collides: false };
    const session = createSession([
      drawn("a", "rectangle", [0, 0, 80, 20], magnet),
      drawn("b", "rectangle", [150, 60, 80, 20], magnet),
    ] as any);
    const energy = () =>
      ["a", "b"].reduce((sum, id) => {
        const { mass, inertia, speed, spin, stored } =
          session.context.motion!.read(id)!;
        return (
          sum +
          (mass * Math.hypot(...speed) ** 2) / 2 +
          (inertia * spin ** 2) / 2 +
          stored
        );
      }, 0);
    const before = energy();
    let moving = 0;
    for (let i = 0; i < 60; i++) {
      session.tick();
      const { mass, speed } = session.context.motion!.read("a")!;
      moving = Math.max(moving, (mass * Math.hypot(...speed) ** 2) / 2);
    }
    expect(moving > 0.01).toBe(true);
    expect(Math.abs(energy() - before) < 0.03 * moving + 1e-4).toBe(true);
  });

  it("are drawn with their ends, and with needles if somebody wants", () => {
    const session = createSession([
      drawn("bar", "rectangle", [0, 0, 160, 40], {
        ...{ gravity: 0, magnet: 5000 },
      }),
    ] as any);
    const area = [-300, -200, 800, 500] as const;
    const draw = (fieldLines: boolean) =>
      createFieldDrawer()(session.context.motion!.fields(), area as any, {
        ...{ fieldLines, potentials: false },
      });
    const words = draw(false).flatMap((shape) =>
      shape.kind === "text" ? [shape.text] : [],
    );
    expect(words).toEqual(["N", "S"]);
    expect(draw(false).length).toBe(4);
    const needles = draw(true).length;
    expect(needles > 300 && needles < 800).toBe(true);
  });
});
