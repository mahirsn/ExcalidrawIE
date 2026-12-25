import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createMotion } from "./engine";
import { lengthOf } from "./rope";
import { findScene } from "./scene";
import { alsoOf, setRules, withRules } from "./setRules";

import type { Rules } from "./rules";
import type { XY } from "./scene";

const element = (id: string, physics: Rules | null, more: object) =>
  ({
    ...{ id, angle: 0, groupIds: [], strokeWidth: 2 },
    ...(physics && { customData: { physics } }),
    ...more,
  } as unknown as ExcalidrawElement);
const shape = (
  id: string,
  [x, y]: XY,
  [width, height]: XY,
  more = {},
  physics: Rules | null = null,
) =>
  element(id, physics, {
    ...{ type: "rectangle", x: x - width / 2, y: y - height / 2 },
    ...{ width, height, ...more },
  });
const line = (
  id: string,
  points: XY[],
  physics: Rules | null = null,
  more = {},
) =>
  element(id, physics, {
    ...{ type: "line", x: points[0][0], y: points[0][1] },
    points: points.map(([x, y]) => [x - points[0][0], y - points[0][1]]),
    ...more,
  });
const sceneOf = (...elements: ExcalidrawElement[]) =>
  findScene(elements, Object.fromEntries(elements.map(({ id }) => [id, true])));
const play = (...elements: ExcalidrawElement[]) =>
  createMotion(sceneOf(...elements)!);
type Motion = ReturnType<typeof play>;
const run = (motion: Motion, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) {
    motion.tick(1 / 60);
  }
};
const pathOf = (motion: Motion, id: string) =>
  motion.parts.find(({ ids }) => ids[0] === id)!.path!();

const FLOOR = shape("floor", [0, 410], [2000, 20]);
const inGroup = { groupIds: ["g"] };

