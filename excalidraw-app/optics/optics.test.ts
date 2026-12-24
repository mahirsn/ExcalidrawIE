import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readOptics } from "./model";
import { circleOf } from "./surfaces";
import { COLORS, imageOf, indexAt, thingsOf, trace } from "./trace";

import type { XY } from "./surfaces";

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;

const thing = (
  type: string,
  id: string,
  [x, y, width, height]: readonly number[],
  optics: object,
  more: object = {},
) =>
  ({
    ...{ id, type, x, y, width, height, angle: 0, isDeleted: false },
    ...{ customData: { optics }, ...more },
  } as unknown as ExcalidrawElement);
const line = (
  id: string,
  points: readonly XY[],
  optics: object,
  type = "line",
) =>
  thing(type, id, [points[0][0], points[0][1], 0, 0], optics, {
    points: points.map(([x, y]) => [x - points[0][0], y - points[0][1]]),
  });
/** Light from a place, at so many degrees down from the right. */
const beam = (at: XY, angle: number, more: object = {}) =>
  line(
    "beam",
    [
      [at[0] - 50 * Math.cos(rad(angle)), at[1] - 50 * Math.sin(rad(angle))],
      at,
    ],
    { is: "source", ...more },
  );
const run = (...elements: ExcalidrawElement[]) => trace(thingsOf(elements));
const angleOf = ({ from, to }: { from: XY; to: XY }) =>
  deg(Math.atan2(to[1] - from[1], to[0] - from[0]));
/** The brightest way that leaves. */
const out = (light: ReturnType<typeof run>) =>
  light.pieces
    .filter(({ isLast }) => isLast)
    .sort((a, b) => b.intensity - a.intensity)[0];
const arc = (
  middle: XY,
  radius: number,
  from: number,
  to: number,
  count = 41,
) =>
  Array.from({ length: count }, (_, i): XY => {
    const angle = rad(from + ((to - from) * i) / (count - 1));
    return [
      middle[0] + radius * Math.cos(angle),
      middle[1] + radius * Math.sin(angle),
    ];
  });

describe("what a document says", () => {
  it("counts only what is known, within its limits", () => {
    const of = (optics: unknown) => readOptics({ customData: { optics } });
    expect(of({ is: "bomb" })).toBe(null);
    expect(of("glass")).toBe(null);
    expect(of({ is: "glass", index: 99, focal: 3, abbe: "x" })).toEqual({
      is: "glass",
      index: 4,
    });
  });
  it("finds the circle of a stroke, and none in a straight line", () => {
    const { middle, radius } = circleOf(arc([10, 20], 200, 150, 210))!;
    expect(middle[0]).toBeCloseTo(10);
    expect(middle[1]).toBeCloseTo(20);
    expect(radius).toBeCloseTo(200);
    expect(
      circleOf([
        [0, 0],
        [50, 0.1],
        [100, 0],
      ]),
    ).toBe(null);
  });
});

describe("mirrors", () => {
  it("give light back at the same angle, one after the other", () => {
    const one = run(
      beam([0, 0], 30),
      line(
        "m",
        [
          [-500, 100],
          [900, 100],
        ],
        { is: "mirror" },
      ),
    );
    expect(angleOf(out(one))).toBeCloseTo(-30);
    // two at a right angle send it back where it came from
    const two = run(
      beam([0, 0], 20),
      line(
        "a",
        [
          [300, -400],
          [300, 400],
        ],
        { is: "mirror" },
      ),
      line(
        "b",
        [
          [-400, 200],
          [300, 200],
        ],
        { is: "mirror", reflects: 0.5 },
      ),
    );
    expect(Math.abs(angleOf(out(two)))).toBeCloseTo(160);
    expect(out(two).intensity).toBeCloseTo(0.5);
    expect(two.absorbed).toBeCloseTo(0.5);
  });
  it("stop at some time between two that face each other", () => {
    const light = run(
      beam([0, 0], 1),
      line(
        "a",
        [
          [200, -900],
          [200, 90_000],
        ],
        { is: "mirror" },
      ),
      line(
        "b",
        [
          [-200, -900],
          [-200, 90_000],
        ],
        { is: "mirror" },
      ),
    );
    expect(light.isCut).toBe(true);
    expect(light.pieces.length).toBeLessThan(400);
  });
  it("of a circle bring light together at half its radius", () => {
    const light = run(
      beam([0, 0], 0, { rays: 5, beam: 20 }),
      line("m", arc([0, 0], 400, -30, 30), { is: "mirror" }),
    );
    const image = imageOf(light, "beam", "m")!;
    expect(image.isReal).toBe(true);
    expect(Math.abs(image.at[0] - 200)).toBeLessThan(0.2);
    // and from three points alone
    const three = run(
      beam([0, 0], 0, { rays: 5, beam: 20 }),
      line("m", arc([0, 0], 400, -30, 30, 3), { is: "mirror" }),
    );
    expect(imageOf(three, "beam", "m")!.at[0]).toBeCloseTo(image.at[0]);
    // seen from outside it only seems to come from there
    const bulging = imageOf(
      run(
        beam([-600, 0], 0, { rays: 5, beam: 20 }),
        line("m", arc([0, 0], 400, 150, 210), { is: "mirror" }),
      ),
      "beam",
      "m",
    )!;
    expect(bulging.isReal).toBe(false);
    expect(Math.abs(bulging.at[0] + 200)).toBeLessThan(0.2);
  });
});

