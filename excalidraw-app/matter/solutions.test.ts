import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createSession } from "../scenes/session";

import { densityWith, exchange, holds, indexWith, step } from "./dissolve";
import { matterFrom } from "./model";
import { ELEMENTS, placeOf } from "./elements";
import { presetOf } from "./presets";

import type { Session } from "../scenes/session";
import type { Given } from "./model";

const drawn = (given: Record<string, unknown>) =>
  ({
    ...{ angle: 0, width: 0, height: 0, isDeleted: false, groupIds: [] },
    ...{ strokeColor: "#1e1e1e", backgroundColor: "transparent" },
    ...{ boundElements: null, frameId: null, locked: false },
    ...{ type: "rectangle", ...given },
  } as unknown as ExcalidrawElement);
const place = ([x, y, width, height]: readonly number[]) => ({
  ...{ x, y, width, height },
});
const run = (session: Session, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) {
    session.tick();
  }
};
/** 1 kg of a liquid that is stirred, and so many grams of something in it. */
const glass = (
  matter: Given,
  grams: number,
  { celsius = 20, watts = 0, liquid = { of: "water" } as Given } = {},
) => [
  drawn({
    ...{ id: "glass", ...place([0, 0, 200, 200]) },
    customData: {
      ...{ matter: liquid, physics: { mass: 1 } },
      heat: { is: "body", weight: 1, warmth: celsius + 273.15 },
    },
  }),
  drawn({
    ...{ id: "heap", ...place([80, 80, 40, 20]) },
    customData: { matter, physics: { mass: grams / 1000 } },
  }),
  drawn({
    ...{ id: "fire", ...place([0, 200, 200, 20]) },
    customData: { heat: { is: "heater", watts } },
  }),
  drawn({
    ...{ id: "stir", ...place([0, 400, 100, 40]) },
    customData: {
      control: {
        ...{ kind: "slider", name: "stir", label: "stir", value: 1 },
        ...{ min: 0, max: 1, step: 0 },
        bindings: [{ to: [{ of: "glass", property: "stirring" }] }],
      },
    },
  }),
  drawn({
    ...{ id: "burn", ...place([200, 400, 100, 40]) },
    customData: {
      control: {
        ...{ kind: "slider", name: "burn", label: "burn", value: watts },
        ...{ min: -5000, max: 5000, step: 0 },
        bindings: [{ to: [{ of: "fire", property: "heatPower" }] }],
      },
    },
  }),
];

/** Something that isn't in any book, and dissolves by its own numbers. */
const X: Given = {
  ...{ name: "X", state: "solid", density: 1500 },
  ...{ cold: 10, hot: 80 },
};

describe("what a liquid takes", () => {
  it("goes by the tables, and between their lines", () => {
    const salt = matterFrom({ of: "salt" });
    const saltpetre = matterFrom({ of: "saltpetre" });
    expect(holds(salt, 293.15)).toBeCloseTo(0.3589, 9);
    expect(holds(saltpetre, 273.15 + 65)).toBeCloseTo(1.24, 9);
    expect(holds(saltpetre, 200)).toBeCloseTo(0.133, 9);
    expect(holds(matterFrom(X), 323.15)).toBeCloseTo(Math.sqrt(0.08), 9);
  });

  it("is as dense and bends light as brine of 26 % does", () => {
    const matter = matterFrom({ of: "salt" });
    const all = [{ matter, share: 0.26 / 0.74 }];
    // CRC Handbook: 1193 kg/m³ and 1.3795
    expect(Math.abs(densityWith(998.2, all) - 1193)).toBeLessThan(6);
    expect(indexWith(1.333, all)).toBeCloseTo(1.3795, 3);
  });

  it("never goes beyond, however long a step is", () => {
    for (const seconds of [0.001, 1, 1e6]) {
      const now = step(
        { dissolved: 0, grains: 1 },
        {
          ...{ seconds, solvent: 1, density: 1000, temperature: 293.15 },
          ...{ speed: 1, matter: matterFrom({ of: "salt" }), poured: 1 },
        },
      );
      expect(now.dissolved).toBeLessThanOrEqual(0.3589 + 1e-12);
      expect(now.dissolved + now.grains).toBeCloseTo(1, 12);
    }
  });
});

