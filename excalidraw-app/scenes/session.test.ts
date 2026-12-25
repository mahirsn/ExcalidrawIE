import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { isLostFrom } from "./bounds";
import {
  fieldOf,
  layOut,
  readControl,
  renamedPlaces,
  rowsOf,
  SIZES,
  writeControl,
} from "./controls";
import { readFormula } from "./expression";
import { handOf } from "./hands";
import { narrowed } from "./fitPage";
import { freePlace, placeWithin } from "./place";
import { SCENE_SAMPLES } from "./samples";
import { IN_ENGLISH, inEnglish } from "./samplesInEnglish";
import { createSession } from "./session";
import { placeOf } from "./tools";

import type { SampleThing } from "./samples";
import type { Session } from "./session";
import type { XY } from "./shapes";

/**
 * The bounds are set before anything is measured: 1 % of what a formula says
 * where surfaces slide, as a step of 1/960 s at most shifts when it begins;
 * nothing at all where something only has to be passed on.
 */
const G = 9.81;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

const drawn = (given: Record<string, unknown>) =>
  ({
    angle: 0,
    width: 0,
    height: 0,
    isDeleted: false,
    strokeColor: "#1e1e1e",
    groupIds: [],
    boundElements: null,
    frameId: null,
    locked: false,
    ...given,
  } as unknown as ExcalidrawElement);
const control = (id: string, given: Record<string, unknown>) =>
  drawn({
    id,
    type: "rectangle",
    x: 0,
    y: 1000,
    width: 200,
    height: 60,
    customData: { control: { name: id, label: id, ...given } },
  });
const writes = (of: string, property: string, more = {}) => ({
  bindings: [{ to: [{ of, property }], ...more }],
});
const reads = (of: string, property: string) => ({
  kind: "value",
  bindings: [{ way: "read", to: [{ of, property }] }],
});

/** A slope of 30° up to the right, 8 m long, and a block 6 m up on it. */
const slope = (...controls: ExcalidrawElement[]) => {
  const [cos, sin] = [Math.cos(rad(30)), Math.sin(rad(30))];
  const [x, y] = [600 * cos - 20 * sin, -600 * sin - 20 * cos];
  return [
    drawn({
      id: "ramp",
      type: "line",
      x: 0,
      y: 0,
      points: [
        [0, 0],
        [800 * cos, -800 * sin],
      ],
    }),
    drawn({
      id: "block",
      type: "rectangle",
      x: x - 40,
      y: y - 20,
      width: 80,
      height: 40,
      angle: rad(-30),
      customData: { physics: { mass: 2 } },
    }),
    control("angle", {
      kind: "slider",
      ...{ min: 0, max: 90, step: 1, value: 30 },
      ...writes("ramp", "tilt", { with: ["block"] }),
    }),
    control("still", {
      kind: "slider",
      ...{ min: 0, max: 1, step: 0.01, value: 0.4 },
      ...writes("block", "staticFriction"),
    }),
    control("sliding", {
      kind: "slider",
      ...{ min: 0, max: 1, step: 0.01, value: 0.3 },
      ...writes("block", "friction"),
    }),
    control("mass", {
      kind: "slider",
      ...{ min: 0.1, max: 20, step: 0.1, value: 2 },
      ...writes("block", "mass"),
    }),
    control("g", {
      kind: "slider",
      ...{ min: 0, max: 30, step: 0.01, value: 9.81 },
      ...writes("scene", "gravity"),
    }),
    control("push", {
      kind: "slider",
      ...{ min: -10, max: 10, step: 0.1, value: 0 },
      ...writes("block", "startSpeed"),
    }),
    control("rough", {
      kind: "toggle",
      value: true,
      ...writes("block", "hasFriction"),
    }),
    control("v", reads("block", "speed")),
    control("a", reads("block", "acceleration")),
    control("f", reads("block", "frictionForce")),
    control("n", reads("block", "normalForce")),
    control("s", reads("block", "distance")),
    ...controls,
  ];
};
const run = (session: ReturnType<typeof createSession>, steps: number) => {
  for (let i = 0; i < steps; i++) {
    session.tick();
  }
};
const near = (value: unknown, wanted: number, share = 0.01) => {
  expect(Math.abs(Number(value) - wanted)).toBeLessThanOrEqual(
    Math.max(Math.abs(wanted) * share, 0.02),
  );
};

