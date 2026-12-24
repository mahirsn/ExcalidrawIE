import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { mechanismOf } from "./kind";
import { measure } from "./measure";
import { createSession } from "./session";

/**
 * What the test report of 24 December 2026 found, made anew: each of these
 * failed before it was put right.
 */
const drawn = (given: Record<string, unknown>) =>
  ({
    angle: 0,
    width: 40,
    height: 40,
    isDeleted: false,
    strokeColor: "#1e1e1e",
    groupIds: [],
    boundElements: null,
    frameId: "f",
    locked: false,
    ...given,
  } as unknown as ExcalidrawElement);
const ball = (id: string, x: number, y: number, physics = {}) =>
  drawn({ id, type: "ellipse", x, y, customData: { physics } });
const slider = (id: string, of: string, property: string, value: number) =>
  drawn({
    id,
    type: "rectangle",
    y: 1000,
    customData: {
      control: {
        ...{ kind: "slider", name: id, value, min: -100, max: 100 },
        bindings: [{ to: [{ of, property }] }],
      },
    },
  });
const html = drawn({
  id: "html",
  type: "embeddable",
  customData: { simulation: { kind: "simulation", v: 1, source: "<p>" } },
});
const run = (
  parts: ExcalidrawElement[],
  options: Partial<Parameters<typeof measure>[1]> = {},
) => measure(parts, { steps: 120, every: 60, ...options })!;

describe("the speed at the start", () => {
  const thrown = { speedX: 3, speedY: 4 };
  const start = (...controls: ExcalidrawElement[]) => {
    const { vx, vy } = createSession([
      ball("ball", 0, 0, thrown),
      ...controls,
    ]).state().bodies[0];
    return [vx, vy];
  };
  it("keeps the angle something is thrown at", () => {
    const [vx, vy] = start(slider("v", "ball", "startSpeed", 10));
    expect(vx).toBeCloseTo(6);
    expect(vy).toBeCloseTo(8);
  });
  it("is what was drawn while no control sets it", () => {
    const session = createSession([ball("ball", 0, 0, thrown)]);
    expect(session.current({ of: "ball", property: "startSpeed" })).toBeCloseTo(
      5,
    );
    expect(session.current({ of: "ball", property: "startAngle" })).toBeCloseTo(
      53.13,
    );
  });
  it("has an angle of its own, whichever is set first", () => {
    const [v, a] = [
      slider("v", "ball", "startSpeed", 10),
      slider("a", "ball", "startAngle", 60),
    ];
    for (const [vx, vy] of [start(v, a), start(a, v)]) {
      expect(vx).toBeCloseTo(5);
      expect(vy).toBeCloseTo(8.66);
    }
  });
  it("goes along a block that lies askew, as before", () => {
    const { vx, vy } = createSession([
      drawn({
        ...{ id: "ball", type: "rectangle", x: 0, y: 0 },
        angle: -Math.PI / 6,
      }),
      slider("v", "ball", "startSpeed", 2),
    ]).state().bodies[0];
    expect(vx).toBeCloseTo(1.732);
    expect(vy).toBeCloseTo(1);
  });
});

describe("what falls out of a scene", () => {
  it("is told, and doesn't fall for ever", () => {
    const { samples, gone } = run([ball("ball", 0, 0)], {
      steps: 14_400,
      every: 14_400,
    });
    const [body] = samples.at(-1)!.bodies;
    // 500 m take 10.1 s and end at 99 m/s; it was 1177 m/s after 120 s
    expect(gone.ball).toBeGreaterThan(10);
    expect(gone.ball).toBeLessThan(10.3);
    expect(body.speed).toBe(0);
    expect(body.gone).toBe(true);
  });
  it("is told when it leaves the frame", () => {
    const { left, outcome } = run([ball("ball", 100, 100)], {
      frame: [0, 0, 400, 500],
    });
    // from 120 to 520: 4 m
    expect(left.ball).toBeCloseTo(Math.sqrt(8 / 9.81), 1);
    expect(outcome).toBe("measured");
  });
  it("comes back when it was thrown high, or hangs on something", () => {
    const { gone } = run([ball("ball", 0, 0, { speedY: 60 })], {
      steps: 1200,
      every: 1200,
    });
    expect(gone).toEqual({});
  });
  it("is there again at the start", () => {
    const session = createSession([ball("ball", 0, 0)]);
    for (let i = 0; i < 1300; i++) {
      session.tick();
    }
    expect(session.state().bodies[0].gone).toBe(true);
    session.reset();
    expect(session.state().bodies[0].gone).toBeUndefined();
    session.tick();
    expect(session.state().bodies[0].speed).toBeGreaterThan(0);
  });
});