describe.each([
  ["salt", { of: "salt" } as Given],
  ["saltpetre", { of: "saltpetre" } as Given],
  ["X", X],
])("%s in water", (_, matter) => {
  const most = (celsius: number) =>
    100 * holds(matterFrom(matter), celsius + 273.15);

  it("all dissolves while there is room for it", () => {
    const session = createSession(glass({ ...matter, cools: 0 }, 5));
    run(session, 60);
    const { concentration, sediment } = session.solutions!.read("glass")!;
    expect(concentration).toBeCloseTo(0.5, 3);
    expect(sediment).toBeLessThan(1e-5);
  });

  it("lies at the bottom, what is too much of it", () => {
    const grams = 10 * most(20) + 100;
    const session = createSession(glass({ ...matter, cools: 0 }, grams));
    run(session, 60);
    const now = session.solutions!.read("glass")!;
    expect(Math.abs(now.concentration - most(20))).toBeLessThan(0.05);
    expect(now.sediment).toBeCloseTo(0.1, 2);
    expect(now.dissolved + now.sediment).toBeCloseTo(grams / 1000, 9);
  });

  it("goes in when it gets warm, and comes back when it cools down", () => {
    const grams = 10 * most(20) + 5 * (most(80) - most(20));
    const session = createSession(
      glass({ ...matter, cools: 0 }, grams, { watts: 4186 }),
    );
    // the grains take some of it, too
    const celsius = () => session.warmth!.read("glass")!.temperature - 273.15;
    while (celsius() < 80) {
      session.tick();
    }
    const warm = session.solutions!.read("glass")!;
    expect(warm.sediment).toBeLessThan((0.02 * grams) / 1000);

    const cooling = createSession(
      glass({ ...matter, cools: 0 }, grams, { celsius: 80 }),
    );
    run(cooling, 60);
    const before = cooling.solutions!.read("glass")!;
    cooling.set("burn", -4186);
    while (cooling.warmth!.read("glass")!.temperature > 293.15) {
      cooling.tick();
    }
    const cold = cooling.solutions!.read("glass")!;
    expect(before.sediment).toBeLessThan(cold.sediment);
    // what came back is what it can't hold any more
    expect(Math.abs(cold.concentration - cold.solubility)).toBeLessThan(2);
    expect(cold.dissolved + cold.sediment).toBeCloseTo(grams / 1000, 9);
  });
});

describe("solutions in a scene", () => {
  it("get cold by saltpetre, and warm by nothing", () => {
    const session = createSession(glass({ of: "saltpetre" }, 100));
    run(session, 60);
    // 0.1 kg · 345 kJ/kg out of 1 kg of water and the grains themselves
    expect(session.warmth!.read("glass")!.temperature - 293.15).toBeCloseTo(
      -34_500 / (4186 + 94),
      2,
    );
  });

  it("begin when a liquid flows there, and nothing gets lost", () => {
    const stays = { physics: { behaves: "stays" } };
    const session = createSession([
      ...[
        ["bottom", [0, 200, 300, 10]],
        ["left", [-10, 0, 10, 210]],
        ["right", [300, 0, 10, 210]],
      ].map(([id, at]) =>
        drawn({ id, ...place(at as number[]), customData: stays }),
      ),
      drawn({
        ...{ id: "water", ...place([0, 80, 100, 120]) },
        customData: { matter: { of: "water" }, physics: { flows: true } },
      }),
      drawn({
        ...{ id: "heap", ...place([230, 180, 30, 18]) },
        customData: { matter: { of: "salt" }, physics: { mass: 0.05 } },
      }),
    ]);
    session.tick();
    expect(session.solutions!.read("heap")).toBe(null);
    run(session, 4);
    const { dissolved, sediment } = session.solutions!.read("heap")!;
    expect(dissolved).toBeGreaterThan(0);
    expect(dissolved + sediment).toBeCloseTo(0.05, 9);
  }, 60_000);

  it("don't happen in oil", () => {
    const things = glass({ of: "salt" }, 50, { liquid: { of: "oil" } });
    expect(createSession(things).solutions).toBe(null);
  });

  it("take longer at rest, and with larger grains", () => {
    const left = (stir: number, grain: number) => {
      const session = createSession(glass({ of: "salt", grain }, 50));
      session.set("stir", stir);
      run(session, 5);
      return session.solutions!.read("glass")!.sediment;
    };
    expect(left(0, 0.4)).toBeGreaterThan(3 * left(1, 0.4));
    expect(left(1, 4)).toBeGreaterThan(3 * left(1, 0.4));
  });

  it("carry an egg that sinks in fresh water", () => {
    const pool = (salt: number) => [
      drawn({
        ...{ id: "pool", ...place([0, 0, 400, 300]) },
        customData: { matter: { of: "water" } },
      }),
      drawn({
        ...{ id: "floor", ...place([-50, 300, 500, 10]) },
        customData: { physics: { behaves: "stays" } },
      }),
      drawn({
        ...{ id: "egg", ...place([180, 100, 40, 40]), type: "ellipse" },
        customData: { matter: { density: 1050 } },
      }),
      ...(salt
        ? [
            drawn({
              ...{ id: "salt", ...place([20, 100, 40, 40]) },
              customData: {
                matter: { of: "salt", grain: 0.05 },
                physics: { mass: salt },
              },
            }),
          ]
        : []),
    ];
    const heightOf = (salt: number) => {
      const session = createSession(pool(salt));
      run(session, 20);
      return session.state().bodies.find(({ id }) => id === "egg")!.y;
    };
    const [fresh, salty] = [heightOf(0), heightOf(250)];
    expect(Math.abs(fresh - salty)).toBeGreaterThan(1.5);
  });
});