describe("an inclined plane with controls", () => {
  it("has nothing wrong with it", () => {
    expect(createSession(slope()).problems).toEqual([]);
  });

  it("slides as the formula says at every angle that is set", () => {
    const session = createSession(slope());
    for (const angle of [25, 30, 45, 60]) {
      session.set("angle", angle);
      session.reset();
      run(session, 60);
      const wanted = G * (Math.sin(rad(angle)) - 0.3 * Math.cos(rad(angle)));
      near(session.nowOf("a").value, wanted, 0.02);
      near(session.nowOf("v").value, wanted / 2, 0.02);
      near(session.nowOf("n").value, 2 * G * Math.cos(rad(angle)));
      near(session.nowOf("f").value, 0.3 * 2 * G * Math.cos(rad(angle)));
    }
  });

  it("stays where it is as long as static friction holds it", () => {
    const session = createSession(slope());
    // tan 21° is 0.38, tan 23° is 0.42
    session.set("angle", 21);
    run(session, 240);
    expect(session.nowOf("s").value).toBeLessThan(0.01);
    near(session.nowOf("f").value, 2 * G * Math.sin(rad(21)));
    session.set("angle", 23);
    run(session, 240);
    expect(session.nowOf("s").value).toBeGreaterThan(1);
  });

  it("begins anew for another angle, and goes on for another friction", () => {
    const session = createSession(slope());
    run(session, 60);
    session.set("sliding", 0.1);
    expect(session.restarted()).toBe(false);
    const before = Number(session.nowOf("v").value);
    expect(session.player().steps()).toBe(60);
    run(session, 60);
    near(
      Number(session.nowOf("v").value) - before,
      (G * (Math.sin(rad(30)) - 0.1 * Math.cos(rad(30)))) / 2,
      0.02,
    );
    session.set("angle", 40);
    expect(session.restarted()).toBe(true);
    expect(session.player().steps()).toBe(0);
  });

  it("knows no friction when that is off, and has it again", () => {
    const session = createSession(slope());
    session.set("rough", false);
    run(session, 60);
    near(session.nowOf("a").value, G * Math.sin(rad(30)));
    expect(session.nowOf("f").value).toBe(0);
    session.set("rough", true);
    run(session, 30);
    near(
      session.nowOf("a").value,
      G * (Math.sin(rad(30)) - 0.3 * Math.cos(rad(30))),
      0.02,
    );
  });

  it("falls alike whatever its mass, under the gravity that is set", () => {
    for (const [mass, g] of [
      [0.1, 9.81],
      [20, 9.81],
      [5, 1.62],
      [5, 30],
    ]) {
      const session = createSession(slope());
      session.set("mass", mass);
      session.set("g", g);
      run(session, 48);
      near(
        session.nowOf("a").value,
        g * (Math.sin(rad(30)) - 0.3 * Math.cos(rad(30))),
        0.02,
      );
      near(session.nowOf("n").value, mass * g * Math.cos(rad(30)));
    }
  });

  it("is pushed up the slope at the start", () => {
    const session = createSession(slope());
    session.set("push", 3);
    expect(session.nowOf("v").value).toBeCloseTo(3, 6);
    const [body] = session.state().bodies;
    expect(body.vx).toBeCloseTo(3 * Math.cos(rad(30)), 6);
    expect(body.vy).toBeCloseTo(3 * Math.sin(rad(30)), 6);
  });

  it("keeps what is set when it goes back, until it is as it was", () => {
    const session = createSession(slope());
    session.set("angle", 50);
    session.set("mass", 7);
    run(session, 30);
    session.reset();
    expect(session.nowOf("angle").value).toBe(50);
    expect(session.state().bodies[0].mass).toBeCloseTo(7, 6);
    const other = createSession(slope(), { values: session.values() });
    expect(other.state()).toEqual(session.state());
    session.defaults();
    expect(session.nowOf("angle").value).toBe(30);
    expect(session.state()).toEqual(createSession(slope()).state());
  });

  it("draws the ramp and the block where they are then", () => {
    const session = createSession(slope());
    session.set("angle", 0);
    const [a, b, c, d, e, f] = session.places().get("ramp")!;
    const [x, y] = [800 * Math.cos(rad(30)), -800 * Math.sin(rad(30))];
    expect(a * x + c * y + e).toBeCloseTo(800, 6);
    expect(b * x + d * y + f).toBeCloseTo(0, 6);
    expect(session.state().bodies[0].y).toBeCloseTo(-20, 1);
  });

  it("the same after a hundred settings as after the last", () => {
    const session = createSession(slope());
    for (let i = 0; i < 100; i++) {
      session.set("angle", (i * 7) % 90);
      session.set("sliding", (i % 10) / 10);
      session.tick();
    }
    session.set("angle", 40);
    session.set("sliding", 0.2);
    session.reset();
    const once = createSession(slope());
    once.set("angle", 40);
    once.set("sliding", 0.2);
    run(session, 60);
    run(once, 60);
    expect(session.state()).toEqual(once.state());
  });

  it("the graph shows how fast it was at each time", () => {
    const session = createSession(
      slope(
        control("graph", {
          kind: "graph",
          series: [{ of: "block", property: "speed" }],
        }),
      ),
    );
    run(session, 120);
    const [points] = session.nowOf("graph").points!;
    expect(points.length).toBe(31);
    expect(points[30][0]).toBeCloseTo(1, 6);
    expect(points[30][1]).toBeCloseTo(Number(session.nowOf("v").value), 6);
    session.reset();
    expect(session.nowOf("graph").points![0].length).toBe(1);
  });

  it("a table has a row for each step of time, the last ones below", () => {
    const table = {
      kind: "table",
      series: [
        { of: "block", property: "speed", label: "v" },
        { of: "block", property: "distance", label: "s" },
      ],
    };
    const session = createSession(slope(control("table", table)));
    run(session, 240);
    const { points } = session.nowOf("table");
    const rows = rowsOf(points!, 0.5, 8);
    expect(rows.map(([time]) => time.toFixed(1))).toEqual([
      ...["0.0", "0.5", "1.0", "1.5", "2.0"],
    ]);
    expect(rows[4][1]).toBeCloseTo(Number(session.nowOf("v").value), 6);
    expect(
      rowsOf(points!, 0.5, 2).map(([time]) => Math.round(time * 10)),
    ).toEqual([15, 20]);
    const own = session.controls.get("table")!;
    expect(own.step).toBe(0.5);
    const words = layOut(
      own,
      { x: 0, y: 0, width: 320, height: 220 },
      session.nowOf("table"),
    ).flatMap((shape) => (shape.kind === "text" ? [shape.text] : []));
    expect(words.slice(0, 4)).toEqual(["table", "t (s)", "v", "s"]);
    expect(words).toContain("2.0");
    // how far apart its rows are is kept with it
    expect(writeControl({ ...own, step: 2 }).step).toBe(2);
  });
});

