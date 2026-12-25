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

describe("steam that leaves its water", () => {
  const water = (more: object = {}) =>
    box("water", [0, 0, 200, 100], {
      ...{ is: "body", weight: 0.1, warmth: 373.15, steams: 1 },
      ...more,
    });
  const heater = (watts = 1000) =>
    box("h", [0, 100, 200, 20], { is: "heater", watts });
  const cold = (y: number, more: object = {}) =>
    box("cold", [0, y, 200, 20], {
      ...{ is: "body", substance: "copper", weight: 1, warmth: 293.15 },
      ...more,
    });
  const room = box("room", [-20, -150, 240, 260], { is: "room" });
  /** Nothing is made or lost, wherever it is now. */
  const isKept = (
    warmth: ReturnType<typeof play>,
    things: ExcalidrawElement[],
  ) => {
    const [then, now] = [play(things, 0).totals(), warmth.totals()];
    expect(now.kg / then.kg).toBeCloseTo(1, 9);
    expect((now.joules + now.lost - now.given) / then.joules).toBeCloseTo(1, 9);
  };

  it("is 10 g of 100 g after 22.6 s at 1000 W, if it takes 2.26 MJ/kg", () => {
    const own = {
      ...box("water", [0, 0, 200, 100], {
        ...{ is: "body", weight: 0.1, warmth: 373.15 },
      }),
      customData: {
        matter: { of: "water", vapor: 2_260_000 },
        heat: { is: "body", weight: 0.1, warmth: 373.15 },
      },
    } as unknown as ExcalidrawElement;
    const things = [own, heater()];
    const warmth = play(things, 22.6);
    const { mass, gave } = warmth.amounts("water")!;
    expect(gave).toBeCloseTo(0.01, 6);
    expect(mass).toBeCloseTo(0.09, 6);
    expect(warmth.read("water")!.temperature).toBeCloseTo(373.15, 6);
    isKept(warmth, things);
  });

  it("boils away until nothing is there, and nothing is heated then", () => {
    const things = [water({ weight: 0.002 }), heater()];
    const warmth = play(things, 10);
    expect(warmth.amounts("water")!.mass).toBe(0);
    expect(warmth.amounts("water")!.gave).toBeCloseTo(0.002, 6);
    expect(Number.isFinite(warmth.read("water")!.temperature)).toBe(true);
    isKept(warmth, things);
    expect(warmth.totals().given).toBeLessThan(1.05 * 0.002 * 2_256_000);
  });

  it("gathers in a closed vessel, whose mass stays", () => {
    const things = [room, water(), heater()];
    const warmth = play(things, 22.6);
    const { within } = warmth.amounts("room")!;
    expect(within).toBeCloseTo(0.0100177, 5);
    expect(warmth.amounts("water")!.mass + within).toBeCloseTo(0.1, 9);
    isKept(warmth, things);
  });

  it("is water again on what is cold, and gives its heat back", () => {
    const things = [cold(-60), water(), heater()];
    const warmth = play(things, 10);
    const { wet } = warmth.amounts("cold")!;
    expect(wet).toBeCloseTo(10_000 / 2_256_000, 4);
    expect(warmth.read("cold")!.temperature - 293.15).toBeCloseTo(
      (wet * 2_256_000) / 385,
      6,
    );
    isKept(warmth, things);
    // beside it, nothing comes to it
    const beside = box("cold", [400, -60, 100, 20], cold(0).customData!.heat);
    expect(play([beside, water(), heater()], 5).amounts("cold")!.wet).toBe(0);
  });

  it("stops where that has become as warm as the steam", () => {
    const things = [cold(-60, { weight: 0.1 }), water(), heater()];
    const warmth = play(things, 20);
    expect(warmth.read("cold")!.temperature).toBeLessThanOrEqual(373.1501);
    expect(warmth.read("cold")!.temperature).toBeGreaterThan(372);
    const all = warmth.amounts("water")!.gave;
    expect(warmth.amounts("cold")!.wet).toBeLessThan(all / 2);
    isKept(warmth, things);
  });

  it("dries in the air far below its boiling point, and gets colder", () => {
    const things = [water({ warmth: 303.15, dries: 0.01 })];
    const warmth = play(things, 60);
    expect(warmth.amounts("water")!.gave).toBeGreaterThan(0);
    expect(warmth.read("water")!.temperature).toBeLessThan(303.15);
    expect(warmth.read("water")!.steam).toBe(0);
    isKept(warmth, things);
    expect(play([water({ warmth: 303.15 })], 60).amounts("water")!.gave).toBe(
      0,
    );
  });

  it("condenses as fast, however many boil in a room", () => {
    // enough steam: what limits it is how much the cold thing takes in
    const narrow = box("cold", [0, -100, 40, 20], {
      ...{ is: "body", substance: "copper", weight: 100, warmth: 293.15 },
    });
    const pair = (second: object[]) =>
      play(
        [
          ...[room, narrow, water({ weight: 5 })],
          ...[heater(100_000), ...(second as ExcalidrawElement[])],
        ],
        1,
      ).amounts("cold")!.wet;
    const alone = pair([]);
    const beside = pair([
      box("other", [0, -40, 200, 20], {
        ...{ is: "body", weight: 1, warmth: 373.15, steams: 1 },
      }),
    ]);
    expect(alone).toBeCloseTo((400 * 80) / 2_256_000, 3);
    expect(beside / alone).toBeCloseTo(1, 2);
  });

  it("doesn't get into a room within the room, nor into one above", () => {
    const inner = box("inner", [40, -110, 100, 60], { is: "room" });
    const thing = box("cold", [50, -100, 80, 20], {
      ...{ is: "body", substance: "copper", weight: 1, warmth: 293.15 },
    });
    for (const outer of [[room], []]) {
      const warmth = play([...outer, inner, thing, water(), heater()], 5);
      expect(warmth.amounts("cold")!.wet).toBe(0);
      expect(warmth.read("cold")!.temperature).toBeCloseTo(293.15, 9);
    }
  });

  it("takes no more than what stays can pay for", () => {
    const things = [water({ weight: 0.001, warmth: 280, dries: 1 })];
    const warmth = play(things, 60);
    const state = warmth.read("water")!;
    expect(state.temperature).toBeCloseTo(273.15, 6);
    // m·(c·ΔT + L) of what was there went with what left
    expect(warmth.amounts("water")!.mass).toBeGreaterThan(0.0008);
    isKept(warmth, things);
  });
});
