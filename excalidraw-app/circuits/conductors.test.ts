import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createSession } from "../scenes/session";

const box = (
  id: string,
  [x, y, width, height]: readonly number[],
  customData: Record<string, unknown>,
  angle = 0,
) =>
  ({
    ...{ angle, isDeleted: false, groupIds: [], boundElements: null },
    strokeColor: "#1e1e1e",
    backgroundColor: customData.matter ? "#e8a87c" : "transparent",
    ...{ frameId: null, locked: false, type: "rectangle" },
    ...{ id, x, y, width, height, customData },
  } as unknown as ExcalidrawElement);

/** The lamp above, the battery below, and a plate at each side of them. */
const battery = box("battery", [100, 280, 80, 40], {
  circuit: { is: "battery", volts: 6 },
});
const lamp = box("lamp", [100, 0, 80, 40], {
  circuit: { is: "lamp", ohms: 12 },
});
const plate = (id: string, x: number, matter: Record<string, unknown>) =>
  box(id, [x, 10, 20, 300], { matter });
const copper = { of: "copper" };
const flowIn = (things: ExcalidrawElement[], seconds = 0) => {
  const session = createSession(things);
  for (let i = 0; i < seconds * 120; i++) {
    session.tick();
  }
  return session.circuit!.read("lamp")!;
};

describe("matter that conducts", () => {
  it("closes a circuit where it touches both ends, without a wire", () => {
    const all = [
      battery,
      lamp,
      plate("a", 80, copper),
      plate("b", 180, copper),
    ];
    const { amperes, watts } = flowIn(all);
    expect(Math.abs(amperes - 0.5)).toBeLessThan(0.0005);
    expect(Math.abs(watts - 3)).toBeLessThan(0.003);
    // and goes on while it plays: the plates don't fall out of it
    expect(Math.abs(flowIn(all, 1).amperes - 0.5)).toBeLessThan(0.0005);
  });

  const a = plate("a", 80, copper);
  const b = plate("b", 180, copper);
  const none = (things: ExcalidrawElement[]) =>
    expect(Math.abs(flowIn(things).amperes)).toBeLessThan(1e-6);

  it("stops when one is taken away, cut through or of something else", () => {
    none([battery, lamp, a]);
    none([
      ...[battery, lamp, a],
      box("up", [180, 10, 20, 140], { matter: copper }),
      box("down", [180, 156, 20, 154], { matter: copper }),
    ]);
    none([battery, lamp, a, plate("b", 180, { of: "rubber" })]);
    none([battery, lamp, a, plate("b", 180, { of: "wood" })]);
  });
  it("isn't told by its color, nor by its name", () => {
    none([
      ...[battery, lamp, a],
      {
        ...box("b", [180, 10, 20, 300], {}),
        backgroundColor: "#e8a87c",
      } as ExcalidrawElement,
    ]);
    const own = plate("b", 180, { name: "X", state: "solid", resists: 1e-7 });
    expect(flowIn([battery, lamp, a, own]).amperes).toBeCloseTo(0.5, 3);
  });
  it("goes through pieces that touch each other", () => {
    const pieces = [
      box("up", [180, 10, 20, 140], { matter: copper }),
      box("down", [180, 150, 20, 160], { matter: { of: "iron" } }),
    ];
    expect(flowIn([battery, lamp, a, ...pieces]).amperes).toBeCloseTo(0.5, 3);
  });
  it("needs both ends of a part, not its body", () => {
    // it lies on the middle of the lamp, from above
    none([battery, lamp, a, box("b", [130, -20, 20, 20], { matter: copper })]);
    // both at the same end of the battery
    none([
      ...[battery, lamp, a],
      box("b", [60, 290, 40, 20], { matter: copper }),
    ]);
  });
  it("has the resistance of its matter, its length and its width", () => {
    // ρ·L/A = 1 · 2.8 m / (0.2 m · 1 m), between the middles of the ends
    const own = plate("b", 180, { name: "X", state: "solid", resists: 1 });
    const { amperes } = flowIn([battery, lamp, a, own]);
    const ohms = 6 / amperes - 12;
    expect(Math.abs(ohms / 14 - 1)).toBeLessThan(0.05);
  });
  it("is reckoned for loads in a row and side by side", () => {
    const second = (at: readonly number[]) =>
      box("second", at, { circuit: { is: "lamp", ohms: 12 } });
    const both = [battery, lamp, a, b, second([100, 100, 80, 40])];
    expect(flowIn(both).amperes).toBeCloseTo(0.5, 3);
    const session = createSession(both);
    expect(session.circuit!.read("battery")!.amperes).toBeCloseTo(1, 3);
    const row = [
      ...[battery, lamp, a, second([200, 0, 80, 40])],
      box("mid", [180, 10, 20, 20], { matter: copper }),
      box("right", [280, 10, 20, 300], { matter: copper }),
      box("low", [180, 290, 101, 20], { matter: copper }),
    ];
    const { amperes, watts } = flowIn(row);
    expect(amperes).toBeCloseTo(0.25, 3);
    expect(watts).toBeCloseTo(0.75, 3);
  });
  it("flows the other way round with the battery turned", () => {
    const turned = { ...battery, angle: Math.PI } as ExcalidrawElement;
    expect(flowIn([turned, lamp, a, b]).watts).toBeCloseTo(3, 2);
  });
  it("is joined by the end of a wire too, not by one that goes over it", () => {
    const wire = (id: string, points: [number, number][]) =>
      ({
        ...box(id, [0, 0, 1, 1], {}),
        ...{ type: "line", points, roundness: null },
      } as unknown as ExcalidrawElement);
    const short = box("b", [220, 100, 20, 210], { matter: copper });
    const down = wire("down", [
      [180, 300],
      [230, 300],
    ]);
    const up = (y: number) =>
      wire("up", [
        [180, 20],
        [230, 20],
        [230, y],
      ]);
    expect(
      flowIn([battery, lamp, a, short, down, up(110)]).amperes,
    ).toBeCloseTo(...[0.5, 3]);
    const bridge = box("bridge", [180, 290, 45, 20], { matter: copper });
    expect(
      flowIn([battery, lamp, a, short, bridge, up(110)]).amperes,
    ).toBeCloseTo(0.5, 3);
    none([battery, lamp, a, short, bridge, up(400)]);
    // only the edge of what isn't filled is there
    const hollow = {
      ...box("b", [200, 100, 80, 230], { matter: copper }),
      backgroundColor: "transparent",
    } as ExcalidrawElement;
    none([battery, lamp, a, hollow, down, up(110)]);
  });
  it("lets go when it falls away, and only then", () => {
    const loose = box("b", [180, 10, 20, 300], {
      ...{ matter: copper, physics: { behaves: "moves" } },
    });
    const session = createSession([battery, lamp, a, loose]);
    session.tick();
    expect(session.circuit!.read("lamp")!.amperes).toBeCloseTo(0.5, 3);
    for (let i = 0; i < 180; i++) {
      session.tick();
    }
    expect(session.circuit!.read("lamp")!.amperes).toBeCloseTo(0, 6);
  });
  it("tells what touches what", () => {
    const { conductors } = createSession([battery, lamp, a, b]).circuit!.tell();
    expect(conductors!.map(({ id, ends }) => [id, ends])).toEqual([
      [
        "a",
        [
          ["battery", 0],
          ["lamp", 0],
        ],
      ],
      [
        "b",
        [
          ["battery", 1],
          ["lamp", 1],
        ],
      ],
    ]);
  });
});