describe("bindings", () => {
  const ball = drawn({
    id: "ball",
    type: "ellipse",
    x: 0,
    y: 0,
    width: 40,
    height: 40,
  });
  const floor = drawn({
    id: "floor",
    type: "rectangle",
    x: -500,
    y: 300,
    width: 1000,
    height: 10,
  });
  const only = (...controls: ExcalidrawElement[]) =>
    createSession([ball, floor, ...controls]);

  it("one control sets many things", () => {
    const session = only(
      { ...ball, id: "other", x: 200 } as ExcalidrawElement,
      control("m", {
        kind: "slider",
        ...{ min: 0, max: 10, step: 1, value: 3 },
        bindings: [
          {
            to: [
              { of: "ball", property: "mass" },
              { of: "other", property: "mass" },
            ],
          },
        ],
      }),
    );
    expect(session.state().bodies.map(({ mass }) => mass)).toEqual([3, 3]);
  });

  it("another range, the other way round, by a formula, or only when", () => {
    const slider = (more: object, value = 0.25) =>
      only(
        control("k", { kind: "number", min: 0, max: 100, value: 2 }),
        control("s", {
          kind: "slider",
          ...{ min: 0, max: 1, step: 0.01, value },
          ...writes("scene", "gravity", more),
        }),
      ).current({ of: "ball", property: "gravity" });
    expect(slider({ range: [0, 20] })).toBeCloseTo(5);
    expect(slider({ range: [0, 20], invert: true })).toBeCloseTo(15);
    expect(slider({ formula: "value * k + 1" })).toBeCloseTo(1.5);
    expect(slider({ range: [0, 20], when: "k > 1" })).toBeCloseTo(5);
    expect(slider({ range: [0, 20], when: "k > 3" })).toBeCloseTo(9.81);
  });

  it("the last of two controls has its way", () => {
    const one = (id: string, value: number) =>
      control(id, {
        kind: "slider",
        ...{ min: 0, max: 20, step: 1, value },
        ...writes("scene", "gravity"),
      });
    const session = only(one("a", 5), one("b", 6));
    session.set("a", 3);
    expect(session.current({ of: "ball", property: "gravity" })).toBe(3);
    session.set("b", 4);
    expect(session.current({ of: "ball", property: "gravity" })).toBe(4);
  });

  it("a two-way control shows what others set", () => {
    const session = only(
      control("speed", {
        kind: "slider",
        ...{ min: 0, max: 4, step: 0.5, value: 1 },
        ...writes("scene", "simulationSpeed", { way: "both" }),
      }),
      control("half", {
        kind: "button",
        ...writes("scene", "simulationSpeed", { formula: "0.5" }),
      }),
    );
    expect(session.nowOf("speed").value).toBe(1);
    session.press("half");
    expect(session.nowOf("speed").value).toBe(0.5);
    session.set("speed", 2);
    expect(session.nowOf("speed").value).toBe(2);
  });

  it("a button does something, or tells that it is to be done", () => {
    const session = only(
      control("again", { kind: "button", ...writes("scene", "reset") }),
    );
    expect(session.press("again")).toEqual(["reset"]);
  });

  it("what is wrong is told, and does nothing", () => {
    const wrong = (given: Record<string, unknown>, kind = "slider") =>
      only(control("x", { kind, ...given })).problems.map(({ what }) => what);
    expect(wrong(writes("gone", "mass"))).toEqual(["missing"]);
    expect(wrong(writes("ball", "tilt"))).toEqual(["property"]);
    expect(wrong(writes("ball", "speed"))).toEqual(["way"]);
    expect(wrong(writes("scene", "reset"))).toEqual(["type"]);
    expect(wrong(writes("ball", "mass", { formula: "alert(1)" }))).toEqual([
      "formula",
    ]);
    expect(wrong(writes("ball", "mass", { formula: "nobody" }))).toEqual([
      "formula",
    ]);
    expect(wrong(writes("ball", "x", { formula: "t" }))).toEqual(["start"]);
    const session = only(
      control("a", { kind: "slider", ...writes("b", "value") }),
      control("b", { kind: "slider", ...writes("a", "value") }),
    );
    expect(session.problems.map(({ what }) => what)).toEqual([
      "cycle",
      "cycle",
    ]);
    run(session, 3);
    expect(session.nowOf("a").value).toBe(0);
  });
});

