import { newElement } from "@excalidraw/element";
import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { eraseAlong } from "../eraser/erase";

import { createGases } from "./scene";

import type { XY } from "./edges";

const base = { angle: 0, isDeleted: false, groupIds: [], x: 0, y: 0 };
const line = (id: string, points: readonly XY[], gas?: object) =>
  ({
    ...{ ...base, id, type: "line", width: 0, height: 0, points },
    ...{ strokeColor: "#1e1e1e", backgroundColor: "transparent" },
    ...(gas && { customData: { gas } }),
  } as unknown as ExcalidrawElement);

const HALF = 14;
/** An ellipse around `x`, whole or open at the side of the channel. */
const chamber = (id: string, x: number, gas: object, isOpen: boolean) => {
  const toChannel = x < 0 ? 0 : Math.PI;
  const gap = isOpen ? Math.asin(HALF / 100) : 0;
  const points = Array.from({ length: 65 }, (_, i): XY => {
    const at = toChannel + gap + ((2 * Math.PI - 2 * gap) * i) / 64;
    return [x + 120 * Math.cos(at), 100 * Math.sin(at)];
  });
  return line(id, points, { is: "chamber", radius: 3, ...gas });
};
const channel = [
  line("above", [
    [-40, -HALF],
    [40, -HALF],
  ]),
  line("below", [
    [-40, HALF],
    [40, HALF],
  ]),
];
const [LEFT, RIGHT] = [-158, 158];
const H2 = { mass: 2, count: 100 };
const O2 = { mass: 32, count: 100 };

const play = (...things: ExcalidrawElement[]) => {
  const gases = createGases(things, () => undefined)!;
  let steps = 0;
  return {
    gases,
    run: (seconds: number) => {
      for (let i = 0; i < seconds * 120; i++) {
        gases.tick(1 / 120, ++steps);
      }
    },
  };
};

describe("two chambers and a channel", () => {
  it.each([
    ["both are whole", false, false],
    ["only one end is open", true, false],
  ])("keep their gases apart while %s", (_, left, right) => {
    const { gases, run } = play(
      chamber("a", LEFT, H2, left),
      chamber("b", RIGHT, O2, right),
      ...channel,
    );
    run(8);
    expect(gases.read("b")).toMatchObject({ count: 100, share: 1 });
    expect(gases.read("a")!.share).toBe(1);
    expect(gases.view()[0].discs).toHaveLength(200);
  });

  it("mix when both ends are open, and nothing gets lost", () => {
    const { gases, run } = play(
      chamber("a", LEFT, H2, true),
      chamber("b", RIGHT, O2, true),
      ...channel,
    );
    const warm = gases.read("a")!.temperature;
    expect(warm).toBeCloseTo(300, 6);
    run(60);
    let [first, second, count] = [0, 0, 0];
    for (let i = 0; i < 40; i++) {
      run(1);
      first += gases.read("a")!.share! / 40;
      second += gases.read("b")!.share! / 40;
      count += gases.read("a")!.count / 40;
    }
    // chance leaves some of it: 1 of 14 for a hundred at a time
    expect(first).toBeGreaterThan(0.4);
    expect(first).toBeLessThan(0.6);
    expect(second).toBeGreaterThan(0.4);
    expect(second).toBeLessThan(0.6);
    expect(count).toBeGreaterThan(85);
    expect(gases.view()[0].discs).toHaveLength(200);
  }, 60_000);

  it("evens out what is pressed harder", () => {
    const { gases, run } = play(
      chamber("a", LEFT, { mass: 28, count: 200 }, true),
      chamber("b", RIGHT, { mass: 28, count: 40 }, true),
      ...channel,
    );
    const before = gases.read("a")!.pressure / gases.read("b")!.pressure;
    expect(before).toBeCloseTo(5, 1);
    run(60);
    const after = gases.read("a")!.pressure / gases.read("b")!.pressure;
    expect(after).toBeLessThan(1.6);
    expect(gases.view()[0].discs).toHaveLength(240);
  }, 30_000);

  it("opens a wall by a tap", () => {
    const { gases, run } = play(
      chamber("a", LEFT, H2, true),
      chamber("b", RIGHT, O2, true),
      ...channel,
      line(
        "gate",
        [
          [0, -HALF],
          [0, HALF],
        ],
        { is: "wall" },
      ),
    );
    run(8);
    expect(gases.read("b")!.share).toBe(1);
    expect(gases.wallAt([2, 0], 4)).toBe("gate");
    gases.flip("gate");
    run(15);
    expect(gases.read("b")!.share).toBeLessThan(1);
  });
});

describe("two ellipses and a rectangle under the area eraser", () => {
  const shape = (
    id: string,
    type: "ellipse" | "rectangle",
    [x, y, width, height]: readonly number[],
    gas?: object,
  ) => {
    const made = newElement({
      ...{ type, x, y, width, height, strokeWidth: 2 },
      ...(gas && { customData: { gas: { is: "chamber", radius: 3, ...gas } } }),
    });
    return { ...made, id } as ExcalidrawElement;
  };
  const drawn = [
    shape("a", "ellipse", [35, 70, 230, 240], { mass: 2, count: 100 }),
    shape("b", "ellipse", [315, 70, 230, 240], { mass: 32, count: 100 }),
    shape("channel", "rectangle", [265, 174, 50, 32]),
  ];
  const state = { kind: "part", size: 20, highlighterOnly: false } as const;
  const rub = (elements: readonly ExcalidrawElement[], x: number) =>
    eraseAlong(elements, [x, 190], [x, 190], 10, state, () => {}) ?? elements;
  const after = (elements: readonly ExcalidrawElement[], seconds: number) => {
    const { gases, run } = play(
      ...elements.filter(({ isDeleted }) => !isDeleted),
    );
    const start = gases.view()[0].discs.length;
    run(seconds);
    const told = gases
      .tell()
      .map((one) => (one as unknown as { share: number }).share);
    return { told, start, left: gases.view()[0].discs.length };
  };

  it("holds both gases while one end is shut", () => {
    const { told, start, left } = after(rub(drawn, 265), 10);
    expect(told).toEqual([1, 1]);
    expect([start, left]).toEqual([200, 200]);
  }, 30_000);

  it("lets them through once both ends are cut, and out nowhere", () => {
    const { told, start, left } = after(rub(rub(drawn, 265), 315), 40);
    expect(told).toHaveLength(2);
    told.forEach((share) => expect(share).toBeLessThan(0.95));
    expect([start, left]).toEqual([200, 200]);
  }, 60_000);
});
