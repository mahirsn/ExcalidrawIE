import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readHeat } from "./model";
import { AIR, TOUCH, createWarmth, targetsOf, touching } from "./scene";

const box = (
  id: string,
  [x, y, width, height]: readonly number[],
  heat: Record<string, unknown>,
) =>
  ({
    ...{ id, x, y, width, height, type: "rectangle" },
    customData: { heat },
  } as unknown as ExcalidrawElement);
const rod = (from: readonly number[], to: readonly number[]) =>
  ({
    ...{ id: "rod", type: "line", x: from[0], y: from[1] },
    ...{ width: Math.abs(to[0] - from[0]), height: Math.abs(to[1] - from[1]) },
    points: [
      [0, 0],
      [to[0] - from[0], to[1] - from[1]],
    ],
    customData: { heat: { is: "rod", conducts: 40 } },
  } as unknown as ExcalidrawElement);
const play = (
  things: ExcalidrawElement[],
  seconds: number,
  ...rest: [((id: string) => readonly [number, number])?]
) => {
  const warmth = createWarmth(things, () => undefined, ...rest)!;
  for (let i = 1; i <= seconds * 120; i++) {
    warmth.tick(1 / 120, i);
  }
  return warmth;
};
const hot = { is: "body", substance: "copper", weight: 1, warmth: 393.15 };
const cold = { is: "body", substance: "copper", weight: 1, warmth: 293.15 };

describe("warm things that were drawn", () => {
  it("takes only what it knows, within its limits", () => {
    expect(readHeat({ customData: { heat: { is: "sun" } } })).toBe(null);
    expect(readHeat({ customData: { heat: "body" } })).toBe(null);
    expect(
      readHeat({
        customData: {
          heat: { is: "body", substance: "__proto__", weight: -5, warmth: "9" },
        },
      }),
    ).toEqual({ is: "body", weight: 0.001 });
  });

  it("a heater warms what stands on it, and nothing else", () => {
    const warmth = play(
      [
        box("pot", [0, 0, 100, 100], {
          ...{ is: "body", substance: "water", weight: 0.5, warmth: 293.15 },
        }),
        box("away", [300, 0, 100, 100], cold),
        box("fire", [0, 103, 100, 20], { is: "heater", watts: 2093 }),
      ],
      10,
    );
    expect(Math.abs(warmth.read("pot")!.temperature - 303.15)).toBeLessThan(
      0.01,
    );
    expect(warmth.read("away")!.temperature).toBeCloseTo(293.15, 6);
  });

  it("those that touch even out as fast as they touch, others don't", () => {
    const gap = (warmth: ReturnType<typeof play>) =>
      warmth.read("a")!.temperature - warmth.read("b")!.temperature;
    const near = play(
      [box("a", [0, 0, 100, 100], hot), box("b", [102, 0, 100, 50], cold)],
      2,
    );
    // the difference fades with twice the conductance over the heat capacity
    const want = 100 * Math.exp((-2 * (TOUCH * 0.5) * 2) / 385);
    expect(Math.abs(gap(near) - want)).toBeLessThan(0.01);
    const far = play(
      [box("a", [0, 0, 100, 100], hot), box("b", [120, 0, 100, 50], cold)],
      2,
    );
    expect(gap(far)).toBeCloseTo(100, 6);
    expect(touching([0, 0, 10, 10], [10, 10, 20, 20])).toBe(0);
  });

  it("a rod carries it from one to the other", () => {
    const warmth = play(
      [
        box("a", [0, 0, 100, 100], hot),
        box("b", [300, 0, 100, 100], cold),
        rod([90, 50], [310, 50]),
      ],
      3,
    );
    const gap = warmth.read("a")!.temperature - warmth.read("b")!.temperature;
    expect(Math.abs(gap - 100 * Math.exp((-2 * 40 * 3) / 385))).toBeLessThan(
      0.01,
    );
  });

  it("goes by where they are now, and a thermometer tells what it is in", () => {
    const things = [
      box("a", [0, 0, 100, 100], hot),
      box("b", [300, 0, 100, 100], cold),
      box("t", [40, -60, 10, 100], { is: "thermometer" }),
    ];
    const met = play(things, 5, (id) => (id === "b" ? [-198, 0] : [0, 0]));
    expect(met.read("b")!.temperature).toBeGreaterThan(300);
    expect(met.read("t")).toEqual(met.read("a"));
    expect(play(things, 1).read("nobody")).toBe(null);
  });

  it("cools to the air, and begins anew when it is taken back", () => {
    const things = [box("a", [0, 0, 100, 100], { ...hot, loses: 385 })];
    const warmth = play(things, 1);
    const want = AIR + 100 * Math.exp(-1);
    expect(Math.abs(warmth.read("a")!.temperature - want)).toBeLessThan(0.01);
    warmth.tick(1 / 120, 1);
    expect(warmth.read("a")!.temperature).toBeGreaterThan(392);
  });
});

describe("a heater", () => {
  const heater = (more: object = {}) =>
    box("h", [0, 100, 300, 20], { is: "heater", watts: 900, ...more });
  const things = [
    box("a", [0, 0, 100, 100], cold),
    box("b", [100, 50, 200, 50], cold),
    box("far", [900, 0, 100, 100], cold),
  ];

  it("tells whom it heats, and by which share", () => {
    const told = targetsOf(heater(), [...things, heater()]);
    expect(told.map(({ element, share }) => [element.id, share])).toEqual([
      ["a", expect.closeTo(1 / 3, 6)],
      ["b", expect.closeTo(2 / 3, 6)],
    ]);
    const [far] = things.slice(2);
    expect(targetsOf(heater(), [far])).toEqual([]);
  });

  it("gives nothing when it is off, and still knows its watts", () => {
    // 900 W for 2 s on 1 kg of copper
    const warmth = play([things[0], heater()], 2);
    expect(warmth.read("a")!.temperature - 293.15).toBeCloseTo(1800 / 385, 1);
    const off = play([things[0], heater({ on: 0 })], 2);
    expect(off.read("a")!.temperature).toBeCloseTo(293.15, 9);
    expect(readHeat(heater({ on: 0 }))).toEqual({
      ...{ is: "heater", watts: 900, on: 0 },
    });
  });
});