describe("a group", () => {
  const hammer = [
    shape("head", [30, 0], [100, 40], inGroup),
    shape("handle", [0, 120], [20, 200], inGroup),
  ];

  it("is one body, with its middle where its mass is", () => {
    const scene = sceneOf(...hammer, FLOOR)!;
    expect(scene.bodies).toHaveLength(1);
    const [{ ids, parts, middle }] = scene.bodies;
    expect(ids).toEqual(["head", "handle"]);
    expect(parts).toHaveLength(2);
    // 4000 at 0 and 4000 at 120
    expect(middle[1]).toBeCloseTo(60, 6);
  });

  it("turns as heavy as each of its parts is, where that is", () => {
    const square = (id: string, y: number, mass: number) =>
      shape(id, [20, y], [40, 40], inGroup, { mass, gravity: 0, torque: 0.01 });
    const turned = (upper: number, lower: number) => {
      const motion = play(
        ...[square("a", 20, upper), square("b", 62, lower)],
        shape("floor", [0, 2000], [2000, 20]),
      );
      const { at, inertia, mass } = motion.read("a")!;
      run(motion, 1);
      return { y: at[1], inertia, mass, spin: motion.read("a")!.spin };
    };
    const heavy = turned(0.6, 0.2);
    // the theorem of the parallel axes
    const inertia =
      (0.8 * 2 * 0.4 ** 2) / 12 + 0.6 * 0.105 ** 2 + 0.2 * 0.315 ** 2;
    expect(heavy.mass).toBeCloseTo(0.8, 9);
    expect(heavy.y).toBeCloseTo(0.305, 6);
    expect(heavy.inertia).toBeCloseTo(inertia, 6);
    expect(heavy.spin).toBeCloseTo(0.01 / inertia, 3);
    const other = turned(0.2, 0.6);
    expect(other.y).toBeCloseTo(0.515, 6);
    expect(other.inertia).toBeCloseTo(inertia, 6);
  });

  it("falls and turns as one", () => {
    const motion = play(...hammer, FLOOR);
    expect(motion.parts.filter(({ ids }) => ids[0] !== "floor")).toHaveLength(
      1,
    );
    run(motion, 0.5);
    // ½·g·t² = 1.226 m
    expect(motion.bodies[0].at()[1]).toBeCloseTo(60 + 122.6, 0);
    run(motion, 4);
    // it lies on its side, and nothing of it is below the floor
    expect(motion.bodies[0].at()[1]).toBeGreaterThan(330);
    expect(motion.bodies[0].at()[1]).toBeLessThan(400);
  });

  it("weighs as much as all of it", () => {
    const heavy = sceneOf(...hammer, FLOOR)!;
    const motion = createMotion(heavy);
    expect(motion.read("handle")?.mass).toBeCloseTo(0.8, 6);
  });

  it("adds up the masses that were said, and shares one that is set", () => {
    const said = hammer.map((one, i) => setRules(one, { mass: [0.6, 0.2][i] }));
    const massIn = (all: readonly ExcalidrawElement[]) =>
      createMotion(sceneOf(...all, FLOOR)!).read("handle")?.mass;
    expect(massIn(said)).toBeCloseTo(0.8, 6);
    // the other one weighs as drawn, 0.4 kg
    expect(massIn([said[0], hammer[1]])).toBeCloseTo(1, 6);
    expect(massIn(withRules(said, ["head"], { mass: 3 }))).toBeCloseTo(3, 6);
    // by how heavy it is drawn again, without what was said
    expect(massIn(withRules(said, ["head"], { weight: 1 }))).toBeCloseTo(
      0.8,
      6,
    );
  });

  it("takes lines and texts along, and lets a wheel stay round", () => {
    const wheel = sceneOf(
      shape("wheel", [0, 0], [100, 100], { type: "ellipse", ...inGroup }),
      line(
        "spoke",
        [
          [-40, 0],
          [40, 0],
        ],
        null,
        inGroup,
      ),
      element("name", null, { type: "text", ...inGroup }),
      FLOOR,
    )!;
    expect(wheel.bodies).toMatchObject([
      { ids: ["wheel", "spoke", "name"], radius: 50 },
    ]);
    const lolly = sceneOf(
      shape("ball", [0, 0], [60, 60], { type: "ellipse", ...inGroup }),
      line(
        "stick",
        [
          [0, 30],
          [0, 130],
        ],
        null,
        inGroup,
      ),
      FLOOR,
    )!;
    expect(lolly.links).toHaveLength(0);
    expect(lolly.bodies[0].parts).toHaveLength(2);
  });

  it("stays as a whole if some of it is fixed, or all of it is a floor", () => {
    const [head, handle] = hammer;
    const ball = shape("ball", [300, 0], [40, 40], { type: "ellipse" });
    const locked = { ...handle, locked: true } as ExcalidrawElement;
    expect(sceneOf(head, locked, ball)!.bodies).toHaveLength(1);
    const flat = [0, 200].map((y) =>
      shape(`flat-${y}`, [0, y], [400, 20], inGroup),
    );
    expect(sceneOf(...flat, ball)!.grounds).toHaveLength(2);
  });

  it("is told as one whether it moves", () => {
    expect(alsoOf(hammer, ["handle"], { behaves: "stays" })).toEqual([
      "head",
      "handle",
    ]);
    expect(alsoOf(hammer, ["handle"], { weight: 2 })).toEqual(["handle"]);
  });

  it("floats by all of its parts", () => {
    const motion = play(
      shape("sea", [0, 300], [2000, 400], {}, { behaves: "fluid" }),
      shape("left", [-60, 80], [60, 60], inGroup, { density: 500 }),
      shape("right", [60, 80], [60, 60], inGroup),
      shape("deck", [0, 45], [180, 10], inGroup),
    );
    run(motion, 20);
    // half of what weighs half as much as water is under it
    expect(motion.read("left")!.under).toBeCloseTo(0.5, 1);
  });
});

describe("a plain line", () => {
  const ball = shape("ball", [0, 200], [40, 40], { type: "ellipse" });
  const drawn: XY[] = [
    [0, 0],
    [0, 180],
  ];

  it("doesn't hold what it touches, with nothing at its other end", () => {
    const scene = sceneOf(line("l", drawn), ball)!;
    expect(scene.links).toHaveLength(0);
    expect(scene.grounds).toMatchObject([{ id: "l", loose: true }]);
  });

  it("holds it to what stays", () => {
    const beam = shape("beam", [0, -10], [300, 20]);
    expect(sceneOf(beam, line("l", drawn), ball)!.links).toMatchObject([
      { type: "rod", from: { hung: true }, to: { body: 0 } },
    ]);
  });

  it("becomes a rope or rod that is fixed where people say", () => {
    const rope = setRules(line("l", drawn), { behaves: "rope" });
    expect(sceneOf(rope, ball)!.links).toMatchObject([
      { type: "rope", from: { free: true }, to: { body: 0 } },
    ]);
    const fixed = setRules(rope, { fixed: [0] });
    expect(sceneOf(fixed, ball)!.links[0].from.free).toBeUndefined();
  });
});

