import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { attached, isOver } from "./attach";
import { createSession } from "./session";
import { toldToMove } from "./things";

import type { Session } from "./session";

/**
 * A scene that is changed while it plays is measured against one that nobody
 * touched: what has nothing to do with the change goes the very same way.
 */
const drawn = (
  id: string,
  [x, y, width, height]: readonly number[],
  customData: Record<string, unknown>,
  more: Record<string, unknown> = {},
) =>
  ({
    ...{ angle: 0, isDeleted: false, groupIds: [], boundElements: null },
    ...{ strokeColor: "#1e1e1e", backgroundColor: "transparent" },
    ...{ frameId: null, locked: false, type: "rectangle" },
    ...{ id, x, y, width, height, customData, ...more },
  } as unknown as ExcalidrawElement);
const line = (
  id: string,
  [[x, y], ...rest]: readonly (readonly [number, number])[],
  customData: Record<string, unknown>,
) =>
  drawn(id, [x, y, 0, 0], customData, {
    type: "line",
    points: [[0, 0], ...rest.map(([a, b]) => [a - x, b - y])],
  });
const run = (session: Session, steps: number) => {
  for (let i = 0; i < steps; i++) {
    session.tick();
  }
  return session;
};
/** Goes on with another drawing, as the host does it. */
const changed = (session: Session, elements: ExcalidrawElement[]) => {
  const next = createSession(elements);
  next.takeOver(session.hold());
  return next;
};
const bodyOf = (session: Session, id: string) =>
  session.state().bodies.find((body) => body.id === id)!;

const pendulum = [
  line(
    "rod",
    [
      [500, 0],
      [560, 170],
    ],
    { physics: { behaves: "rod" } },
  ),
  drawn("ball", [545, 165, 40, 40], {}, { type: "ellipse" }),
];
const copper = (id: string, x: number) =>
  drawn(id, [x, 10, 20, 300], { matter: { of: "copper" } });
const circuit = [
  drawn("battery", [100, 280, 80, 40], {
    circuit: { is: "battery", volts: 6 },
  }),
  drawn("lamp", [100, 0, 80, 40], { circuit: { is: "lamp", ohms: 12 } }),
  copper("a", 80),
];
const open = [...pendulum, ...circuit];
const closed = [...open, copper("b", 180)];

