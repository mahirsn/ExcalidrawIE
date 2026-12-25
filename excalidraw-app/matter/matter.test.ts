import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readHeat } from "../heat/model";
import { readOptics } from "../optics/model";
import { readRules } from "../physics/rules";
import { setRules } from "../physics/setRules";
import { mechanismOf } from "../scenes/kind";
import { createSession } from "../scenes/session";

import { matterFrom, readMatter } from "./model";

import type { Session } from "../scenes/session";
import type { Given } from "./model";

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;

const drawn = (given: Record<string, unknown>) =>
  ({
    ...{ angle: 0, width: 0, height: 0, isDeleted: false, groupIds: [] },
    ...{ strokeColor: "#1e1e1e", backgroundColor: "transparent" },
    ...{ boundElements: null, frameId: null, locked: false },
    ...given,
  } as unknown as ExcalidrawElement);
const box = (
  id: string,
  [x, y, width, height]: readonly number[],
  customData: Record<string, unknown>,
) => drawn({ ...{ id, type: "rectangle", x, y, width, height, customData } });
/** Light to a place, at so many degrees from straight down. */
const lamp = ([x, y]: readonly number[], angle: number, id = "lamp") => {
  const [dx, dy] = [60 * Math.sin(rad(angle)), 60 * Math.cos(rad(angle))];
  return drawn({
    ...{ id, type: "line", x: x - dx, y: y - dy, width: dx, height: dy },
    points: [
      [0, 0],
      [dx, dy],
    ],
    // the yellow that indices are for
    customData: { optics: { is: "source", wavelength: 587.6 } },
  });
};
/** Degrees from straight down, or up, of each way of the brightest light. */
const waysOf = (...elements: ExcalidrawElement[]) => {
  const shone = createSession(elements).light()!;
  const ways = shone.light.pieces.filter(({ intensity }) => intensity > 0.5);
  return ways.map(({ from, to }) =>
    deg(Math.atan2(to[0] - from[0], to[1] - from[1])),
  );
};

const run = (session: Session, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) {
    session.tick();
  }
};

/** One that nobody has heard of, and that no preset is like. */
const X: Given = {
  ...{ name: "X", state: "liquid", density: 500, index: 1.8 },
  ...{ melts: 200, boils: 320, solid: 900, liquid: 2000, steam: 700 },
  ...{ fusion: 50_000, vapor: 400_000 },
};
const liquids: Record<string, Given> = { water: { of: "water", abbe: 0 }, X };

describe.each(Object.entries(liquids))("a pool of %s", (_, matter) => {
  const { index, density, boils, liquid, vapor } = matterFrom(matter);
  const pool = () => box("pool", [0, 0, 600, 300], { matter });

  it("bends light where it comes in and where it goes out", () => {
    const ways = waysOf(pool(), lamp([200, -10], 45));
    expect(ways).toHaveLength(3);
    expect(ways[1]).toBeCloseTo(deg(Math.asin(Math.sin(rad(45)) / index)), 6);
    // it leaves as it came, only beside it
    expect(ways[2]).toBeCloseTo(45, 6);
  });

  it("keeps light in beyond its own critical angle", () => {
    const critical = deg(Math.asin(1 / index));
    // up from within
    const near = waysOf(pool(), lamp([300, 100], 180 - critical + 0.5));
    expect(near[1]).toBeGreaterThan(90);
    const beyond = waysOf(pool(), lamp([300, 100], 180 - critical - 0.5));
    expect(beyond[1]).toBeCloseTo(critical + 0.5, 6);
  });

  it("carries what weighs less, as deep as densities say", () => {
    const session = createSession([
      pool(),
      box("raft", [250, -40, 100, 80], {
        matter: { density: density * 0.4 },
      }),
    ]);
    run(session, 20);
    const raft = session.state().bodies.find(({ id }) => id === "raft")!;
    // its middle is above the surface by a tenth of its height
    expect(raft.y).toBeCloseTo(-8, 0);
  });

  it("is warmed and boils by its own numbers", () => {
    const given = {
      ...{ is: "body", weight: 0.1 },
      warmth: boils,
    };
    const session = createSession([
      box("pool", [0, 0, 600, 300], { matter, heat: given }),
      box("fire", [0, 300, 600, 40], { heat: { is: "heater", watts: 1000 } }),
    ]);
    run(session, (0.01 * vapor) / 1000);
    const state = session.warmth!.read("pool")!;
    expect(state.temperature).toBeCloseTo(boils, 6);
    // 10 g of 100 g have left it as steam
    expect(session.warmth!.amounts("pool")!.gave).toBeCloseTo(0.01, 3);

    const cool = createSession([
      box("pool", [0, 0, 600, 300], {
        ...{ matter, heat: { ...given, warmth: boils - 20 } },
      }),
      box("fire", [0, 300, 600, 40], { heat: { is: "heater", watts: 1000 } }),
    ]);
    run(cool, 1);
    expect(cool.warmth!.read("pool")!.temperature).toBeCloseTo(
      boils - 20 + 1000 / (0.1 * liquid),
      2,
    );
  });
});

