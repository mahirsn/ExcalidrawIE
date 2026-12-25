import { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import acceptance from "./fixtures/acceptance.json";
import { bound, choicesFor } from "./bind";
import { measure } from "./measure";
import {
  adoptCopies,
  define,
  detach,
  isPart,
  partsOf,
  readDefinition,
  setParts,
} from "./model";
import { createPlayer, TICK } from "./player";
import { SCENE_SAMPLES } from "./samples";
import { physicsOf } from "./things";
import { IN_ENGLISH } from "./samplesInEnglish";
import { createSession } from "./session";

const G = 9.81;

const make = (
  type: string,
  id: string,
  [x, y, width, height]: number[],
  physics?: {},
  more: {} = {},
) =>
  ({
    id,
    type,
    x,
    y,
    width,
    height,
    angle: 0,
    isDeleted: false,
    locked: false,
    groupIds: [],
    frameId: "f",
    version: 1,
    versionNonce: 1,
    ...(physics && { customData: { physics } }),
    ...more,
  } as unknown as ExcalidrawElement);
const line = (id: string, points: number[][], physics?: {}) => {
  const [[x, y]] = points;
  return make("line", id, [x, y, 0, 0], physics, {
    points: points.map((point) => [point[0] - x, point[1] - y]),
  });
};

/** A scene of the acceptance tests, as an agent would send it. */
const given = (scene: keyof typeof acceptance) =>
  (acceptance[scene] as any[])
    .map((element, i) => ({ id: `${element.type}-${i}`, ...element }))
    .filter(({ type }) => type !== "frame" && type !== "text")
    .map(({ id, type, x, y, width, height, angle, points, physics }) =>
      points
        ? line(id, points, physics)
        : make(type, id, [x, y, width, height], physics, {
            angle: ((angle ?? 0) * Math.PI) / 180,
          }),
    );
const seconds = (time: number) => Math.round(time / TICK);

describe("the definition of a scene", () => {
  const frame = make("frame", "f", [0, 0, 500, 500], undefined, {
    frameId: null,
  });
  const box = make("rectangle", "box", [0, 0, 50, 50], { mass: 2 });
  const note = make("freedraw", "note", [0, 0, 5, 5], undefined, {
    points: [
      [0, 0],
      [5, 5],
    ],
  });
  const scene = setParts(
    define([box, note, frame], "f", { speed: 0.5 }),
    "f",
    ({ id }) => id === "box",
  );

  it("is kept in the frame, and names its parts", () => {
    expect(readDefinition(scene[2])).toMatchObject({
      frame: "f",
      speed: 0.5,
      autoplay: false,
    });
    expect(partsOf(scene, "f").map(({ id }) => id)).toEqual(["box"]);
    expect(physicsOf(partsOf(scene, "f"))?.bodies).toHaveLength(1);
  });

  it("counts only what it knows", () => {
    const of = (value: unknown) =>
      readDefinition({ type: "frame", id: "f", customData: { scene: value } });
    expect(
      of({
        ...{ v: 1, speed: 1e9, autoplay: "yes", run: "alert(1)" },
        stages: [{ at: 9, name: "b", waits: 1 }, "x", { at: -4, name: 3 }],
      }),
    ).toEqual({
      v: 1,
      frame: "f",
      autoplay: false,
      speed: 4,
      trails: false,
      arrows: false,
      seed: 1,
      loop: false,
      walls: false,
      fieldLines: false,
      potentials: false,
      stages: [
        { at: 0, name: "", waits: false },
        { at: 9, name: "b", waits: false },
      ],
    });
    expect(of({ v: 2 })).toBe(null);
    expect(of("no")).toBe(null);
  });

  it("is a drawing again, that still knows how things behave", () => {
    const drawing = detach(scene, "f");
    expect(readDefinition(drawing[2])).toBe(null);
    expect(drawing.some(isPart)).toBe(false);
    expect(drawing[0].customData).toEqual({ physics: { mass: 2 } });
  });

  it("gives a copy names of its own", () => {
    const names: Record<string, string> = { box: "box2", note: "n2", f: "f2" };
    const speaking = scene.map((element) =>
      element.id === "box"
        ? {
            ...element,
            customData: {
              ...element.customData,
              behavior: { click: [{ do: "hide", ids: ["box", "elsewhere"] }] },
            },
          }
        : element,
    );
    const copies = speaking.map((element) => ({
      ...element,
      id: names[element.id],
      frameId: element.frameId && names[element.frameId],
    })) as ExcalidrawElement[];
    expect(adoptCopies(speaking)).toBe(null);
    const all = adoptCopies([...speaking, ...copies])!;
    expect(all.slice(0, 3)).toEqual(speaking);
    expect(readDefinition(all[5])?.frame).toBe("f2");
    expect(partsOf(all, "f2").map(({ id }) => id)).toEqual(["box2"]);
    expect(all[3].customData?.behavior.click[0].ids).toEqual([
      "box2",
      "elsewhere",
    ]);
    expect(adoptCopies(all)).toBe(null);
  });
});

describe("the clock of a scene", () => {
  const drop = () => physicsOf([make("ellipse", "b", [0, 0, 40, 40])]);

  it("is the same at 30, 60, 120 and 144 pictures a second", () => {
    const at = [30, 60, 120, 144].map((rate) => {
      const player = createPlayer(drop());
      for (let i = 0; i < rate; i++) {
        // some come late
        player.advance((i % 2 ? 1.2 : 0.8) / rate);
      }
      while (player.steps() < 118) {
        player.tick();
      }
      // a last step may be due only just after the second
      expect(player.steps()).toBeLessThanOrEqual(120);
      while (player.steps() < 120) {
        player.tick();
      }
      return player.state();
    });
    expect(new Set(at.map((state) => JSON.stringify(state))).size).toBe(1);
  });

  it("doesn't jump after the screen was away", () => {
    const player = createPlayer(drop());
    player.advance(3600);
    expect(player.time()).toBeLessThanOrEqual(0.05);
  });

  it("does the same after ten times back at the start", () => {
    const player = createPlayer(physicsOf(given("15")));
    const run = () => {
      for (let i = 0; i < 240; i++) {
        player.tick();
      }
      return JSON.stringify(player.state());
    };
    const first = run();
    for (let i = 0; i < 10; i++) {
      player.reset();
      expect(player.time()).toBe(0);
      expect(run()).toBe(first);
    }
  });

  it("puts parts between two steps, for the screen", () => {
    const player = createPlayer(drop());
    player.advance(0.05);
    const [[, , , , , before]] = player.places();
    player.advance(TICK / 2);
    const [[, , , , , after]] = player.places();
    expect(after).toBeGreaterThan(before);
  });
});

/**
 * What is measured against formulas. A step is 1/120 s, so the moment of a
 * contact is known to one step; lengths and speeds are to be right to 1 %,
 * where nothing else is said: that is less than a pen's width in a drawing.
 */
describe("the physics of a scene", () => {
  it("10: things fall alike, whatever they weigh", () => {
    const { firstContact, sound } = measure(given("10"), {
      steps: seconds(1),
      every: 60,
    })!;
    const times = Object.values(firstContact);
    expect(sound).toBe(true);
    expect(times).toHaveLength(3);
    // 2.80 m
    const formula = Math.sqrt((2 * 2.8) / G);
    for (const time of times) {
      expect(Math.abs(time - formula)).toBeLessThanOrEqual(TICK);
    }
    expect(Math.max(...times) - Math.min(...times)).toBeLessThanOrEqual(TICK);
  });

  it("11: blocks slide the less, the more friction there is", () => {
    const parts = given("11");
    const { samples } = measure(parts, { steps: seconds(0.5), every: 12 })!;
    const [ids, last] = [
      samples[0].bodies.map(({ id }) => id),
      samples.at(-1)!.bodies,
    ];
    const slope = Math.atan2(1906 - 1782, 1408 - 1242);
    const frictions = [0.01, 0.4, 1];
    ids.forEach((id, i) => {
      const before = samples.at(-2)!.bodies[i].speed;
      const gained = (last[i].speed - before) / 0.1;
      // both surfaces have the same: that is also their mean
      const wanted = Math.max(
        0,
        G * (Math.sin(slope) - frictions[i] * Math.cos(slope)),
      );
      expect(Math.abs(gained - wanted), id).toBeLessThan(0.15);
    });
  });

  it("12: a ball that leaves an edge flies as the formula says", () => {
    const { samples } = measure(given("12"), {
      steps: seconds(2.5),
      every: 1,
    })!;
    const flight = samples.filter(
      ({ bodies: [ball] }) => ball.x > 2395 && ball.y < 2010 && !ball.touches,
    );
    const [first] = flight;
    const last = flight.at(-1)!;
    const time = last.time - first.time;
    const [a, b] = [first.bodies[0], last.bodies[0]];
    expect(time).toBeGreaterThan(0.4);
    expect((b.x - a.x) / 100 / (a.vx * time)).toBeCloseTo(1, 2);
    expect(
      (b.y - a.y) / 100 / (-a.vy * time + (G * time ** 2) / 2),
    ).toBeCloseTo(1, 2);
  });

  it("13: a tower of 28 blocks stands still", () => {
    const { samples, cost } = measure(given("13"), {
      steps: seconds(30),
      every: seconds(2),
    })!;
    const settled = samples[1].bodies;
    const last = samples.at(-1)!.bodies;
    expect(last).toHaveLength(28);
    last.forEach(({ x, y, speed }, i) => {
      // half a unit is a quarter of the width of their lines
      expect(Math.hypot(x - settled[i].x, y - settled[i].y)).toBeLessThan(0.5);
      expect(speed).toBeLessThan(0.01);
    });
    // eslint-disable-next-line no-console
    console.log("28 blocks, ms a step", cost);
  }, 60_000);

  it("14: nothing small and fast falls through thin floors", () => {
    const { samples } = measure(given("14"), {
      steps: seconds(4),
      every: 1,
    })!;
    for (const { bodies } of samples) {
      // the floors begin at 1972, and the balls are 14 wide
      expect(Math.max(...bodies.map(({ y }) => y))).toBeLessThan(1967);
    }
  });

  it("15: only a hit beside the middle turns a block", () => {
    const { mostSpin } = measure(given("15"), {
      steps: seconds(2),
      every: 240,
    })!;
    const spins = Object.entries(mostSpin)
      .filter(([id]) => id.startsWith("rectangle"))
      .map(([, spin]) => spin);
    expect(spins).toHaveLength(2);
    expect(Math.min(...spins)).toBeLessThan(0.01);
    expect(Math.max(...spins)).toBeGreaterThan(1);
  });

  it("a hit beside the middle, in the air, keeps momentum and spin", () => {
    const free = { gravity: 0, bounce: 1, friction: 0 };
    const parts = [
      make("rectangle", "block", [0, 0, 100, 100], { ...free, mass: 2 }),
      make("ellipse", "ball", [-200, 5, 40, 40], {
        ...free,
        mass: 1,
        speedX: 3,
      }),
    ];
    const { samples, energy } = measure(parts, { steps: 240, every: 240 })!;
    const [block, ball] = samples[1].bodies;
    expect(2 * block.vx + ball.vx).toBeCloseTo(3, 3);
    expect(2 * block.vy + ball.vy).toBeCloseTo(0, 3);
    // about where the block was: r × p, 0.25 m above the middle
    const inertia = (2 * (1 + 1)) / 12;
    const about =
      inertia * block.spin +
      2 * ((block.x - 50) * -block.vy - (block.y - 50) * block.vx) * 0.01 +
      ((ball.x - 50) * -ball.vy - (ball.y - 50) * ball.vx) * 0.01;
    expect(about).toBeCloseTo(3 * 0.25, 2);
    expect(energy.end / energy.start).toBeCloseTo(1, 2);
    expect(block.spin).toBeGreaterThan(0.5);
  });

  it("swings 3 m from 30 degrees in 3.54 s", () => {
    const [x, y] = [300 * Math.sin(Math.PI / 6), 300 * Math.cos(Math.PI / 6)];
    const { samples, worstGap, energy } = measure(
      [
        line(
          "rod",
          [
            [0, 0],
            [x, y],
          ],
          { behaves: "rod" },
        ),
        make("ellipse", "b", [x - 10, y - 10, 20, 20], { mass: 1 }),
      ],
      { steps: seconds(18), every: 1 },
    )!;
    const passed = samples.flatMap(({ time, bodies: [ball] }, i) => {
      const before = samples[i - 1]?.bodies[0].x;
      return before > 0 && ball.x <= 0
        ? time - (TICK * ball.x) / (ball.x - before)
        : [];
    });
    const period = (passed.at(-1)! - passed[0]) / (passed.length - 1);
    expect(period).toBeCloseTo(3.536, 2);
    expect(worstGap).toBeLessThan(0.002);
    expect(Math.abs(energy.end - energy.start)).toBeLessThan(0.05);
  });

  it.each([20, 200, 1000])("a spring of %d N/m keeps its time", (stiffness) => {
    const zigzag = Array.from({ length: 13 }, (_, i) => [
      i % 12 ? (i % 2 ? 25 : -25) : 0,
      i * 12.5,
    ]);
    const { samples } = measure(
      [
        line("s", zigzag, { behaves: "spring", stiffness }),
        make("ellipse", "b", [-30, 150, 60, 60], { mass: 1 }),
      ],
      { steps: seconds(10), every: 1 },
    )!;
    const lows = samples.flatMap(({ time, bodies: [{ y }] }, i) =>
      samples[i - 1]?.bodies[0].y > y &&
      samples[i - 2]?.bodies[0].y <= samples[i - 1].bodies[0].y
        ? [[time, samples[i - 1].bodies[0].y]]
        : [],
    );
    const period = (lows.at(-1)![0] - lows[0][0]) / (lows.length - 1);
    expect(period / (2 * Math.PI * Math.sqrt(1 / stiffness))).toBeCloseTo(1, 2);
    // it loses less than 3 % of its way in ten seconds
    const middle = 180 + (100 * G) / stiffness;
    expect((lows.at(-1)![1] - middle) / (lows[0][1] - middle)).toBeGreaterThan(
      0.97,
    );
  });

  it.each([
    [25, 0.6, 0.4],
    [35, 0.4, 0.3],
    [20, 0.1, 0.1],
  ])("a slope of %d°: static %d, kinetic %d", (degrees, held, slid) => {
    const a = (degrees * Math.PI) / 180;
    const middle = [
      100 * Math.cos(a) + 21 * Math.sin(a),
      100 * Math.sin(a) - 21 * Math.cos(a),
    ];
    const { samples } = measure(
      [
        line(
          "slope",
          [
            [0, 0],
            [900 * Math.cos(a), 900 * Math.sin(a)],
          ],
          { behaves: "stays" },
        ),
        make(
          "rectangle",
          "b",
          [middle[0] - 21, middle[1] - 21, 42, 42],
          { mass: 2, friction: slid, staticFriction: held, bounce: 0 },
          { angle: a },
        ),
      ],
      { steps: 120, every: 120 },
    )!;
    const [{ speed, normal, friction }] = samples[1].bodies;
    const slides = Math.tan(a) > held;
    const pull = G * Math.sin(a);
    expect(speed).toBeCloseTo(slides ? pull - slid * G * Math.cos(a) : 0, 1);
    expect(normal).toBeCloseTo(2 * G * Math.cos(a), 1);
    expect(friction).toBeCloseTo(
      slides ? slid * 2 * G * Math.cos(a) : 2 * pull,
      1,
    );
  });
});

describe("a label", () => {
  it("goes with the one thing it is in a group with", () => {
    const [ball] = convertToExcalidrawElements([
      { type: "ellipse", x: 0, y: 0, width: 50, height: 50 },
    ]);
    const text = make("text", "t", [0, 60, 50, 20], undefined, {
      groupIds: ["g"],
      containerId: null,
    });
    const scene = physicsOf([{ ...ball, groupIds: ["g"] } as any, text]);
    expect(scene?.bodies[0].ids).toEqual([ball.id, "t"]);
  });
});

describe("a control that is tied by hand", () => {
  const ball = make("ellipse", "ball", [0, 0, 40, 40]);
  const knob = (control: {}) =>
    make("rectangle", "knob", [0, 200, 120, 140], undefined, {
      strokeColor: "#1e1e1e",
      customData: { control: { kind: "knob", name: "k1", ...control } },
    });
  const tie = (control: {}, id: string) => {
    const session = createSession([ball, knob(control)]);
    const property = choicesFor(session, "knob", ["ball"]).find(
      (one) => one.id === id,
    )!;
    return { ...control, ...bound(session, "knob", ["ball"], property, false) };
  };

  it("counts as the first property does", () => {
    const { min, max, digits, bindings } = tie({}, "x");
    expect(max! - min!).toBeGreaterThan(100);
    expect(digits).toBe(0);
    expect(bindings![0].range).toBeUndefined();
  });

  it("goes from end to end of one that counts otherwise", () => {
    const across = { ...tie({}, "x"), min: 0, max: 1000, value: 668 };
    const both = tie(across, "friction");
    expect(both.bindings![1].range).toEqual([0, 1]);
    const session = createSession([ball, knob(both)]);
    expect(session.current({ of: "ball", property: "friction" })).toBeCloseTo(
      0.668,
      5,
    );
  });

  it("gives one that counts alike the same number", () => {
    const { bindings } = tie(tie({}, "friction"), "staticFriction");
    expect(bindings![1].range).toBeUndefined();
  });
});

describe("the samples", () => {
  it("say all in English too", () => {
    const said = SCENE_SAMPLES.flatMap(({ things, stages = [] }) => [
      ...things.flatMap(({ text = "", control }) => [
        text,
        control?.label ?? "",
      ]),
      ...stages.map(({ name }) => name),
    ]);
    const isTurkish = (text: string) => /[çğıöşüÇĞİÖŞÜ]/.test(text);
    expect(said.filter((text) => isTurkish(text) && !IN_ENGLISH[text])).toEqual(
      [],
    );
    expect(Object.values(IN_ENGLISH).filter(isTurkish)).toEqual([]);
  });
});