describe("glass", () => {
  it("bends light by Snell's law, and a slab only shifts it", () => {
    const light = run(
      beam([0, 0], 40),
      thing("rectangle", "g", [-500, 100, 2000, 80], { is: "glass" }),
    );
    const [, within] = light.pieces;
    const inner = Math.asin(Math.sin(rad(50)) / 1.5);
    expect(90 - angleOf(within)).toBeCloseTo(deg(inner));
    const last = out(light);
    expect(angleOf(last)).toBeCloseTo(40);
    // sideways: d·sin(α − β)/cos β
    const [x, y] = last.from;
    expect(x * Math.sin(rad(40)) - y * Math.cos(rad(40))).toBeCloseTo(
      (-80 * Math.sin(rad(50) - inner)) / Math.cos(inner),
    );
  });
  it("keeps light in beyond the critical angle, and only there", () => {
    const from = (angle: number) =>
      run(
        // from inside, upwards, so far from the upright
        beam([0, 0], angle - 90),
        thing("rectangle", "g", [-3000, -100, 6000, 300], { is: "glass" }),
      ).pieces;
    const critical = deg(Math.asin(1 / 1.5));
    expect(from(critical - 0.1).some(({ isLast }) => isLast)).toBe(true);
    const [, back] = from(critical + 0.1);
    expect(back.intensity).toBeCloseTo(1);
    expect(angleOf(back)).toBeCloseTo(90 - critical - 0.1);
  });
  it("gives back 4 % at each edge, and loses nothing", () => {
    const light = run(
      beam([0, 0], 0),
      thing("rectangle", "g", [100, -200, 50, 400], { is: "glass" }),
    );
    const [, within] = light.pieces;
    expect(within.intensity).toBeCloseTo(0.96, 6);
    const left = light.pieces
      .filter(({ isLast }) => isLast)
      .reduce((sum, { intensity }) => sum + intensity, 0);
    expect(left + light.absorbed).toBeCloseTo(1, 9);
  });
  it("of a prism turns light the least as the formula says", () => {
    // 60°, n = 1.5: δ = 2·asin(n·sin 30°) − 60°
    const [h, w] = [173.205081, 100];
    const prism = line(
      "g",
      [
        [0, -h],
        [w, 0],
        [-w, 0],
        [0, -h],
      ],
      { is: "glass" },
    );
    const least = 2 * deg(Math.asin(0.75)) - 60;
    const light = run(beam([-200, -30], -least / 2), prism);
    const through = light.pieces.find(
      ({ isLast, intensity }) => isLast && intensity > 0.8,
    )!;
    expect(angleOf(through)).toBeCloseTo(least / 2);
  });
  it("parts white light, violet the most", () => {
    const [h, w] = [173.205081, 100];
    const light = run(
      beam([-200, -30], -24),
      line(
        "g",
        [
          [0, -h],
          [w, 0],
          [-w, 0],
          [0, -h],
        ],
        {
          ...{ is: "glass", index: 1.62, abbe: 36 },
        },
      ),
    );
    const angles = COLORS.map((color) =>
      angleOf(
        light.pieces
          .filter(({ isLast, wavelength }) => isLast && wavelength === color)
          .sort((a, b) => b.intensity - a.intensity)[0],
      ),
    );
    expect(angles).toEqual([...angles].sort((a, b) => a - b));
    expect(angles.at(-1)! - angles[0]).toBeGreaterThan(2);
    const flint = { is: "glass", index: 1.62, abbe: 36 } as const;
    expect(indexAt(flint, 486.1) - indexAt(flint, 656.3)).toBeCloseTo(
      0.62 / 36,
      6,
    );
  });
  it("of a ball brings light together where the formula says", () => {
    // f = n·D/(4·(n − 1)) from its middle, near the axis
    const light = run(
      beam([-400, 0], 0, { rays: 5, beam: 4 }),
      thing("ellipse", "g", [-100, -100, 200, 200], { is: "glass" }),
    );
    const last = light.pieces.filter(
      ({ isLast, intensity, from, to }) =>
        isLast && intensity > 0.15 && to[0] > from[0],
    );
    for (const { from, to } of last.filter(({ from }) => from[1])) {
      const share = -from[1] / (to[1] - from[1]);
      const x = from[0] + (to[0] - from[0]) * share;
      expect(Math.abs(x - 150)).toBeLessThan(0.1);
    }
    expect(last.length).toBe(5);
  });
  it("that touches other glass is one with it", () => {
    const light = run(
      beam([0, 0], 30),
      thing("rectangle", "a", [100, -500, 100, 1000], { is: "glass" }),
      thing("rectangle", "b", [200, -500, 100, 1000], { is: "glass" }),
    );
    // of the same kind there is no edge between them
    expect(out(light).intensity).toBeGreaterThan(0.9);
    const inner = light.pieces.filter(
      ({ intensity, isLast }) => !isLast && intensity > 0.9,
    );
    expect(angleOf(inner[1])).toBeCloseTo(angleOf(inner[2]));
    // water into glass: as if there were nothing between
    const water = run(
      beam([0, 0], 30),
      thing("rectangle", "a", [100, -500, 100, 1000], {
        ...{ is: "glass", index: 1.33 },
      }),
      thing("rectangle", "b", [200, -500, 100, 1000], {
        ...{ is: "glass", index: 2 },
      }),
    ).pieces.filter(({ intensity }) => intensity > 0.8);
    expect(Math.sin(rad(angleOf(water[2]))) * 2).toBeCloseTo(0.5);
  });
});