describe("what is only drawn moves by formulas", () => {
  const point = drawn({
    id: "point",
    type: "ellipse",
    x: 90,
    y: -10,
    width: 20,
    height: 20,
    customData: { physics: { behaves: "stays", collides: false } },
  });
  const circle = () =>
    createSession([
      point,
      control("omega", {
        kind: "slider",
        ...{ min: -10, max: 10, step: 0.1, value: 2 },
      }),
      control("theta", { kind: "value", value: 0, rate: "omega" }),
      control("x", {
        kind: "value",
        formula: "100 * cos(theta)",
        ...writes("point", "x"),
      }),
      control("y", {
        kind: "value",
        formula: "-100 * sin(theta)",
        ...writes("point", "y"),
      }),
    ]);
  const at = (session: ReturnType<typeof circle>) => {
    const [a, b, c, d, e, f] = session.places().get("point") ?? [
      1, 0, 0, 1, 0, 0,
    ];
    return [a * 100 + c * 0 + e, -(b * 100 + d * 0 + f)];
  };

  it("around a circle, where the angle says", () => {
    const session = circle();
    expect(session.problems).toEqual([]);
    run(session, 60);
    expect(at(session)[0]).toBeCloseTo(100 * Math.cos(1), 6);
    expect(at(session)[1]).toBeCloseTo(100 * Math.sin(1), 6);
  });

  it("doesn't jump when its speed changes, stands, or turns back", () => {
    const session = circle();
    run(session, 60);
    session.set("omega", 5);
    expect(Number(session.nowOf("theta").value)).toBeCloseTo(1, 9);
    run(session, 24);
    expect(Number(session.nowOf("theta").value)).toBeCloseTo(2, 9);
    session.set("omega", 0);
    run(session, 50);
    expect(Number(session.nowOf("theta").value)).toBeCloseTo(2, 9);
    session.set("omega", -4);
    run(session, 60);
    expect(Number(session.nowOf("theta").value)).toBeCloseTo(0, 9);
    session.reset();
    expect(at(session)[0]).toBeCloseTo(100, 6);
  });
});

