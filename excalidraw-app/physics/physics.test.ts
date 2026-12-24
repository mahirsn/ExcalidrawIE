import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createMotion, STIFFNESS } from "./engine";
import { readRules } from "./rules";
import { findScene, lineAt } from "./scene";

import type { XY } from "./scene";

const G = 9.81;

const shape = (
  type: "ellipse" | "rectangle",
  id: string,
  [x, y]: XY,
  width: number,
  height: number,
  more = {},
) =>
  ({
    id,
    type,
    x: x - width / 2,
    y: y - height / 2,
    width,
    height,
    angle: 0,
    ...more,
  } as unknown as ExcalidrawElement);
const ball = (id: string, middle: XY, r: number) =>
  shape("ellipse", id, middle, 2 * r, 2 * r);
const line = (id: string, points: XY[], type = "line", more = {}) =>
  ({
    ...more,
    id,
    type,
    x: points[0][0],
    y: points[0][1],
    angle: 0,
    points: points.map(([x, y]) => [x - points[0][0], y - points[0][1]]),
  } as unknown as ExcalidrawElement);

const sceneOf = (...elements: ExcalidrawElement[]) =>
  findScene(elements, Object.fromEntries(elements.map(({ id }) => [id, true])));
const play = (...elements: ExcalidrawElement[]) =>
  createMotion(sceneOf(...elements)!);

/** A ball of 20 on a rod, 200 from where it hangs. */
const pendulum = (name: string, x: number, angle: number) => {
  const at = (far: number): XY => [
    x + far * Math.sin(angle),
    far * Math.cos(angle),
  ];
  return [
    // it hangs in the air, as somebody said so
    line(`${name}-rod`, [[x, 0], at(180)], "line", {
      customData: { physics: { behaves: "rod" } },
    }),
    ball(`${name}-ball`, at(200), 20),
  ];
};

const expectNear = (got: readonly number[], wanted: readonly number[]) =>
  wanted.forEach((value, i) => expect(got[i]).toBeCloseTo(value, 3));

describe("what a drawing is made of", () => {
  it("finds a rod between a ball and the place it hangs from", () => {
    const scene = sceneOf(...pendulum("a", 100, 0))!;
    expect(scene.bodies).toMatchObject([{ middle: [100, 200], radius: 20 }]);
    expect(scene.links).toMatchObject([
      { type: "rod", from: { body: null }, to: { body: 0 } },
    ]);
  });

  it("can be drawn by hand", () => {
    const round = Array.from(
      { length: 30 },
      (_, i): XY => [
        100 + 20 * Math.cos((i / 29) * 6.2),
        210 + 20 * Math.sin((i / 29) * 6.2),
      ],
    );
    const scene = sceneOf(
      line("b", round, "freedraw"),
      line(
        "l",
        [
          [100, 0],
          [103, 90],
          [100, 192],
        ],
        "freedraw",
      ),
      shape("rectangle", "beam", [100, -10], 200, 20),
    )!;
    expect(scene.bodies).toHaveLength(1);
    expect(scene.links).toMatchObject([{ type: "rod", to: { body: 0 } }]);
  });

  it("knows a ball that lies on a line from one that hangs on it", () => {
    const scene = sceneOf(
      line("floor", [
        [0, 100],
        [300, 100],
      ]),
      ball("b", [5, 80], 20),
    )!;
    expect(scene.links).toHaveLength(0);
    expect(scene.grounds).toHaveLength(1);
  });

  it("takes a zigzag for a spring, and what is flat or locked as fixed", () => {
    const zigzag = Array.from(
      { length: 13 },
      (_, i): XY => [i % 12 ? (i % 2 ? 25 : -25) : 0, i * 12],
    );
    const scene = sceneOf(
      line("s", zigzag),
      ball("b", [0, 175], 30),
      shape("rectangle", "floor", [0, 400], 500, 20),
      shape("rectangle", "wall", [200, 200], 50, 50, { locked: true }),
    )!;
    expect(scene.links).toMatchObject([{ type: "spring" }]);
    expect(scene.bodies).toHaveLength(1);
    expect(scene.grounds).toHaveLength(2);
  });

  it("takes the text in a ball along", () => {
    const text = { id: "t", type: "text", containerId: "a-ball" };
    const elements = [
      ...pendulum("a", 0, 0),
      text as unknown as ExcalidrawElement,
    ];
    const scene = findScene(elements, { "a-rod": true, "a-ball": true })!;
    expect(scene.bodies[0].ids).toEqual(["a-ball", "t"]);
  });

  it("leaves diagrams, and things alone", () => {
    const box = shape("rectangle", "a", [0, 0], 100, 60);
    const arrow = line(
      "b",
      [
        [50, 0],
        [200, 0],
      ],
      "arrow",
    );
    expect(
      sceneOf(box, arrow, shape("rectangle", "c", [250, 0], 100, 60)),
    ).toBe(null);
    expect(sceneOf(box)).toBe(null);
  });
});