describe("a scene that is changed while it plays", () => {
  it("lights a lamp and doesn't touch what swings", () => {
    const alone = run(createSession(open), 90);
    let own = run(createSession(open), 90);
    const watts = () => own.circuit!.read("lamp")!.watts;
    expect(Math.abs(watts())).toBeLessThan(1e-6);
    for (const [things, power] of [
      [closed, 3],
      [open, 0],
      [closed, 3],
    ] as const) {
      const before = bodyOf(own, "ball");
      own = changed(own, things);
      const after = bodyOf(own, "ball");
      expect(own.player().steps()).toBe(alone.player().steps());
      for (const key of ["x", "y", "vx", "vy", "spin"] as const) {
        expect(after[key]).toBeCloseTo(before[key], 9);
      }
      run(own, 60);
      run(alone, 60);
      expect(Math.abs(watts() - power)).toBeLessThan(0.003);
      const [is, was] = [bodyOf(own, "ball"), bodyOf(alone, "ball")];
      // units: a tenth of a millimetre
      expect(Math.hypot(is.x - was.x, is.y - was.y)).toBeLessThan(0.01);
    }
    // it did swing
    expect(Math.abs(bodyOf(own, "ball").x - 565)).toBeGreaterThan(1);
  });

  it("ties a line to a ball that has fallen already", () => {
    const ball = drawn("ball", [100, 0, 40, 40], {}, { type: "ellipse" });
    const floor = line(
      "floor",
      [
        [0, 2000],
        [900, 2000],
      ],
      { physics: { behaves: "stays" } },
    );
    for (const behaves of ["rod", "rope", "spring"]) {
      const own = run(createSession([floor, ball]), 60);
      const now = bodyOf(own, "ball");
      // drawn from a nail beside it to its edge, where it is by now
      const far = Math.hypot(200, 100);
      const nail = [now.x + 200, now.y - 100] as const;
      const edge = [
        now.x + (200 / far) * 20,
        now.y - (100 / far) * 20,
      ] as const;
      const made = attached(
        line("tie", [nail, edge], {
          physics: { behaves, ...(behaves === "spring" && { damping: 8 }) },
        }),
        own.player().physics,
        own.places(),
        [0, 0],
      )!;
      const next = createSession([floor, ball, made.element]);
      next.takeOver(own.hold(), new Map([["tie", made.path]]));
      const after = bodyOf(next, "ball");
      expect(after.y).toBeCloseTo(now.y, 6);
      expect(after.vy).toBeCloseTo(now.vy, 6);
      const long = (session: Session) => {
        const { x, y } = bodyOf(session, "ball");
        return Math.hypot(x - nail[0], y - nail[1]);
      };
      const lengths = Array.from({ length: 24 }, () => long(run(next, 10)));
      // units: it hangs on it from now on, as long as it was drawn
      const most = behaves === "spring" ? Infinity : far + 3;
      expect(Math.max(...lengths)).toBeLessThan(most);
      if (behaves === "rod") {
        expect(Math.min(...lengths)).toBeGreaterThan(far - 25);
      }
      expect(bodyOf(next, "ball").y).toBeLessThan(1500);
      // and also after the next change
      const later = changed(next, [
        ...[floor, ball, made.element],
        copper("plate", 700),
      ]);
      expect(Math.abs(long(later) - long(next))).toBeLessThan(1e-6);
      expect(long(run(later, 60))).toBeLessThan(most);
    }
  });

  it("leaves nothing behind after fifty times", () => {
    const alone = run(createSession(open), 10);
    let own = run(createSession(open), 10);
    for (let i = 0; i < 50; i++) {
      own = changed(own, i % 2 ? open : closed);
      run(own, 2);
      run(alone, 2);
    }
    const state = own.state();
    expect(state.bodies.length).toBe(1);
    expect(state.time).toBeCloseTo(alone.state().time, 9);
    const [is, was] = [bodyOf(own, "ball"), bodyOf(alone, "ball")];
    expect(Math.hypot(is.x - was.x, is.y - was.y)).toBeLessThan(0.05);
  });

  it("lets what is new begin where it was put, and drops what is gone", () => {
    const ground = line(
      "floor",
      [
        [0, 1000],
        [900, 1000],
      ],
      { physics: { behaves: "stays" } },
    );
    const ball = (id: string, x: number) =>
      drawn(id, [x, 0, 40, 40], {}, { type: "ellipse" });
    const own = run(createSession([ground, ball("one", 100)]), 60);
    const fallen = bodyOf(own, "one").y;
    const both = changed(own, [ground, ball("one", 100), ball("two", 300)]);
    expect(bodyOf(both, "one").y).toBeCloseTo(fallen, 9);
    expect(bodyOf(both, "two").y).toBeCloseTo(20, 6);
    expect(bodyOf(both, "two").speed).toBe(0);
    const left = changed(run(both, 30), [ground, ball("two", 300)]);
    expect(left.state().bodies.map(({ id }) => id)).toEqual(["two"]);
    // what is moved in the drawing is where it was moved to
    const moved = changed(left, [ground, ball("two", 500)]);
    expect(bodyOf(moved, "two").x).toBeCloseTo(520, 6);
    // and it all begins at its start again
    moved.reset();
    expect(moved.player().steps()).toBe(0);
    expect(bodyOf(moved, "two").y).toBeCloseTo(20, 6);
  });

  // ---- found by a reviewer ----

  const floor = line(
    "floor",
    [
      [0, 1500],
      [1400, 1500],
    ],
    { physics: { behaves: "stays" } },
  );
  const ball = (id: string, x: number, more = {}) =>
    drawn(id, [x, 0, 40, 40], {}, { type: "ellipse", ...more });
  const graph = drawn("g", [0, 1000, 200, 60], {
    control: {
      ...{ name: "g", label: "g", kind: "graph" },
      series: [{ of: "one", property: "speed" }],
    },
  });
  const pointsOf = (session: Session) => session.nowOf("g").points![0];

  it("lets things fall on beside a lamp that nobody told to fall", () => {
    const plain = [
      line(
        "platform",
        [
          [0, 1500],
          [1400, 1500],
        ],
        {},
      ),
      ball("one", 100),
      ball("two", 400),
    ];
    const lit = [
      ...plain,
      drawn("lamp", [850, 100, 60, 60], { circuit: { is: "lamp" } }),
    ];
    const before = run(createSession(plain), 60);
    const { y, vy } = bodyOf(before, "one");
    expect(vy).toBeLessThan(-4);
    const told = toldToMove(plain, lit);
    expect([...told]).toEqual([
      ["one", "moves"],
      ["two", "moves"],
      ["platform", "stays"],
    ]);
    const said = lit.map((element) =>
      told.has(element.id)
        ? {
            ...element,
            customData: { physics: { behaves: told.get(element.id) } },
          }
        : element,
    ) as ExcalidrawElement[];
    const after = changed(before, said);
    expect(bodyOf(after, "one")).toMatchObject({ y, vy });
    const gone = changed(after, said.slice(0, 3));
    expect(bodyOf(gone, "one")).toMatchObject({ y, vy });
    // once is enough
    expect(toldToMove(plain, said).size).toBe(0);
  });

  it("lets a ball fall on when something is written on it", () => {
    const before = run(
      createSession([floor, ball("one", 100), ball("two", 400)]),
      60,
    );
    const { y, vy } = bodyOf(before, "one");
    const text = drawn("text", [100, 10, 40, 10], {}, { type: "text" });
    const after = changed(before, [
      floor,
      ball("one", 100),
      ball("two", 400),
      { ...text, containerId: "one" } as ExcalidrawElement,
    ]);
    expect(bodyOf(after, "one")).toMatchObject({ y, vy });
  });

  it("knows a group again when its order was changed", () => {
    const own = { groupIds: ["group"] };
    const [one, two] = [ball("one", 100, own), ball("two", 400, own)];
    const before = run(createSession([floor, one, two]), 60);
    const [{ y, vy }] = before.state().bodies;
    const after = changed(before, [floor, two, one]);
    expect(after.state().bodies).toHaveLength(1);
    expect(after.state().bodies[0].vy).toBeCloseTo(vy, 6);
    expect(after.state().bodies[0].y).toBeCloseTo(y, 3);
  });

  it("measures nothing of what is gone, and doesn't touch the old one", () => {
    const all = [floor, ball("one", 100), ball("two", 400), graph];
    const before = run(createSession(all), 120);
    const count = pointsOf(before).length;
    const gone = run(changed(before, [floor, all[2], graph]), 12);
    expect(pointsOf(gone)).toHaveLength(count);
    expect(pointsOf(before)).toHaveLength(count);
    const back = run(changed(gone, all), 12);
    // it falls from the start again: no number is made up in between
    expect(pointsOf(back)[count][0]).toBeGreaterThan(1.1);
    // what really stands is measured as standing
    const still = run(
      createSession([floor, ball("one", 100, { locked: true }), graph]),
      12,
    );
    expect(pointsOf(still).at(-1)![1]).toBe(0);
  });

  it("begins a new graph with what is measured then", () => {
    const all = [floor, ball("one", 100), ball("two", 400), graph];
    const before = run(createSession(all.slice(0, 3)), 120);
    const [first] = pointsOf(changed(before, all));
    expect(first[0]).toBeCloseTo(1, 6);
    expect(first[1]).toBeCloseTo(9.81, 1);
  });

  it("finds a thing in its shape, not in the box around it", () => {
    const moved = [1, 0, 0, 1, 200, 0] as const;
    const round = drawn("ball", [0, 0, 100, 100], {}, { type: "ellipse" });
    expect(isOver(moved, round, [203, 3], 7)).toBe(false);
    expect(isOver(moved, round, [250, 50], 7)).toBe(true);
    expect(isOver(moved, round, [205, 50], 0)).toBe(true);
    const slope = line(
      "slope",
      [
        [0, 0],
        [100, 100],
      ],
      {},
    );
    const long = { ...slope, width: 100, height: 100, strokeWidth: 2 };
    expect(isOver(moved, long, [290, 10], 7)).toBe(false);
    expect(isOver(moved, long, [250, 52], 7)).toBe(true);
  });

  it("keeps what is warm and what is dissolved", () => {
    const glass = drawn("glass", [0, 0, 200, 200], {
      ...{ matter: { of: "water" }, physics: { mass: 1 } },
      heat: { is: "body", weight: 1, warmth: 293.15 },
    });
    const salt = drawn("salt", [80, 80, 40, 20], {
      ...{ matter: { of: "salt" }, physics: { mass: 0.05 } },
    });
    const fire = drawn("fire", [0, 200, 200, 20], {
      heat: { is: "heater", watts: 2000 },
    });
    const own = run(createSession([glass, salt, fire]), 600);
    const [warm, solved] = [own.warmth!.read("glass")!, own.solutions!];
    const { dissolved, sediment } = solved.read("glass")!;
    expect(warm.temperature).toBeGreaterThan(294);
    expect(dissolved).toBeGreaterThan(0);
    const next = changed(own, [glass, salt]);
    expect(next.warmth!.read("glass")!.temperature).toBeCloseTo(
      warm.temperature,
      9,
    );
    const after = next.solutions!.read("glass")!;
    expect(after.dissolved).toBeCloseTo(dissolved, 12);
    expect(after.dissolved + after.sediment).toBeCloseTo(
      dissolved + sediment,
      12,
    );
    // without the fire it doesn't get warmer
    run(next, 120);
    expect(next.warmth!.read("glass")!.temperature).toBeLessThan(
      warm.temperature + 0.01,
    );
  });

  it("keeps water running, also when more of it is poured in", () => {
    const water = (id: string, x: number) =>
      drawn(id, [x, 0, 100, 100], {
        ...{ matter: { of: "water" }, physics: { flows: true } },
      });
    const tub = line(
      "tub",
      [
        [-50, -50],
        [-50, 300],
        [450, 300],
        [450, -50],
      ],
      { physics: { behaves: "stays" } },
    );
    const own = run(createSession([water("one", 0), tub]), 90);
    const flow = (session: Session) => session.player().motion!.flow!;
    const [left, top, right, bottom] = flow(own).touch.bounds("one")!;
    const kg = flow(own).masses();
    const next = changed(own, [water("one", 0), water("two", 300), tub]);
    const now = flow(next).touch.bounds("one")!;
    [left, top, right, bottom].forEach((side, i) =>
      expect(Math.abs(now[i] - side)).toBeLessThan(6),
    );
    expect(flow(next).touch.bounds("two")![1]).toBeLessThan(6);
    const all = flow(next).masses();
    expect(Math.abs(all[0].mass / kg[0].mass - 1)).toBeLessThan(0.01);
  });

  it("keeps the waves on the water", () => {
    const tank = drawn("tank", [0, 0, 400, 300], { wave: { is: "tank" } });
    const source = drawn(
      "source",
      [90, 140, 20, 20],
      { wave: { is: "source", frequency: 4 } },
      { type: "ellipse" },
    );
    const probe = (id: string, x: number) =>
      drawn(
        id,
        [x, 140, 20, 20],
        { wave: { is: "probe" } },
        { type: "ellipse" },
      );
    const things = [tank, source, probe("p", 200)];
    const alone = run(createSession(things), 240);
    const own = run(createSession(things), 240);
    const next = changed(own, [...things, probe("q", 260)]);
    run(alone, 30);
    run(next, 30);
    const [is, was] = [next, alone].map(
      (session) => session.waves!.read("p")!.now,
    );
    expect(Math.abs(was)).toBeGreaterThan(1e-4);
    expect(Math.abs(is - was)).toBeLessThan(1e-6);
  });
});