describe("a rope", () => {
  const ROPE: Rules = { behaves: "rope", fixed: [0] };
  const ball = (x: number, y: number, id = "ball") =>
    shape(id, [x, y], [40, 40], { type: "ellipse" });

  it("tells its own length, not how far its ends are apart", () => {
    const motion = play(
      line(
        "r",
        [
          [0, 0],
          [90, 90],
          [0, 180],
        ],
        ROPE,
      ),
      ball(0, 200),
    );
    expect(motion.readLink("r")!.length).toBeCloseTo(2.5456, 1);
    run(motion, 6);
    expect(motion.readLink("r")!.length).toBeCloseTo(2.5456, 1);
  });

  it("may be short, if somebody says that it is one", () => {
    const short: XY[] = [
      [0, 0],
      [0, 12],
    ];
    const at = ball(0, 32);
    expect(sceneOf(line("r", short, ROPE), at)!.links).toHaveLength(1);
    expect(sceneOf(line("r", short), at)!.links).toHaveLength(0);
  });

  it("hangs down while it is slack, and is as long as ever", () => {
    // 3 m of it between two places 2 m apart
    const motion = play(
      line(
        "r",
        [
          [0, 0],
          [100, 111.8],
          [200, 0],
        ],
        {
          ...ROPE,
          fixed: [0, 1],
        },
      ),
      ball(900, 0),
    );
    run(motion, 10);
    const path = pathOf(motion, "r");
    expect(lengthOf(path) / 300).toBeCloseTo(1, 2);
    // a catenary of 3 m over 2 m hangs 1.0002 m down
    expect(Math.max(...path.map(([, y]) => y)) / 100).toBeCloseTo(1, 1);
  });

  it("is straight when something pulls, and never longer", () => {
    const motion = play(
      line(
        "r",
        [
          [0, 0],
          [180, 0],
        ],
        ROPE,
      ),
      ball(200, 0),
    );
    let longest = 0;
    for (let i = 0; i < 300; i++) {
      motion.tick(1 / 60);
      const [from, to] = [pathOf(motion, "r")[0], pathOf(motion, "r").at(-1)!];
      longest = Math.max(longest, Math.hypot(to[0] - from[0], to[1] - from[1]));
    }
    expect(longest).toBeLessThan(181);
    expect(longest).toBeGreaterThan(179);
  });

  it("has no belly between two places as far apart as it is long", () => {
    const motion = play(
      line(
        "r",
        [
          [0, 0],
          [300, 0],
        ],
        { behaves: "rope", fixed: [0, 1] },
      ),
      ball(900, 0),
    );
    run(motion, 5);
    pathOf(motion, "r").forEach(([, y]) => expect(Math.abs(y)).toBeLessThan(1));
  });

  it("falls with what is on it if nothing holds it", () => {
    const motion = play(
      line(
        "r",
        [
          [0, 0],
          [0, 180],
        ],
        { behaves: "rope", fixed: [] },
      ),
      ball(0, 200),
      FLOOR,
    );
    run(motion, 5);
    expect(motion.bodies[0].at()[1]).toBeCloseTo(380, 0);
    // it lies on the floor, and not below it
    const path = pathOf(motion, "r");
    path.forEach(([, y]) => expect(y).toBeLessThan(402));
    expect(path[0][1]).toBeGreaterThan(300);
  });

  it("holds two that move to each other", () => {
    const motion = play(
      line(
        "r",
        [
          [20, 0],
          [180, 0],
        ],
        { behaves: "rope" },
      ),
      shape("held", [0, 0], [40, 40], { type: "ellipse" }, { speedX: -3 }),
      ball(200, 0),
    );
    let most = 0;
    for (let i = 0; i < 120; i++) {
      motion.tick(1 / 60);
      const [a, b] = motion.bodies.map(({ at }) => at());
      most = Math.max(most, Math.hypot(a[0] - b[0], a[1] - b[1]));
    }
    // from middle to middle, if both ends turned outwards
    expect(most).toBeLessThan(203);
  });

  it("can be fixed in its middle", () => {
    const motion = play(
      line(
        "r",
        [
          [-180, 0],
          [180, 0],
        ],
        { behaves: "rope", fixed: [0.5] },
      ),
      ball(-200, 0, "a"),
      ball(200, 0, "b"),
    );
    run(motion, 10);
    const path = pathOf(motion, "r");
    expect(path[Math.round((path.length - 1) / 2)][0]).toBeCloseTo(0, 0);
    motion.bodies.forEach(({ at }) => {
      const [x, y] = at();
      expect(Math.hypot(x, y)).toBeLessThan(203);
    });
  });

  it("goes back to where it was drawn", () => {
    const motion = play(
      line(
        "r",
        [
          [0, 0],
          [180, 0],
        ],
        ROPE,
      ),
      ball(200, 0),
    );
    run(motion, 1);
    motion.reset();
    pathOf(motion, "r").forEach(([, y]) => expect(y).toBeCloseTo(0, 6));
  });
});