describe("the samples", () => {
  const partsOf = (sample: typeof SCENE_SAMPLES[number]) =>
    sample.things.map(
      ({
        physics,
        behavior,
        optics,
        wave,
        circuit,
        gas,
        heat,
        matter,
        vessel,
        group,
        control: own,
        angle = 0,
        ...thing
      }) =>
        drawn({
          ...thing,
          angle: rad(angle),
          groupIds: group ? [group] : [],
          customData: {
            ...(physics && { physics }),
            behavior,
            ...(optics && { optics }),
            ...(wave && { wave }),
            ...(circuit && { circuit }),
            ...(gas && { gas }),
            ...(heat && { heat }),
            ...(matter && { matter }),
            ...(vessel && { vessel }),
            control: own,
          },
        }),
    );

  it("are as before when they go back to the start", () => {
    for (const sample of SCENE_SAMPLES) {
      const session = createSession(partsOf(sample));
      const told = () => {
        const { gas, heat, solutions, vessels } = session.state();
        return JSON.stringify({ gas, heat, solutions, vessels });
      };
      const first = told();
      session.seek(0.5);
      session.reset();
      expect(told()).toBe(first);
    }
  });

  it("have room for what is written on their controls, in both languages", () => {
    const cut = SCENE_SAMPLES.flatMap((sample) => {
      const session = createSession(partsOf(sample));
      return sample.things.flatMap(({ id, x, y, width = 0, height = 0 }) => {
        const own = session.controls.get(id);
        const box = { x, y, width, height };
        return own
          ? [own.label, IN_ENGLISH[own.label] ?? own.label].filter((label) =>
              layOut({ ...own, label }, box, session.nowOf(id)).some(
                (shape) => shape.kind === "text" && shape.text.endsWith("…"),
              ),
            )
          : [];
      });
    });
    expect(cut).toEqual([]);
  });

  it("have nothing wrong with them, and all in their frame", () => {
    for (const sample of SCENE_SAMPLES) {
      const session = createSession(partsOf(sample));
      expect(session.problems).toEqual([]);
      run(session, 120);
      expect(session.player().motion?.sound() ?? true).toBe(true);
      const boxes = sample.things.filter(({ control: own }) => own);
      for (const { x, y, width = 0, height = 0 } of boxes) {
        expect(
          x >= 0 &&
            y >= 0 &&
            x + width <= sample.width &&
            y + height <= sample.height,
        ).toBe(true);
      }
      for (const [i, a] of boxes.entries()) {
        for (const b of boxes.slice(i + 1)) {
          expect(
            a.x + a.width! <= b.x ||
              b.x + b.width! <= a.x ||
              a.y + a.height! <= b.y ||
              b.y + b.height! <= a.y,
          ).toBe(true);
        }
      }
    }
  });

  it("the block of the laboratory slides as the formula says", () => {
    const session = createSession(partsOf(SCENE_SAMPLES[0]));
    run(session, 60);
    const wanted = G * (Math.sin(rad(30)) - 0.3 * Math.cos(rad(30)));
    near(session.nowOf("a").value, wanted, 0.02);
    near(session.nowOf("Fs").value, 0.3 * 2 * G * Math.cos(rad(30)));
    near(session.nowOf("Ek").value, (2 * (wanted / 2) ** 2) / 2, 0.02);
    // What friction takes is what is missing of the energy. The engine lifts
    // what touches by its skin, 3 mm, in the first step: it counts from then.
    const start = createSession(partsOf(SCENE_SAMPLES[0]));
    run(start, 1);
    expect(Number(start.nowOf("s").value)).toBeLessThan(0.004);
    near(
      Number(start.nowOf("Ep").value) -
        Number(session.nowOf("Ep").value) -
        Number(session.nowOf("Ek").value),
      0.3 *
        2 *
        G *
        Math.cos(rad(30)) *
        (Number(session.nowOf("s").value) - Number(start.nowOf("s").value)),
    );
    // steep enough to fall beside it, and level enough to stay
    session.set("theta", 90);
    run(session, 30);
    near(session.nowOf("a").value, G);
    session.set("theta", 0);
    run(session, 120);
    expect(Number(session.nowOf("s").value)).toBeLessThan(0.005);
    session.set("v0", 2);
    session.reset();
    run(session, 24);
    near(session.nowOf("a").value, 0.3 * G, 0.02);
    // it doesn't leave the ramp, however hard it is pushed
    session.set("v0", 8);
    run(session, 480);
    expect(session.state().bodies[0].y).toBeCloseTo(480, 0);
    // and comes to rest at the stop
    session.set("theta", 45);
    session.set("v0", 0);
    run(session, 480);
    near(session.nowOf("v").value, 0);
  });

  const named = (name: string) =>
    createSession(partsOf(SCENE_SAMPLES.find((one) => one.name.tr === name)!));
  type Session = ReturnType<typeof createSession>;
  const drag = (session: Session, id: string, to: string) => {
    const unit = (own: string) =>
      session.play.units.find(({ ids }) => ids.includes(own))!;
    const [a, b] = [unit(id), unit(to)];
    // near it is enough
    session.play.move(
      a,
      b.middle[0] - a.middle[0] + 8,
      b.middle[1] - a.middle[1] - 6,
    );
    const how = session.play.drop(a);
    session.played();
    return how;
  };
  const isSeen = (session: Session, id: string) => {
    session.places();
    return (session.context.opacity.get(id) ?? 1) > 0;
  };

  it("planets go to their orbits one after the other", () => {
    const session = named("Yörüngeye yerleştir");
    const around = () => {
      expect(isSeen(session, "venus-place")).toBe(false);
      // the wrong one goes back, and nothing comes of it
      expect(drag(session, "venus", "mercury-place")).toBe("wrong");
      expect(drag(session, "earth", "earth-place")).toBe("free");
      expect(isSeen(session, "venus-place")).toBe(false);
      expect(drag(session, "mercury", "mercury-place")).toBe("right");
      expect(isSeen(session, "venus-place")).toBe(true);
      expect(isSeen(session, "right")).toBe(false);
      expect(drag(session, "venus", "venus-place")).toBe("right");
      expect(drag(session, "earth", "earth-place")).toBe("right");
      expect(isSeen(session, "right")).toBe(true);
      // the name goes along with its planet
      expect(session.places().get("earth-name")).toEqual(
        session.places().get("earth"),
      );
    };
    around();
    session.reset();
    expect(session.places().get("earth")).toBe(undefined);
    around();
  });

  it("the point goes round as θ₀ + ωt says, and its centre can be moved", () => {
    const session = named("Dairesel hareket");
    const at = (id: string) => session.context.placeOf(id);
    const check = (theta: number, r = 1.2, [cx, cy] = [230, 250]) => {
      session.places();
      expect(at("point")[0]).toBeCloseTo(cx + 100 * r * Math.cos(theta), 6);
      expect(at("point")[1]).toBeCloseTo(cy - 100 * r * Math.sin(theta), 6);
      expect(session.nowOf("px").value).toBeCloseTo(r * Math.cos(theta), 9);
      // the end of the line of the radius is at the point
      const [a, b, c, d, e, f] = session.places().get("radius")!;
      expect(a * 350 + c * 250 + e).toBeCloseTo(at("point")[0], 6);
      expect(b * 350 + d * 250 + f).toBeCloseTo(at("point")[1], 6);
    };
    check(rad(30));
    run(session, 120);
    check(rad(30) + 1.5);
    session.set("omega", -4);
    check(rad(30) + 1.5);
    run(session, 60);
    check(rad(30) - 0.5);
    session.set("omega", 0);
    run(session, 60);
    check(rad(30) - 0.5);
    session.tick();
    check(rad(30) - 0.5);
    session.set("r", 0.5);
    const center = session.play.units.find(({ id }) => id === "center")!;
    session.play.move(center, 40, -30);
    session.played();
    check(rad(30) - 0.5, 0.5, [270, 220]);
    const [points] = session.nowOf("graph").points!;
    expect(points[points.length - 1][0]).toBeCloseTo(
      session.player().time(),
      1,
    );
    session.reset();
    check(rad(30), 0.5);
  });

  it("waves add up on the line between the sources, or take each other away", () => {
    const session = named("İki kaynaktan girişim");
    const probe = session.play.units.find(({ id }) => id === "probe")!;
    let [strongest, weakest] = [0, 9];
    for (const shift of [0, 180]) {
      session.set("shift", shift);
      for (const dy of [-60, 0, 90]) {
        // as far from the one as from the other
        session.play.move(probe, 0, dy);
        session.played();
        let most = 0;
        for (let i = 0; i < 125; i++) {
          session.tick();
          most = Math.max(most, Math.abs(Number(session.nowOf("up").value)));
        }
        if (shift) {
          expect(most).toBeLessThan(1e-9);
          expect(session.nowOf("most").value).toBeLessThan(1e-9);
          weakest = Math.min(weakest, most);
        } else {
          expect(Math.abs(most - 3)).toBeLessThan(0.01);
          expect(session.nowOf("most").value).toBeCloseTo(3, 9);
          strongest = Math.max(strongest, most);
        }
      }
    }
    expect(strongest).toBeGreaterThan(weakest);
    expect(session.nowOf("lambda").value).toBeCloseTo(0.6, 9);
    session.set("f", 2);
    expect(session.nowOf("lambda").value).toBeCloseTo(0.3, 9);
    // half a wave farther from one than from the other: still
    session.set("shift", 0);
    session.play.move(probe, -7.5, 140);
    session.played();
    expect(session.nowOf("path").value).toBeCloseTo(0.5, 9);
    expect(session.nowOf("most").value).toBeLessThan(1e-9);
  });

  it("a field shows the same as its probe", () => {
    const session = named("İki kaynaktan girişim");
    run(session, 37);
    // one spot, around the probe
    const [spot] = session.paintField(
      "field",
      { x: 320, y: 145, width: 10, height: 10 },
      1,
      1,
    );
    expect(spot * 4).toBeCloseTo(Number(session.nowOf("up").value), 5);
  });

  it("a formula says the same for many places at once", () => {
    const xs = Float64Array.from([-3, -0.5, 0, 0.5, 2, 7]);
    for (const text of [
      "a * sin(x / 2) - hypot(x, a) ^ 2 / 3",
      "if(x > 1 && !(x == 7), clamp(x, 0, a), -x + mod(x, 3))",
      "max(x, a, 1) * 2 - (3 - x) + (x - 3) * (x + x)",
      "a + pi",
      "if(a > 1, x * 2, x * 3) + if(a < 1, 1, sin(x))",
      "x",
    ]) {
      const read = readFormula(text);
      if ("wrong" in read) {
        throw new Error(read.wrong);
      }
      const many = read.formula.values((name) => (name === "x" ? xs : 1.5), 6);
      const each = [...xs].map((x) =>
        read.formula.value((name) => (name === "x" ? x : 1.5)),
      );
      expect(
        typeof many === "number" ? each.map(() => many) : [...many],
      ).toEqual(each);
    }
  });

  it("a sample is put where nothing is", () => {
    const taken = [
      [0, 0, 100, 100],
      [150, 50, 300, 90],
      [900, 0, 990, 99],
    ] as const;
    expect(freePlace([20, 10], 200, 80, taken)).toEqual([360, 10]);
    expect(freePlace([20, 10], 200, 80, taken, true)).toEqual([20, 160]);
    expect(freePlace([400, 10], 200, 80, taken)).toEqual([400, 10]);
    // a tool stays inside, whatever lies there
    const frame = [0, 0, 600, 300] as const;
    expect(placeWithin(frame, 200, 40, [[0, 0, 300, 90]])).toEqual([300, 20]);
    expect(placeWithin(frame, 200, 40, [[0, 0, 600, 90]])).toEqual([20, 100]);
    expect(placeWithin(frame, 200, 40, [[0, 0, 600, 300]])).toEqual([20, 20]);
  });

  it("a sample fits a page: its controls go below its things", () => {
    type Box = Required<Pick<SampleThing, "x" | "y" | "width" | "height">>;
    const meets = (a: Box, b: Box) =>
      a.x < b.x + b.width &&
      b.x < a.x + a.width &&
      a.y < b.y + b.height &&
      b.y < a.y + a.height;
    const all = SCENE_SAMPLES.flatMap((one) => [one, inEnglish(one)]);
    for (const sample of all) {
      const { width, height, things } = narrowed(sample, 746);
      expect(width).toBeLessThanOrEqual(746);
      // a page less its margins
      expect(height).toBeLessThanOrEqual(1123 - 48);
      for (const { x, y, points = [[0, 0]], type } of things) {
        const reach = Math.max(...points.map((point) => point[0]));
        expect(x + reach).toBeLessThan(width - (type === "text" ? 100 : 0));
        expect(y).toBeLessThan(height);
      }
      const boxes = things.flatMap((thing, i) =>
        thing.control ? [[thing, sample.things[i]] as [Box, Box]] : [],
      );
      boxes.forEach(([a, was], i) => {
        expect(a.x + a.width).toBeLessThanOrEqual(width);
        expect(a.y + a.height).toBeLessThanOrEqual(height);
        for (const [b, before] of boxes.slice(i + 1)) {
          expect(meets(a, b) && !meets(was, before)).toBe(false);
        }
      });
      // it is as sound there as elsewhere
      const session = createSession(partsOf({ ...sample, things }));
      expect(session.problems).toEqual([]);
    }
  });

  it("a graph against time shows only the last of it, within its field", () => {
    const { controls } = named("Eğik düzlem laboratuvarı");
    const control = controls.get("graph")!;
    const box = { x: 0, y: 0, width: 340, height: 220 };
    const points = Array.from({ length: 200 }, (_, i): [number, number] => [
      i / 20,
      i < 60 ? 9 : 1,
    ]);
    const shapes = layOut(control, box, { value: null, points: [points] });
    const line = shapes.findLast((shape) => shape.kind === "line")!;
    const xs = "points" in line ? line.points.map(([x]) => x) : [];
    const field = fieldOf(control, box);
    expect(Math.min(...xs)).toBeCloseTo(field.x, 5);
    expect(Math.max(...xs)).toBeCloseTo(field.x + field.width, 5);
    const says = (all: [number, number][], what: string) =>
      layOut(control, box, { value: null, points: [all] }).some(
        (shape) => shape.kind === "text" && shape.text === what,
      );
    // the axis stays as it was when something comes to rest
    expect(says(points, "9")).toBe(true);
    // and what rounding leaves of nothing isn't made large
    expect(
      says(
        [
          [0, 0],
          [1, 4e-19],
        ],
        "1",
      ),
    ).toBe(true);
  });
});