describe("an ideal thin lens", () => {
  const lens = (focal: number) =>
    line(
      "l",
      [
        [300, -200],
        [300, 200],
      ],
      { is: "lens", focal },
    );
  const from = (x: number, y: number) =>
    beam([x, y], 0, { rays: 7, spread: 20 });
  it("makes the image that 1/f = 1/a + 1/b says", () => {
    const image = imageOf(run(from(0, 40), lens(100)), "beam", "l")!;
    // a = 300: b = 150, upside down, half as big
    expect(image.at[0]).toBeCloseTo(450);
    expect(image.at[1]).toBeCloseTo(-20);
    expect([image.isReal, image.blur < 1e-6]).toEqual([true, true]);
  });
  it("magnifies what is nearer than its focus, and that isn't real", () => {
    const image = imageOf(run(from(250, 10), lens(100)), "beam", "l")!;
    expect(image.at[0]).toBeCloseTo(200);
    expect(image.at[1]).toBeCloseTo(20);
    expect(image.isReal).toBe(false);
  });
  it("that spreads light makes a small upright one", () => {
    const image = imageOf(run(from(0, 40), lens(-150)), "beam", "l")!;
    expect(image.at[0]).toBeCloseTo(200);
    expect(image.at[1]).toBeCloseTo(40 / 3);
    expect(image.isReal).toBe(false);
  });
  it("has none at its focus", () => {
    expect(imageOf(run(from(200, 0), lens(100)), "beam", "l")).toBe(null);
  });
});

describe("screens and walls", () => {
  it("tell what comes, and let nothing by", () => {
    const light = run(
      beam([0, 0], 0, { rays: 3, beam: 100 }),
      line(
        "w",
        [
          [100, 40],
          [100, 400],
        ],
        { is: "wall" },
      ),
      line(
        "s",
        [
          [300, -100],
          [300, 100],
        ],
        { is: "screen" },
      ),
    );
    const there = light.arrivals.get("s")!;
    expect(there.map(({ along }) => along)).toEqual([0.25, 0.5]);
    expect(light.absorbed).toBeCloseTo(1 / 3);
    expect(light.pieces.some(({ isLast }) => isLast)).toBe(false);
  });
});