describe("what a test says", () => {
  it("is no success when there is nothing to test", () => {
    expect(run([html]).outcome).toBe("unsupported_mechanism");
    expect(run([drawn({ id: "a", type: "text", text: "a" })]).outcome).toBe(
      "no_simulatable_parts",
    );
  });
  it("is only a measurement when nothing was expected", () => {
    expect(run([ball("ball", 0, 0)]).outcome).toBe("measured");
  });
  it("is passed or failed by what was expected", () => {
    const expected = (value: number) =>
      run([ball("ball", 0, 0)], {
        expect: [{ of: "ball", property: "speed", value, tolerance: 0.05 }],
      });
    expect(expected(9.81).outcome).toBe("passed");
    const wrong = expected(5);
    expect(wrong.outcome).toBe("failed");
    expect(wrong.expected[0].measured).toBeCloseTo(9.81, 1);
    expect(wrong.expected[0].error).toBeCloseTo(4.81, 1);
  });
  it("reads what is expected at its time", () => {
    const { outcome, expected } = run([ball("ball", 0, 0)], {
      expect: [
        {
          of: "ball",
          property: "speed",
          value: 4.905,
          tolerance: 0.05,
          at: 0.5,
        },
      ],
    });
    expect(expected[0].at).toBe(0.5);
    expect(outcome).toBe("passed");
  });
  it("tells what can't be tested as it is", () => {
    expect(
      run([ball("ball", 0, 0)], {
        expect: [{ of: "nobody", property: "speed", value: 1, tolerance: 1 }],
      }).outcome,
    ).toBe("invalid_configuration");
    expect(
      run([ball("ball", 0, 0), slider("s", "nobody", "mass", 1)]).outcome,
    ).toBe("invalid_configuration");
  });
});

describe("what kind of scene it is", () => {
  const kind = (...parts: ExcalidrawElement[]) => mechanismOf(parts).kind;
  it("is told by its parts", () => {
    expect(kind(ball("a", 0, 0))).toBe("native_physics");
    expect(kind(html)).toBe("html_simulation");
    expect(kind(html, ball("a", 0, 0))).toBe("hybrid_simulation");
    expect(kind(drawn({ id: "t", type: "text" }))).toBe("drawing");
    // it hangs between its ends, with nothing on it
    const rope = drawn({
      ...{ id: "r", type: "line", x: 0, y: 0, width: 200, height: 80 },
      points: [
        [0, 0],
        [100, 80],
        [200, 0],
      ],
      customData: { physics: { behaves: "rope", fixed: [0, 1] } },
    });
    expect(kind(rope)).toBe("native_physics");
    expect(run([rope]).outcome).toBe("measured");
    expect(
      kind(
        drawn({
          id: "v",
          type: "rectangle",
          customData: { control: { kind: "value", formula: "t" } },
        }),
      ),
    ).toBe("analytical_visualization");
  });
  it("names what falls only because it is a circle or a box", () => {
    const { bodies, automatic } = mechanismOf([
      ball("meant", 0, 0, { mass: 1 }),
      ball("not", 100, 0),
    ]);
    expect(bodies).toEqual(["meant", "not"]);
    expect(automatic).toEqual(["not"]);
  });
});

describe("an exercise, by somebody who isn't there", () => {
  const behaves = (id: string, x: number, behavior: unknown) =>
    drawn({ id, type: "ellipse", x, y: 0, customData: { behavior } });
  const place = (id: string, x: number) =>
    drawn({ id, type: "rectangle", x, y: 400, width: 60, height: 60 });
  const parts = [
    place("p1", 0),
    place("p2", 300),
    behaves("a", 0, { drag: true, target: "p1", step: 1 }),
    behaves("b", 300, { drag: true, target: "p2", step: 1 }),
    behaves("well", 600, { after: 1 }),
    behaves("again", 900, { click: [{ do: "reset" }] }),
  ];
  const shownOf = ({ exercise }: ReturnType<typeof run>, id: string) =>
    exercise!.things.find((thing) => thing.id === id);
  it("is an exercise, not physics", () => {
    expect(mechanismOf(parts).kind).toBe("interactive_exercise");
  });
  it("is done when all is in its place, and only then", () => {
    const half = run(parts, { script: [{ at: 0.1, drag: "a", to: "p1" }] });
    expect(half.script[0].result).toBe("right");
    expect(half.exercise!.done).toEqual([]);
    expect(shownOf(half, "well")!.shown).toBe(false);
    const all = run(parts, {
      script: [
        { at: 0.2, drag: "b", to: "p2" },
        { at: 0.1, drag: "a", to: "p1" },
      ],
    });
    expect(all.script.map(({ drag }) => drag)).toEqual(["a", "b"]);
    expect(all.exercise!.done).toEqual([1]);
    expect(shownOf(all, "well")!.shown).toBe(true);
  });
  it("sends back what was put in the wrong place, and lets lie the rest", () => {
    const { script, exercise } = run(parts, {
      script: [
        { at: 0, drag: "a", to: "p2" },
        { at: 0.1, drag: "b", to: [150, 200] },
      ],
    });
    expect(script.map(({ result }) => result)).toEqual(["wrong", "free"]);
    const [a, b] = ["a", "b"].map(
      (id) => exercise!.things.find((thing) => thing.id === id)!,
    );
    expect([a.x, a.y, a.placed]).toEqual([20, 20, false]);
    expect([b.x, b.y, b.placed]).toEqual([150, 200, false]);
  });
  it("begins anew by a tap", () => {
    const { script, exercise } = run(parts, {
      script: [
        { at: 0, drag: "a", to: "p1" },
        { at: 0.1, drag: "b", to: "p2" },
        { at: 0.2, tap: "again" },
      ],
    });
    expect(script[2].result).toBe("tapped");
    expect(exercise!.done).toEqual([]);
    expect(exercise!.things.every(({ placed }) => !placed)).toBe(true);
  });
  it("can't take what isn't there, or is in its place", () => {
    const { script } = run(parts, {
      script: [
        { at: 0, tap: "well" },
        { at: 0, drag: "a", to: "p1" },
        { at: 0.1, drag: "a", to: "p2" },
        { at: 0.2, drag: "p1", to: "p2" },
      ],
    });
    expect(script.map(({ result }) => result)).toEqual([
      "hidden",
      "right",
      "placed",
      "fixed",
    ]);
  });
});