describe("the rules of a thing", () => {
  it("counts only what it knows, within limits", () => {
    const of = (physics: unknown) => readRules({ customData: { physics } });
    expect(
      of({ behaves: "stays", weight: 1e9, bounce: -1, run: "alert(1)" }),
    ).toEqual({ behaves: "stays", weight: 50, bounce: 0 });
    expect(of({ behaves: "explode", friction: "1", weight: NaN })).toEqual({});
    expect(of("no")).toEqual({});
    expect(readRules({})).toEqual({});
  });

  it("makes things what they say", () => {
    const rule = (element: ExcalidrawElement, physics: {}) => ({
      ...element,
      customData: { physics },
    });
    const [rod, weight] = pendulum("a", 0, 0);
    const box = shape("rectangle", "box", [200, 0], 50, 50);
    const flat = shape("rectangle", "flat", [0, 400], 500, 20);
    const scene = sceneOf(
      rule(rod, { behaves: "spring", stiffness: 50 }),
      weight,
      rule(box, { behaves: "stays" }),
      rule(flat, { behaves: "moves" }),
    )!;
    expect(scene.links).toMatchObject([
      { type: "spring", rules: { stiffness: 50 } },
    ]);
    expect(scene.bodies.map(({ ids }) => ids[0])).toEqual(["a-ball", "flat"]);
    expect(scene.grounds).toMatchObject([{ id: "box", shape: true }]);
    // with nothing left to move it is no scene
    expect(sceneOf(rod, rule(weight, { behaves: "stays" }))).toBe(null);
  });

  it("bounces as high as they say", () => {
    const highest = (bounce: number) => {
      const motion = play(shape("rectangle", "floor", [0, 300], 600, 20), {
        ...ball("b", [0, 70], 20),
        customData: { physics: { bounce } },
      });
      let [fallen, top] = [false, 300];
      for (let i = 0; i < 100; i++) {
        motion.advance(1 / 60);
        const [, y] = motion.bodies[0].at();
        fallen ||= y > 265;
        top = fallen ? Math.min(top, y) : top;
      }
      return (270 - top) / 200;
    };
    expect(highest(0)).toBeLessThan(0.03);
    expect(highest(0.5)).toBeCloseTo(0.25, 1);
    expect(highest(1)).toBeGreaterThan(0.93);
  });

  it("swings slower on the moon, and not at all without gravity", () => {
    const after = (gravity: number) => {
      const [rod, weight] = pendulum("a", 0, 0.1);
      const motion = play(rod, {
        ...weight,
        customData: { physics: { gravity } },
      } as ExcalidrawElement);
      let frames = 0;
      while (motion.bodies[0].at()[0] > 0 && frames < 2000) {
        motion.advance(1 / 240);
        frames++;
      }
      return frames / 240;
    };
    expect(after(1.62) / after(9.81)).toBeCloseTo(Math.sqrt(9.81 / 1.62), 1);
    expect(after(0)).toBeGreaterThan(8);
  });

  it("finds the line at a finger", () => {
    const scene = sceneOf(
      ...pendulum("a", 0, 0),
      shape("rectangle", "floor", [0, 300], 600, 20),
    )!;
    expect(lineAt(scene, [8, 90], 10)).toBe("a-rod");
    expect(lineAt(scene, [-298, 296], 10)).toBe("floor");
    expect(lineAt(scene, [100, 90], 10)).toBe(null);
  });
});

