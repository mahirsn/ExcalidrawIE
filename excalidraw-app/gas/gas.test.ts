import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createSession } from "../scenes/session";

import { createGas, idealPressure } from "./gas";
import { readGas } from "./model";

import type { Kind } from "./gas";

const BOX = [0, 0, 400, 300] as const;
const kind = (more: Partial<Kind> = {}): Kind => ({
  ...{ id: "a", region: BOX, count: 100, temperature: 300 },
  ...{ mass: 28, radius: 4, ...more },
});
const play = (gas: ReturnType<typeof createGas>, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) {
    gas.tick(1 / 120);
  }
};
/** the mean of a number that jumps about, told once a second */
const meanOf = (
  gas: ReturnType<typeof createGas>,
  seconds: number,
  read: () => number,
) => {
  let sum = 0;
  for (let i = 0; i < seconds; i++) {
    play(gas, 1);
    sum += read();
  }
  return sum / seconds;
};

describe("a gas", () => {
  it("pushes as N·k·T/V says, when its particles are small", () => {
    for (const temperature of [150, 600]) {
      const gas = createGas(BOX, [kind({ temperature, radius: 1 })], []);
      const mean = meanOf(gas, 60, () => gas.read().pressure);
      const ideal = idealPressure(100, temperature, BOX);
      expect(Math.abs(mean / ideal - 1) < 0.04).toBe(true);
      expect(gas.read().temperature).toBeCloseTo(temperature, 6);
    }
  }, 30_000);

  it("gets warm when it is pressed together, and cold again", () => {
    const gas = createGas(BOX, [kind({ radius: 1, count: 150 })], []);
    gas.resize(200);
    play(gas, 5.2);
    expect(gas.box[2]).toBeCloseTo(200, 6);
    // T·A stays the same when it is done slowly; this is a bit too fast
    const { temperature } = gas.read();
    expect(temperature > 570 && temperature < 700).toBe(true);
    gas.resize(400);
    play(gas, 5.2);
    expect(gas.read().temperature < 360).toBe(true);
  });

  it("gets as warm as sides that are kept warm", () => {
    const gas = createGas(BOX, [kind()], []);
    gas.setSides(600);
    play(gas, 20);
    const mean = meanOf(gas, 60, () => gas.read().temperature);
    expect(Math.abs(mean / 600 - 1) < 0.05).toBe(true);
  });

  it("stays on its side of a wall until that is opened", () => {
    const gas = createGas(
      BOX,
      [
        kind({ region: [0, 0, 200, 300], temperature: 600 }),
        kind({ id: "b", region: [200, 0, 400, 300], count: 50, mass: 4 }),
      ],
      [{ id: "wall", at: 200, open: false }],
    );
    const left = [0, 0, 200, 300] as const;
    play(gas, 5);
    expect(gas.readRegion(left).count).toBe(100);
    expect(gas.readKind("a").temperature).toBeCloseTo(600, 6);
    gas.open("wall", true);
    play(gas, 15);
    const warm = { a: 0, b: 0 };
    const mean = meanOf(gas, 60, () => {
      warm.a += gas.readKind("a").temperature / 60;
      warm.b += gas.readKind("b").temperature / 60;
      return gas.readRegion(left).count;
    });
    // as many on both sides, heavy and light ones equally warm
    expect(Math.abs(mean - 75) < 5).toBe(true);
    expect(Math.abs(warm.a - warm.b) < 50).toBe(true);
    expect(gas.read().temperature).toBeCloseTo(500, 6);
  });

  it("is the same each time", () => {
    const once = () => {
      const gas = createGas(BOX, [kind()], []);
      play(gas, 2);
      return [...gas.x];
    };
    expect(once()).toEqual(once());
  });
});

describe("a drawn gas", () => {
  const part = (
    id: string,
    [x, y, width, height]: readonly number[],
    gas: Record<string, unknown>,
  ) =>
    ({
      ...{ id, type: "rectangle", x, y, width, height, angle: 0 },
      ...{ isDeleted: false, locked: false, groupIds: [], frameId: null },
      ...{ strokeColor: "#1e1e1e", backgroundColor: "transparent" },
      ...{ boundElements: null, version: 1, customData: { gas } },
    } as unknown as ExcalidrawElement);
  const parts = [
    part("box", [0, 0, 400, 300], { is: "box" }),
    part("gas", [0, 0, 190, 300], { is: "gas", count: 40 }),
    part("wall", [198, 0, 4, 300], { is: "wall" }),
    part("right", [200, 0, 200, 300], { is: "meter" }),
  ];

  it("flies through a wall only when that is tapped, and begins anew", () => {
    const session = createSession(parts);
    const run = () => {
      for (let i = 0; i < 240; i++) {
        session.tick();
      }
    };
    run();
    const { gases } = session;
    expect(gases!.read("right")!.count).toBe(0);
    expect(gases!.wallAt([200, 100], 0)).toBe("wall");
    expect(gases!.wallAt([100, 100], 0)).toBe(null);
    expect(session.opacityOf("wall")).toBe(1);
    expect(session.touchable.has("wall")).toBe(true);
    gases!.flip("wall");
    expect(session.opacityOf("wall") < 0.5).toBe(true);
    run();
    expect(gases!.read("right")!.count > 5).toBe(true);
    expect(gases!.read("box")!.count).toBe(40);
    session.reset();
    session.tick();
    expect(gases!.isOpen("wall")).toBe(false);
    expect(gases!.read("right")!.count).toBe(0);
  });

  it("is read from a document as far as it is known", () => {
    const of = (gas: unknown) => readGas({ customData: { gas } });
    expect(of({ is: "gas", count: 1e9, room: 1 })).toEqual({
      ...{ is: "gas", count: 300 },
    });
    expect(of({ is: "wall", open: true })).toEqual({ is: "wall", open: 1 });
    expect(of({ is: "bomb" })).toBe(null);
  });
});