describe("the periodic table", () => {
  it("has 118 elements, each in a place of its own", () => {
    expect(ELEMENTS).toHaveLength(118);
    const places = ELEMENTS.map(({ number }) => placeOf(number).join());
    expect(new Set(places).size).toBe(118);
    expect(placeOf(1)).toEqual([1, 1]);
    expect(placeOf(2)).toEqual([1, 18]);
    expect(placeOf(26)).toEqual([4, 8]);
    expect(placeOf(79)).toEqual([6, 11]);
    expect(placeOf(92)).toEqual([10, 6]);
  });

  it("gives matters like any other", () => {
    expect(matterFrom({ of: "Fe" })).toMatchObject({
      ...{ state: "solid", density: 7874, melts: 1811 },
    });
    expect(presetOf("Br")!.state).toBe("liquid");
    expect(presetOf("He")).toMatchObject({ state: "gas", density: 0.1785 });
    // Dulong and Petit: 25 J/(mol·K); for gold 129 J/(kg·K) are measured
    expect(presetOf("Au")!.solid).toBeCloseTo(127, 0);
  });
});

describe("heaps that aren't alike", () => {
  it("come back from a liquid that holds nothing any more", () => {
    const matter = matterFrom({ ...X, cold: 0, hot: 100 });
    let now = { dissolved: 0.5, grains: 0 };
    for (let i = 0; i < 3000; i++) {
      now = step(now, {
        ...{ seconds: 1, solvent: 1, density: 1000, temperature: 273.15 },
        ...{ speed: 1, matter, poured: 0.5 },
      });
    }
    expect(now.dissolved).toBeLessThan(0.01);
    expect(now.dissolved + now.grains).toBeCloseTo(0.5, 12);
  });

  it("dissolve each as fast as its grains, in any order", () => {
    const heaps = [0.1, 5].map((grain) => ({
      ...{ dissolved: 0, grains: 0.05, poured: 0.05 },
      matter: matterFrom({ of: "salt", grain }),
    }));
    const around = {
      ...{ seconds: 0.01, solvent: 1, density: 1000 },
      ...{ temperature: 293.15, speed: 0.1 },
    };
    const [fine, coarse] = exchange(heaps, around);
    expect(fine / coarse).toBeCloseTo(50, 6);
    expect(exchange([...heaps].reverse(), around)).toEqual([coarse, fine]);
  });

  it("lie in what they are drawn in, however that is turned", () => {
    const pool = (more: Record<string, unknown>) =>
      drawn({
        ...{ id: "pool", ...place([0, 0, 200, 200]), ...more },
        customData: { matter: { of: "water" } },
      });
    const salt = (x: number, y: number) =>
      drawn({
        ...{ id: "salt", ...place([x - 5, y - 5, 10, 10]) },
        customData: { matter: { of: "salt" } },
      });
    const isIn = (more: Record<string, unknown>, x: number, y: number) =>
      createSession([pool(more), salt(x, y)]).state().solutions?.length === 1;
    expect(isIn({ type: "diamond" }, 10, 10)).toBe(false);
    expect(isIn({ type: "diamond" }, 100, 20)).toBe(true);
    const turned = { height: 20, angle: Math.PI / 2 };
    expect(isIn(turned, 100, 90)).toBe(true);
    expect(isIn(turned, 20, 10)).toBe(false);
  });
});

describe("elements", () => {
  it("take as much heat as gases of two atoms do", () => {
    // NIST: 918 J/(kg·K) for O₂, 1040 for N₂, 520 for Ar
    expect(presetOf("O")!.steam! / 918).toBeCloseTo(1, 1);
    expect(presetOf("N")!.steam! / 1040).toBeCloseTo(1, 1);
    expect(presetOf("Ar")!.steam! / 520).toBeCloseTo(1, 1);
  });
});

describe("a heap at the bottom", () => {
  it("is as large beside its liquid as it is, whatever that weighs", () => {
    const areaOf = (mass: number) => {
      const session = createSession([
        drawn({
          ...{ id: "pool", ...place([0, 0, 200, 200]) },
          customData: { matter: { of: "water" }, physics: { mass } },
        }),
        drawn({
          ...{ id: "salt", ...place([80, 80, 40, 20]) },
          customData: { matter: { of: "salt" }, physics: { mass: mass / 2 } },
        }),
      ]);
      return session.solutions!.view()[0].heaps[0].area;
    };
    // ½ kg for each kg: ½/(2165 · 0.6) of 1/1000 m³, on 40 000 units²
    const wanted = ((0.5 / (2165 * 0.6)) * 1000 * 40_000) / 1;
    expect(areaOf(1) / wanted).toBeCloseTo(1, 1);
    expect(areaOf(0.2)).toBeCloseTo(areaOf(400), 6);
  });
});