describe("how it moves", () => {
  /** The mean time of a swing, and how far it still goes. */
  const watch = (angle: number, seconds: number) => {
    const motion = play(...pendulum("a", 0, angle));
    const passed: number[] = [];
    let highest = 0;
    let last = motion.bodies[0].at()[0];
    for (let frame = 1; frame <= seconds * 240; frame++) {
      motion.advance(1 / 240);
      const [x] = motion.bodies[0].at();
      if (last > 0 && x <= 0) {
        passed.push((frame - x / (x - last)) / 240);
      }
      last = x;
      if (frame > (seconds - 4) * 240) {
        highest = Math.max(highest, x);
      }
    }
    return {
      period: (passed.at(-1)! - passed[0]) / (passed.length - 1),
      highest,
    };
  };
  // T = 2π √(I / m g L), with the ball's own inertia
  const small = 2 * Math.PI * Math.sqrt((2 ** 2 + 0.2 ** 2 / 2) / (G * 2));

  it("swings as long as the formula says", () => {
    expect(Math.abs(watch(0.05, 30).period / small - 1)).toBeLessThan(0.005);
    // 1.0732 times as long at 60 degrees, by the elliptic integral
    const { period, highest } = watch(Math.PI / 3, 20);
    expect(Math.abs(period / small / 1.0732 - 1)).toBeLessThan(0.01);
    const start = 200 * Math.sin(Math.PI / 3);
    expect(highest).toBeGreaterThan(0.95 * start);
    expect(highest).toBeLessThan(1.001 * start);
  });

  it("rolls down a slope with two thirds of g sin α", () => {
    const slope = (20 * Math.PI) / 180;
    const start: XY = [
      100 + 20 * Math.sin(slope),
      100 * Math.tan(slope) - 20 * Math.cos(slope),
    ];
    const motion = play(
      line("slope", [
        [0, 0],
        [1500, 1500 * Math.tan(slope)],
      ]),
      ball("b", start, 20),
    );
    for (let i = 0; i < 60; i++) {
      motion.advance(1 / 60);
    }
    const [x, y] = motion.bodies[0].at();
    const rolled = Math.hypot(x - start[0], y - start[1]) / 100;
    expect(rolled / ((G * Math.sin(slope)) / 3)).toBeCloseTo(1, 1);
    // it turned as far as it rolled
    const [cos, sin] = motion.parts[0].matrix();
    const turned = rolled / 0.2;
    expect(Math.cos(Math.atan2(sin, cos) - turned)).toBeGreaterThan(0.98);
  });

  it("bounces on a spring by Hooke's law", () => {
    const zigzag = Array.from(
      { length: 13 },
      (_, i): XY => [i % 12 ? (i % 2 ? 25 : -25) : 0, i * 12.5],
    );
    const motion = play(line("s", zigzag), ball("b", [0, 180], 30));
    const mass = Math.PI * 0.3 ** 2;
    const lowest: number[] = [];
    let [last, was, deepest] = [180, 0, 0];
    for (let frame = 1; frame <= 2400; frame++) {
      motion.advance(1 / 240);
      const [, y] = motion.bodies[0].at();
      if (was > 0 && y <= last) {
        lowest.push(frame / 240);
      }
      [was, last, deepest] = [y - last, y, Math.max(deepest, y)];
    }
    const period = (lowest.at(-1)! - lowest[0]) / (lowest.length - 1);
    expect(period / (2 * Math.PI * Math.sqrt(mass / STIFFNESS))).toBeCloseTo(
      1,
      1,
    );
    expect((deepest - 180) / ((200 * mass * G) / STIFFNESS)).toBeCloseTo(1, 1);
    // the drawn spring reaches from its hook to the ball
    const [a, b, c, d, e, f] = motion.parts[1].matrix();
    expectNear([a, b, c, e, f], [1, 0, 0, 0, 0]);
    expect(d * 150).toBeCloseTo(motion.bodies[0].at()[1] - 30, 1);
  });

  it("a weight that hangs from the end of a beam is tied to it there", () => {
    const { links } = sceneOf(
      shape("rectangle", "beam", [0, 0], 400, 30, {
        customData: { physics: { behaves: "moves" } },
      }),
      line("rope", [
        [150, 5],
        [150, 90],
      ]),
      ball("weight", [150, 110], 20),
    )!;
    expect(links).toMatchObject([{ from: { body: 0 }, to: { body: 1 } }]);
  });

  it("hands the hit on in Newton's cradle", () => {
    const angle = (-40 * Math.PI) / 180;
    const motion = play(
      ...pendulum("0", 0, angle),
      ...[1, 2, 3, 4].flatMap((i) => pendulum(`${i}`, i * 40, 0)),
    );
    let [last, others] = [0, 0];
    for (let i = 0; i < 80; i++) {
      motion.advance(1 / 60);
      const moved = motion.bodies.map(({ at }, n) => at()[0] - n * 40);
      last = Math.max(last, moved[4]);
      others = Math.max(others, ...moved.slice(1, 4));
    }
    const start = 200 * Math.sin(-angle);
    expect(last / start).toBeGreaterThan(0.9);
    expect(others / start).toBeLessThan(0.05);
  });

  it("holds a double pendulum together, and makes no energy", () => {
    const motion = play(
      line(
        "a",
        [
          [0, 0],
          [90, 0],
        ],
        "line",
        { customData: { physics: { behaves: "rod" } } },
      ),
      ball("A", [100, 0], 10),
      line("b", [
        [110, 0],
        [190, 0],
      ]),
      ball("B", [200, 0], 10),
    );
    for (let i = 0; i < 300; i++) {
      motion.advance(1 / 60);
      const [one] = motion.bodies.map(({ at }) => at());
      expect(Math.hypot(...one)).toBeCloseTo(100, 0);
      const energy = motion.bodies.reduce(
        (sum, { at, speed }) =>
          sum + Math.hypot(...speed()) ** 2 / 2e4 - (G * at()[1]) / 100,
        0,
      );
      expect(energy).toBeLessThan(0.1);
    }
  });

  it("piles boxes on the floor", () => {
    const motion = play(
      shape("rectangle", "floor", [0, 300], 600, 20),
      shape("rectangle", "a", [0, 200], 50, 50),
      shape("rectangle", "b", [0, 120], 50, 50),
    );
    for (let i = 0; i < 240; i++) {
      motion.advance(1 / 60);
    }
    const [a, b] = motion.bodies.map(({ at }) => at());
    expect(Math.abs(a[1] - 265)).toBeLessThan(1.5);
    expect(Math.abs(b[1] - 215)).toBeLessThan(2.5);
  });

  it("goes where it is pulled, and back to the start", () => {
    const motion = play(...pendulum("a", 0, 0));
    expect(motion.grab([100, 200], 10)).toBe(null);
    expect(motion.grab([25, 200], 10)).toBe(0);
    motion.pull([146, 141]);
    for (let i = 0; i < 90; i++) {
      motion.advance(1 / 60);
    }
    expect(motion.bodies[0].at()[0]).toBeGreaterThan(110);
    motion.release();
    motion.reset();
    expectNear(motion.bodies[0].at(), [0, 200]);
    motion.advance(1 / 60);
    expect(motion.bodies[0].at()[0]).toBeCloseTo(0, 1);
  });
});

