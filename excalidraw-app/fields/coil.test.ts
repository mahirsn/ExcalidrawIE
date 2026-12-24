import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { drawCircuit } from "../circuits/draw";
import { createSession } from "../scenes/session";

import { coilAt, coilOf, fluxThrough } from "./coil";
import { polesOf } from "./magnets";

import type { Session } from "../scenes/session";

const COIL = coilOf(
  [
    [-0.5, 0.2],
    [0.5, 0.4],
  ],
  0.6,
);

const shared = {
  ...{ angle: 0, isDeleted: false, locked: false, groupIds: [] },
  ...{ frameId: null, version: 1, boundElements: null },
  strokeColor: "#1e1e1e",
};
const box = (
  id: string,
  [x, y, width, height]: readonly number[],
  customData: Record<string, unknown>,
) =>
  ({
    ...shared,
    ...{ id, type: "rectangle", x, y, width, height, customData },
  } as unknown as ExcalidrawElement);
const wire = (id: string, ...points: (readonly [number, number])[]) =>
  ({
    ...shared,
    ...{ id, type: "line", x: points[0][0], y: points[0][1] },
    points: points.map(([x, y]) => [x - points[0][0], y - points[0][1]]),
  } as unknown as ExcalidrawElement);

describe("a coil", () => {
  it("pushes a pole as what goes through it changes with its place", () => {
    const flow = 1000;
    // the other pole is so far away that it doesn't count
    const through = (x: number, y: number) =>
      fluxThrough(COIL, [
        { of: 0, at: [x, y], strength: 1 },
        { of: 0, at: [900, 900], strength: -1 },
      ]);
    for (const [x, y] of [
      [1.2, 0.3],
      [0.1, 0.5],
      [-0.8, -1],
      [0.3, 1.4],
    ]) {
      const by = 1e-4;
      const [bx, bz] = coilAt({ ...COIL, flow }, [x, y]);
      const across = (through(x + by, y) - through(x - by, y)) / (2 * by);
      const down = (through(x, y + by) - through(x, y - by)) / (2 * by);
      expect(Math.abs(bx - flow * across) < 1e-7).toBe(true);
      expect(Math.abs(bz - flow * down) < 1e-7).toBe(true);
    }
  });

  it("has no jump in it as a magnet goes through", () => {
    let last: number | null = null;
    let [step, most] = [0, 0];
    for (let x = -3; x < 3; x += 0.002) {
      const now = fluxThrough(COIL, polesOf(0, [x, 0.3], [0.5, 0], 5000));
      step = Math.max(step, Math.abs(now - (last ?? now)));
      most = Math.max(most, now);
      last = now;
    }
    expect(most > 0.003 && step < most / 100).toBe(true);
  });

  /** A magnet that flies through a coil whose ends are joined, or not. */
  const flying = (isClosed: boolean) =>
    createSession([
      box("coil", [-50, -40, 100, 80], {
        circuit: { is: "coil", turns: 1000, ohms: 2 },
      }),
      box("magnet", [-220, -5, 40, 10], {
        physics: {
          ...{ gravity: 0, mass: 1, speedX: 2, magnet: 5000 },
          collides: false,
        },
      }),
      ...(isClosed
        ? [
            wire(
              "round",
              [-52, 0],
              [-90, 0],
              [-90, 90],
              [90, 90],
              [90, 0],
              [52, 0],
            ),
          ]
        : []),
    ] as any);
  const kinetic = (session: Session) =>
    Number(session.current({ of: "magnet", property: "kinetic" }));

  it("slows a magnet, by just as much as it warms", () => {
    const session = flying(true);
    const before = kinetic(session);
    let warmed = 0;
    for (let i = 0; i < 360; i++) {
      session.tick();
      const flow = Number(session.current({ of: "coil", property: "amperes" }));
      warmed += (flow ** 2 * 2) / 120;
    }
    const lost = before - kinetic(session);
    expect(warmed > 0.3).toBe(true);
    expect(Math.abs(lost - warmed) < 0.03 * warmed).toBe(true);
  });

  it("does nothing to it while nothing can flow", () => {
    const session = flying(false);
    const before = kinetic(session);
    for (let i = 0; i < 360; i++) {
      session.tick();
    }
    expect(kinetic(session)).toBeCloseTo(before, 6);
  });

  it("is drawn with its turns", () => {
    const shapes = drawCircuit(flying(true).circuit!.view());
    expect(
      shapes.some((shape) => shape.kind === "line" && shape.points.length > 60),
    ).toBe(true);
  });

  it("gives a generator twice as much when it is turned twice as fast", () => {
    const most = (speed: number) => {
      const session = createSession([
        box("coil", [70, 130, 160, 140], {
          circuit: { is: "coil", turns: 500, ohms: 5 },
        }),
        box("magnet", [280, 178, 260, 44], {
          physics: {
            ...{ behaves: "moves", collides: false },
            ...{ gravity: 0, mass: 2, magnet: 20_000 },
          },
        }),
        {
          ...box("motor", [402, 192, 16, 16], {
            physics: { behaves: "hinge", motorSpeed: speed },
          }),
          type: "ellipse",
        } as ExcalidrawElement,
      ] as any);
      let found = 0;
      for (let i = 0; i < 720; i++) {
        session.tick();
        const volts = session.current({ of: "coil", property: "voltage" });
        found = i > 120 ? Math.max(found, Math.abs(Number(volts))) : 0;
      }
      return found;
    };
    const [slow, fast] = [most(4), most(8)];
    expect(slow > 0.5).toBe(true);
    expect(Math.abs(fast / slow - 2) < 0.03).toBe(true);
  });
});