describe("tools to measure with", () => {
  const at = { x: 0, y: 0, width: 228, height: 48 };
  const tool = (kind: string, value: string, more = {}) => ({
    ...control("tool", { kind, value }),
    ...at,
    ...more,
  });
  const value = (session: Session) => session.nowOf("tool").value;

  it("measures metres and degrees between its ends", () => {
    expect(
      value(createSession([tool("ruler", "0,0 300,400")] as any)),
    ).toBeCloseTo(5, 9);
    const angle = (ends: string) =>
      value(createSession([tool("protractor", ends)] as any));
    expect(angle("0,0 100,0 100,-100")).toBeCloseTo(45, 9);
    expect(angle("0,0 100,0 -100,-1")).toBeCloseTo(179.427, 3);
    expect(angle("0,0 100,0 100,100")).toBeCloseTo(45, 9);
    // what isn't understood is as if it were new
    expect(
      value(createSession([tool("ruler", "0,0 nowhere")] as any)),
    ).toBeCloseTo(2, 9);
  });

  it("tells a place from the origin of axes, up and to the right", () => {
    const session = createSession([tool("axes", "0,200 120,50")] as any);
    const { ends } = session.nowOf("tool");
    expect(placeOf(ends!)).toEqual([1.2, 1.5]);
    const words = layOut(
      session.controls.get("tool")!,
      { x: 0, y: 0, width: 328, height: 228 },
      session.nowOf("tool"),
    ).flatMap((shape) => (shape.kind === "text" ? [shape.text] : []));
    expect(words).toEqual(["1", "2", "3", "1", "2", "1.20 m ; 1.50 m"]);
  });

  it("stays on a body, wherever that goes", () => {
    const ball = drawn({
      ...{ id: "ball", type: "ellipse", x: 180, y: -20, width: 40, height: 40 },
      customData: { physics: { behaves: "moves", mass: 1 } },
    });
    const session = createSession([ball, tool("ruler", "200,0 @ball")] as any);
    expect(value(session)).toBeCloseTo(0, 9);
    for (let i = 0; i < 120; i++) {
      session.tick();
    }
    expect(Number(value(session))).toBeGreaterThan(4.8);
    expect(Number(value(session))).toBeCloseTo(
      Number(session.current({ of: "ball", property: "distance" })),
      1,
    );
  });

  it("is had by an end, or by all of it, and leaves the rest to others", () => {
    const session = createSession([tool("ruler", "0,0 200,0")] as any);
    const scene = { id: "s", session, boxes: new Map([["tool", at]]) };
    const drag = (from: XY, to: XY) => {
      const hand = handOf(scene, null, from, 10)!;
      const [[given]] = hand.move!(to)!.set!;
      session.set("tool", given);
    };
    drag([202, 3], [302, 3]);
    expect(value(session)).toBeCloseTo(3, 9);
    drag([150, 2], [150, 502]);
    expect(session.nowOf("tool").ends!.map(({ at }) => at)).toEqual([
      [0, 500],
      [300, 500],
    ]);
    // where it was drawn there is nothing of it any more
    expect(handOf(scene, null, [100, 20], 10)).toBe(null);
  });

  it("goes with copies of what it is on", () => {
    const { value } = renamedPlaces(
      { kind: "ruler", value: "1,2 @ball" },
      new Map([["ball", "other"]]),
    ) as any;
    expect(value).toBe("1,2 @other");
  });
});