describe("hinges, motors and gears", () => {
  const G4 = { behaves: "hinge" };
  const pin = (id: string, at: XY, physics = {}) =>
    shape("ellipse", id, at, 8, 8, {
      customData: { physics: { ...G4, ...physics } },
    });
  const run = (motion: ReturnType<typeof createMotion>, seconds: number) =>
    motion.tick(seconds);

  it("holds one thing to the page, and two to each other", () => {
    const board = shape("rectangle", "board", [100, 0], 200, 40);
    const arm = shape("rectangle", "arm", [280, 0], 200, 40);
    const scene = sceneOf(
      board,
      arm,
      pin("page", [10, 0]),
      pin("both", [190, 0]),
    )!;
    expect(scene.bodies.length).toBe(2);
    expect(scene.pins).toMatchObject([
      { id: "page", body: 0, on: null },
      { id: "both", body: 1, on: 0 },
    ]);
    const motion = createMotion(scene);
    run(motion, 2);
    expect(motion.gaps()).toBeLessThan(0.005);
    expect(motion.sound()).toBe(true);
    // the hinge between them goes where they go
    const both = motion.parts.find(({ ids }) => ids[0] === "both")!;
    expect(Math.abs(both.matrix()[5])).toBeGreaterThan(1);
  });

  it("makes a flat box an arm, but not the wall behind a wheel", () => {
    const flat = shape("rectangle", "flat", [100, 0], 200, 10);
    const floor = line("floor", [
      [-100, 80],
      [300, 80],
    ]);
    const arm = sceneOf(flat, floor, pin("p", [10, 0]))!;
    expect(arm.bodies.map(({ ids: [id] }) => id)).toEqual(["flat"]);
    expect(arm.pins!.length).toBe(1);
    const wheel = sceneOf(
      flat,
      ball("wheel", [100, 0], 30),
      pin("p", [100, 0]),
    )!;
    expect(wheel.bodies.map(({ ids: [id] }) => id)).toEqual(["wheel"]);
    expect(wheel.pins![0].on).toBe(null);
  });

  it("is nothing where nothing lies below it", () => {
    const scene = sceneOf(
      shape("rectangle", "a", [0, 0], 50, 50),
      pin("p", [200, 0]),
      line("floor", [
        [-100, 80],
        [300, 80],
      ]),
    )!;
    expect(scene.pins).toBe(undefined);
    expect(scene.bodies.length).toBe(1);
  });

  it("has a motor that is too weak for some", () => {
    const arm = () =>
      shape("rectangle", "arm", [30, 0], 80, 40, {
        customData: { physics: { mass: 2 } },
      });
    // it takes 2 · 9.81 · 0.3 = 5.9 N·m
    const weak = play(
      arm(),
      pin("p", [0, 0], { motorSpeed: -1, motorTorque: 5 }),
    );
    const strong = play(
      arm(),
      pin("p", [0, 0], { motorSpeed: -1, motorTorque: 7 }),
    );
    run(weak, 0.5);
    run(strong, 0.5);
    expect(weak.readPin("p")!.angle).toBeGreaterThan(0.05);
    expect(strong.readPin("p")!.angle).toBeLessThan(-0.05);
  });

  it("changes while it runs, and begins anew as it was drawn", () => {
    const motion = play(
      ball("wheel", [0, 0], 50),
      pin("p", [0, 0], { motorSpeed: 2 }),
    );
    run(motion, 0.5);
    expect(motion.readPin("p")!.speed).toBeCloseTo(2, 3);
    expect(motion.change("p", "motorSpeed", -3)).toBe(true);
    run(motion, 0.5);
    expect(motion.readPin("p")!.speed).toBeCloseTo(-3, 3);
    expect(motion.change("p", "friction", 1)).toBe(false);
    motion.reset();
    run(motion, 0.5);
    expect(motion.readPin("p")!.speed).toBeCloseTo(2, 3);
  });

  it("knows gears by their teeth, where they touch", () => {
    const gear = (id: string, x: number, r: number, physics: object) =>
      shape("ellipse", id, [x, 0], 2 * r, 2 * r, { customData: { physics } });
    const three = (far: number) =>
      sceneOf(
        gear("a", 0, 20, { teeth: 10 }),
        gear("b", 60 + far, 40, { teeth: 30 }),
        gear("c", 0, 20, {}),
        pin("p", [0, 0], {}),
        pin("q", [60 + far, 0]),
      )!;
    // the upper of two on one axis has no teeth
    expect(three(0).gears).toBe(undefined);
    const two = (far: number) =>
      sceneOf(
        gear("a", 0, 20, { teeth: 10 }),
        gear("b", 60 + far, 40, { teeth: 30 }),
        pin("p", [0, 0], { motorSpeed: 3 }),
        pin("q", [60 + far, 0]),
      )!;
    expect(two(0).gears).toEqual([{ pins: [0, 1], ratio: 3 }]);
    expect(two(40).gears).toBe(undefined);
    const motion = createMotion(two(0));
    run(motion, 1);
    expect(motion.readPin("q")!.speed).toBeCloseTo(-1, 2);
  });
});