describe("matter", () => {
  it("counts only what is known, within its limits", () => {
    const read = (matter: unknown) => readMatter({ customData: { matter } });
    expect(read("water")).toBe(null);
    expect(read({ of: "constructor", index: 99, density: "5" })).toMatchObject({
      ...{ of: null, index: 4, density: 1000, state: "solid" },
    });
    expect(read({ of: "water", index: 1.4 })).toMatchObject({
      ...{ of: "water", index: 1.4, density: 1000 },
    });
  });

  it("is one thing for all: changed once, it is changed everywhere", () => {
    const customData = { matter: { of: "glycerin" } };
    expect(readRules({ customData })).toMatchObject({
      ...{ behaves: "fluid", density: 1260 },
    });
    expect(readOptics({ customData })).toMatchObject({ index: 1.473 });
    const pool = box("pool", [0, 0, 100, 100], customData);
    expect(readHeat(pool)!.weight).toBeCloseTo(126, 6);
    // what was set later of one thing leaves the rest to its matter
    const set = setRules(pool, { friction: 0.1 });
    expect(set.customData!.physics).toEqual({ friction: 0.1 });
  });

  it("lets a stone lie in the dark, and says so of iron too", () => {
    for (const of of ["stone", "iron", "wood", "mercury"]) {
      expect(readOptics({ customData: { matter: { of } } })!.is).toBe("wall");
    }
  });

  it("of glass in water bends light by both, whichever was drawn first", () => {
    const glass = box("glass", [0, 100, 600, 100], {
      matter: { of: "glass" },
    });
    const water = box("pool", [0, 0, 600, 300], {
      matter: { of: "water", abbe: 0 },
    });
    const wanted = [45, 32.04, 28.13, 32.04, 45];
    for (const things of [
      [water, glass],
      [glass, water],
    ]) {
      const ways = waysOf(...things, lamp([200, -10], 45));
      expect(ways).toHaveLength(5);
      ways.forEach((way, i) => expect(way).toBeCloseTo(wanted[i], 1));
    }
  });

  it("of older drawings is what it looked like", () => {
    const [, bent, out] = waysOf(
      box("old", [0, 0, 600, 300], { wave: { is: "tank" } }),
      lamp([200, -10], 45),
    );
    expect(bent).toBeCloseTo(32, 0);
    expect(out).toBeCloseTo(45, 6);
    const fluid = { customData: { physics: { behaves: "fluid" } } };
    expect(readOptics(fluid)).toMatchObject({ index: 1.333 });
    expect(readRules(fluid)).toEqual({ behaves: "fluid" });
  });

  it("alone makes no simulation of light or heat", () => {
    const { optics, heat } = mechanismOf([
      box("pool", [0, 0, 600, 300], { matter: { of: "water" } }),
      box("raft", [250, -40, 100, 80], { matter: { of: "wood" } }),
    ]);
    expect([optics, heat]).toEqual([[], []]);
  });

  it("fills a shape with a dent, and carries in both of its halves", () => {
    // a U: 200 wide on each side, with a wall of nothing between
    const outline = [
      ...[
        [0, 0],
        [200, 0],
        [200, 200],
        [400, 200],
        [400, 0],
        [600, 0],
        [600, 400],
      ],
      ...[
        [0, 400],
        [0, 0],
      ],
    ];
    const pool = drawn({
      ...{ id: "pool", type: "line", x: 0, y: 0, width: 600, height: 400 },
      points: outline,
      customData: { matter: { of: "water" } },
    });
    const session = createSession([
      pool,
      box("left", [60, -40, 80, 80], { matter: { density: 500 } }),
      box("right", [460, -40, 80, 80], { matter: { density: 500 } }),
    ]);
    run(session, 20);
    for (const id of ["left", "right"]) {
      const { y } = session.state().bodies.find((body) => body.id === id)!;
      expect(Math.abs(y)).toBeLessThan(1);
    }
  });
});

describe("a thing of matter", () => {
  it("weighs as much for heat as when it is pushed", () => {
    for (const matter of [{ name: "X" }, { of: "iron" }, { density: 300 }]) {
      const session = createSession([
        box("x", [0, 0, 40, 40], { matter, physics: { behaves: "moves" } }),
        box("floor", [-100, 60, 300, 20], { physics: { behaves: "stays" } }),
        box("fire", [900, 0, 20, 20], { heat: { is: "heater", watts: 1 } }),
      ]);
      const [body] = session.state().bodies;
      expect(session.warmth!.amounts("x")!.mass).toBeCloseTo(body.mass, 9);
    }
  });

  it("dissolves in a liquid that was brought to it", () => {
    const session = createSession([
      box("pool", [0, 0, 300, 200], {
        ...{ matter: { of: "water" }, physics: { mass: 0.2 } },
        animation: [{ at: 0, for: 1, by: [500, 0] }],
      }),
      box("salt", [600, 50, 40, 20], {
        ...{ matter: { of: "salt" }, physics: { mass: 0.01 } },
      }),
    ]);
    run(session, 3);
    const { dissolved, sediment } = session.solutions!.read("pool")!;
    expect(dissolved + sediment).toBeCloseTo(0.01, 9);
  });
});