describe("a control with no way between its ends", () => {
  it("is drawn with real numbers", () => {
    for (const kind of ["slider", "xy", "knob", "gauge", "number"] as const) {
      for (const [end, log] of [
        ...([
          [1e8, true],
          [-1e8, false],
          [1e9, true],
          [1e9, false],
        ] as const),
        ...([
          [0, false],
          [5, true],
        ] as const),
      ]) {
        const control = readControl({
          control: { kind, min: end, max: end, value: end, log },
        })!;
        const [width, height] = SIZES[kind];
        const drawn = JSON.stringify(
          layOut(
            control,
            { x: 0, y: 0, width, height },
            { value: end, valueY: end },
          ),
        );
        // what is no number becomes null there
        expect(drawn).not.toMatch(/null/);
      }
    }
  });
});

describe("walls at the edges", () => {
  const area = [0, 0, 400, 300] as const;
  const ball = drawn({
    ...{ id: "ball", type: "ellipse", x: 180, y: 40, width: 40, height: 40 },
    customData: { physics: { behaves: "moves", mass: 1, speedX: 3 } },
  });
  const after = (seconds: number, walls: typeof area | null) => {
    const session = createSession([ball], { walls });
    for (let i = 0; i < seconds * 120; i++) {
      session.tick();
    }
    return session.state().bodies[0];
  };

  it("keep in what would be lost", () => {
    const { x, y } = after(6, area);
    expect(y).toBeGreaterThan(275);
    expect(y).toBeLessThan(281);
    expect(x).toBeGreaterThan(19);
    expect(x).toBeLessThan(381);
    expect(after(6, null).y).toBeGreaterThan(10000);
  });

  it("know what is lost from what was only thrown up", () => {
    expect(isLostFrom(area, [200, 330], 20)).toBe(true);
    expect(isLostFrom(area, [200, 310], 20)).toBe(false);
    expect(isLostFrom(area, [200, -200], 20)).toBe(false);
    expect(isLostFrom(area, [200, -330], 20)).toBe(true);
    expect(isLostFrom(area, [-30, 100], 20)).toBe(true);
  });
});
