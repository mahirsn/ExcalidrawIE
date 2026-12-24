/**
 * Experiments whose outcome is known on paper. Each is a scene of ordinary
 * shapes, played by the same engine as any other, and what is measured is
 * put beside what the formula says. How far off it may be is written down
 * with it, before anything is measured. They run in the tests, on a device
 * and on the server for agents, also with coarser and finer steps.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { measure } from "./measure";
import { TICK } from "./player";

import type { Expected } from "./measure";

type XY = readonly [number, number];
export type Experiment = {
  id: string;
  /** the entry of capabilities.ts it speaks for */
  mechanism: string;
  title: { en: string; tr: string };
  formula: string;
  parts: ExcalidrawElement[];
  seconds: number;
  expect: Expected[];
};
export type Validation = {
  id: string;
  mechanism: string;
  formula: string;
  /** how much finer the steps were than usual */
  fine: number;
  passed: boolean;
  compared: {
    property: string;
    at: number;
    analytic: number;
    measured: number | null;
    error: number | null;
    relative: number | null;
    tolerance: number;
  }[];
  /** ms for a step of 1/120 s, the median, where it ran */
  cost: number;
};

const G = 9.81;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

const thing = (
  type: string,
  id: string,
  [x, y, width, height]: readonly number[],
  physics: Record<string, unknown>,
  more: Record<string, unknown> = {},
) =>
  ({
    ...{ id, type, x, y, width, height, angle: 0, isDeleted: false },
    ...{ locked: false, groupIds: [], frameId: null, version: 1 },
    ...{ strokeColor: "#1e1e1e", boundElements: null },
    customData: { physics },
    ...more,
  } as unknown as ExcalidrawElement);
const line = (id: string, points: readonly XY[], physics = {}) => {
  const [[x, y]] = points;
  return thing("line", id, [x, y, 0, 0], physics, {
    points: points.map((point) => [point[0] - x, point[1] - y]),
  });
};
const ball = (
  id: string,
  [x, y]: XY,
  physics: Record<string, unknown> = {},
  r = 20,
) => thing("ellipse", id, [x - r, y - r, 2 * r, 2 * r], physics);
const block = (
  id: string,
  [x, y]: XY,
  physics: Record<string, unknown>,
  angle = 0,
) => thing("rectangle", id, [x - 40, y - 20, 80, 40], physics, { angle });
const STAYS = { behaves: "stays" };

/** What `of` should show; `share` of it, and at least `least`, may be off. */
const says = (
  of: string,
  property: string,
  at: number,
  value: number,
  share: number,
  least = 0.002,
): Expected => ({
  ...{ of, property, value },
  // the clock goes in steps: the formula is asked for the same moment
  at: Math.round(at / TICK) * TICK,
  tolerance: Math.max(least, Math.abs(value) * share),
});
/** The moment of a step, near a time that a formula gave. */
const step = (time: number) => Math.round(time / TICK) * TICK;

/** The whole swing of a pendulum by the mean of Gauss: exact. */
const periodOf = (length: number, angle: number) => {
  let [a, b] = [1, Math.cos(angle / 2)];
  for (let i = 0; i < 8; i++) {
    [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  }
  return (2 * Math.PI * Math.sqrt(length / G)) / a;
};
/** Where a pendulum is, by very small steps of Runge and Kutta. */
const swing = (length: number, angle: number, time: number) => {
  const count = Math.ceil(time * 20000);
  const h = time / count;
  let [now, speed] = [angle, 0];
  const pull = (at: number) => (-G / length) * Math.sin(at);
  for (let i = 0; i < count; i++) {
    const [a1, b1] = [speed, pull(now)];
    const [a2, b2] = [speed + (h / 2) * b1, pull(now + (h / 2) * a1)];
    const [a3, b3] = [speed + (h / 2) * b2, pull(now + (h / 2) * a2)];
    const [a4, b4] = [speed + h * b3, pull(now + h * a3)];
    now += (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
    speed += (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
  }
  return now;
};
const pendulum = (
  degrees: number,
  behaves: "rod" | "rope",
): ExcalidrawElement[] => {
  const [x, y] = [200 * Math.sin(rad(degrees)), 200 * Math.cos(rad(degrees))];
  return [
    ball("bob", [x, y], { mass: 1 }, 10),
    line(
      "holds",
      [
        [0, 0],
        [x, y],
      ],
      { behaves },
    ),
  ];
};
/** A slope through the origin, and the middle of what lies on it. */
const slope = (degrees: number, away: number) => {
  const [cos, sin] = [Math.cos(rad(degrees)), Math.sin(rad(degrees))];
  return {
    ground: (physics: Record<string, unknown>) =>
      line(
        "slope",
        [
          [-600 * cos, -600 * sin],
          [1400 * cos, 1400 * sin],
        ],
        { ...STAYS, ...physics },
      ),
    on: [away * sin, -away * cos] as XY,
  };
};

const at = (time: number) => step(time);

export const EXPERIMENTS: readonly Experiment[] = [
  {
    id: "free_fall",
    mechanism: "gravity",
    title: { en: "Free fall", tr: "Serbest düşüş" },
    formula: "v = g·t, s = g·t²/2",
    parts: [ball("ball", [0, 0], { mass: 3 })],
    seconds: 2,
    expect: [
      says("ball", "speed", 1, G, 0.002),
      says("ball", "awayY", 1, -G / 2, 0.005),
      says("ball", "awayY", 2, -2 * G, 0.005),
    ],
  },
  {
    id: "projectile",
    mechanism: "gravity",
    title: { en: "Thrown at 40°", tr: "40° ile atış" },
    formula: "x = v₀·cos θ·t, y = v₀·sin θ·t − g·t²/2",
    parts: [
      ball("ball", [0, 0], {
        speedX: 10 * Math.cos(rad(40)),
        speedY: 10 * Math.sin(rad(40)),
      }),
    ],
    seconds: 1.5,
    expect: [
      says("ball", "awayX", 1.5, 15 * Math.cos(rad(40)), 0.002),
      says("ball", "awayY", 0.5, 5 * Math.sin(rad(40)) - G / 8, 0.005, 0.01),
      says(
        "ball",
        "awayY",
        1.5,
        15 * Math.sin(rad(40)) - (G * 2.25) / 2,
        0.005,
        0.02,
      ),
    ],
  },
  (() => {
    const { ground, on } = slope(30, 20);
    const a = G * (Math.sin(rad(30)) - 0.2 * Math.cos(rad(30)));
    return {
      id: "sliding",
      mechanism: "friction",
      title: {
        en: "Slides down 30°, μ = 0.2",
        tr: "30° eğimde kayma, μ = 0,2",
      },
      formula: "a = g·(sin θ − μ·cos θ)",
      parts: [
        ground({ friction: 0.2, staticFriction: 0.2 }),
        block(
          "block",
          on,
          { friction: 0.2, staticFriction: 0.2, mass: 2 },
          rad(30),
        ),
      ],
      seconds: 1.5,
      expect: [
        says("block", "speed", 1, a, 0.01),
        says("block", "displacement", 1.5, (a * 2.25) / 2, 0.01),
        says(
          "block",
          "frictionForce",
          1,
          0.2 * 2 * G * Math.cos(rad(30)),
          0.02,
        ),
      ],
    };
  })(),
  (() => {
    const { ground, on } = slope(30, 20);
    const both = { friction: 0.3, staticFriction: 0.7 };
    return {
      id: "holding",
      mechanism: "friction",
      title: {
        en: "Held on 30° by μₛ = 0.7",
        tr: "μₛ = 0,7 ile 30° eğimde durma",
      },
      formula: "tan θ < μₛ: it stays, F = m·g·sin θ",
      parts: [ground(both), block("block", on, { ...both, mass: 2 }, rad(30))],
      seconds: 3,
      expect: [
        says("block", "displacement", 3, 0, 0, 0.005),
        says("block", "frictionForce", 3, 2 * G * Math.sin(rad(30)), 0.02),
      ],
    };
  })(),
  (() => {
    const { ground, on } = slope(20, 20);
    const a = (2 / 3) * G * Math.sin(rad(20));
    return {
      id: "rolling",
      mechanism: "rolling",
      title: { en: "A disc rolls down 20°", tr: "20° eğimde yuvarlanan disk" },
      formula: "a = ⅔·g·sin θ, ω = v/r",
      parts: [
        ground({ friction: 0.9 }),
        ball("disc", on, { friction: 0.9, mass: 1 }),
      ],
      seconds: 1.5,
      expect: [
        says("disc", "speed", 1, a, 0.01),
        says("disc", "spinNow", 1, a / 0.2, 0.01),
      ],
    };
  })(),
  ...(
    [
      ["pendulum_small", 5, "rod"],
      ["pendulum_large", 60, "rod"],
      ["pendulum_rope", 30, "rope"],
    ] as const
  ).map(([id, degrees, how]): Experiment => {
    const whole = periodOf(2, rad(degrees));
    // at the lowest point it is fastest: there a wrong period shows most
    const place = (time: number) =>
      2 * (Math.sin(swing(2, rad(degrees), time)) - Math.sin(rad(degrees)));
    const [first, later] = [at(whole / 4), at(whole * 2.25)];
    return {
      id,
      mechanism: how === "rod" ? "rod" : "rope",
      title: {
        en: `Pendulum of 2 m from ${degrees}°, on a ${how}`,
        tr: `2 m sarkaç, ${degrees}°, ${how === "rod" ? "çubukta" : "ipte"}`,
      },
      formula: "θ″ = −(g/L)·sin θ",
      parts: pendulum(degrees, how),
      seconds: later,
      expect: [
        says("bob", "awayX", first, place(first), 0.01),
        // two whole swings later: 1 % of the period is 14 % of the way
        says("bob", "awayX", later, place(later), 0.04),
      ],
    };
  }),
  (() => {
    const [k, m] = [40, 1];
    const w = Math.sqrt(k / m);
    const fall = (t: number) => (-m * G * (1 - Math.cos(w * t))) / k;
    const [first, later] = [at(Math.PI / 2 / w), at((9 * Math.PI) / 2 / w)];
    return {
      id: "spring",
      mechanism: "spring",
      title: { en: "1 kg on a spring of 40 N/m", tr: "40 N/m yayda 1 kg" },
      formula: "y = −(m·g/k)·(1 − cos √(k/m)·t)",
      parts: [
        ball("bob", [0, 200], { mass: m }),
        line(
          "spring",
          [
            [0, 0],
            [0, 200],
          ],
          { behaves: "spring", stiffness: k },
        ),
      ],
      seconds: later,
      expect: [
        says("bob", "awayY", first, fall(first), 0.01),
        says("bob", "awayY", later, fall(later), 0.04),
        says("bob", "awayY", at(Math.PI / w), fall(at(Math.PI / w)), 0.01),
      ],
    };
  })(),
  (() => {
    const [k, m, c] = [40, 1, 2];
    const [w0, d] = [Math.sqrt(k / m), c / (2 * m)];
    const w = Math.sqrt(w0 ** 2 - d ** 2);
    const fall = (t: number) =>
      ((-m * G) / k) *
      (1 - Math.exp(-d * t) * (Math.cos(w * t) + (d / w) * Math.sin(w * t)));
    return {
      id: "damped_spring",
      mechanism: "spring",
      title: {
        en: "The same, damped by 2 N·s/m",
        tr: "Aynısı, 2 N·s/m sönümle",
      },
      formula: "m·y″ + c·y′ + k·y = −m·g",
      parts: [
        ball("bob", [0, 200], { mass: m }),
        line(
          "spring",
          [
            [0, 0],
            [0, 200],
          ],
          {
            ...{ behaves: "spring", stiffness: k, damping: c },
          },
        ),
      ],
      seconds: 2,
      expect: [
        says("bob", "awayY", 0.5, fall(0.5), 0.02),
        says("bob", "awayY", 2, fall(2), 0.02),
      ],
    };
  })(),
  ...(
    [
      ["elastic_hit", 1, 1, 3],
      ["dead_hit", 0, 1, 3],
    ] as const
  ).map(([id, e, m1, m2]): Experiment => {
    const middle = (m1 * 2) / (m1 + m2);
    return {
      id,
      mechanism: "collision",
      title: e
        ? { en: "1 kg hits 3 kg, e = 1", tr: "1 kg, 3 kg'a çarpar, e = 1" }
        : { en: "1 kg hits 3 kg, e = 0", tr: "1 kg, 3 kg'a çarpar, e = 0" },
      formula: "m₁v₁ + m₂v₂ stays, v₂′ − v₁′ = e·(v₁ − v₂)",
      parts: [
        ball("a", [0, 0], { mass: m1, bounce: e, gravity: 0, speedX: 2 }),
        ball("b", [100, 0], { mass: m2, bounce: e, gravity: 0 }),
      ],
      seconds: 1,
      expect: [
        says("a", "vx", 1, middle - (e * m2 * 2) / (m1 + m2), 0.005, 0.01),
        says("b", "vx", 1, middle + (e * m1 * 2) / (m1 + m2), 0.005, 0.01),
      ],
    };
  }),
  (() => {
    const down = Math.sqrt(2 * G * 1);
    const [hit, up] = [Math.sqrt(2 / G), 0.8 * down];
    const later = at(hit + up / G);
    return {
      id: "bounce",
      mechanism: "collision",
      title: { en: "Falls 1 m, e = 0.8", tr: "1 m'den düşme, e = 0,8" },
      formula: "h′ = e²·h",
      parts: [
        line(
          "floor",
          [
            [-300, 0],
            [300, 0],
          ],
          { ...STAYS, bounce: 0 },
        ),
        ball("ball", [0, -120], { bounce: 0.8, mass: 1 }),
      ],
      seconds: later,
      // from 1 m up to 0.64 m
      expect: [says("ball", "awayY", later, 0.64 - 1, 0.03)],
    };
  })(),
  (() => {
    const [m, c] = [1, 2];
    const speed = (t: number) => ((m * G) / c) * (1 - Math.exp((-c * t) / m));
    return {
      id: "drag",
      mechanism: "drag",
      title: {
        en: "Falls through what slows it",
        tr: "Dirençli ortamda düşüş",
      },
      formula: "v = (m·g/c)·(1 − e^(−c·t/m))",
      parts: [ball("ball", [0, 0], { mass: m, drag: c })],
      seconds: 3,
      expect: [
        says("ball", "speed", 0.5, speed(0.5), 0.01),
        says("ball", "speed", 3, speed(3), 0.01),
      ],
    };
  })(),
  {
    id: "force_and_torque",
    mechanism: "force",
    title: {
      en: "Pushed by 6 N, turned by 0.4 N·m",
      tr: "6 N itme, 0,4 N·m döndürme",
    },
    formula: "a = F/m, α = τ/(m·r²/2)",
    parts: [
      ball("disc", [0, 0], { mass: 2, gravity: 0, forceX: 6, torque: 0.4 }),
    ],
    seconds: 1,
    expect: [
      says("disc", "vx", 1, 3, 0.005),
      says("disc", "spinNow", 1, 0.4 / ((2 * 0.2 ** 2) / 2), 0.005),
    ],
  },
  {
    id: "two_rods",
    mechanism: "rod",
    title: {
      en: "Double pendulum keeps its energy",
      tr: "Çift sarkaç enerjisini korur",
    },
    formula: "E stays: 2·m·g·h at the start",
    parts: [
      ball("a", [150, 0], { mass: 1 }, 10),
      ball("b", [300, 0], { mass: 1 }, 10),
      line(
        "one",
        [
          [0, 0],
          [150, 0],
        ],
        { behaves: "rod" },
      ),
      line(
        "two",
        [
          [150, 0],
          [300, 0],
        ],
        { behaves: "rod" },
      ),
      // so that heights are told from 3 m below
      line(
        "floor",
        [
          [-400, 400],
          [400, 400],
        ],
        STAYS,
      ),
    ],
    seconds: 5,
    // of the 3 m·m·g that it can turn into motion, 10 % in five seconds
    expect: [
      {
        ...{ of: "scene", property: "energy", at: 5 },
        ...{ value: 2 * G * 4, tolerance: 0.1 * G * 4.5 },
      },
    ],
  },
];

export const validate = (
  { id, mechanism, formula, parts, seconds, expect }: Experiment,
  fine = 1,
): Validation => {
  const steps = Math.round(seconds / TICK);
  const { outcome, expected, cost } = measure(parts, {
    ...{ steps, every: steps, expect, fine },
  })!;
  return {
    ...{ id, mechanism, formula, fine },
    passed: outcome === "passed",
    compared: expected.map((one) => ({
      property: `${one.of}.${one.property}`,
      at: one.at ?? seconds,
      analytic: Number(one.value),
      measured: one.measured === null ? null : Number(one.measured),
      error: one.error,
      relative: one.relative,
      tolerance: one.tolerance,
    })),
    cost: cost.half,
  };
};

/** All of them, or those of one mechanism, with coarser or finer steps. */
export const validateAll = (fine: unknown = 1, mechanism?: string) => {
  const by = [0.5, 1, 2].includes(fine as number) ? (fine as number) : 1;
  const results = EXPERIMENTS.filter(
    (one) => !mechanism || one.mechanism === mechanism,
  ).map((one) => validate(one, by));
  return {
    passed: results.filter(({ passed }) => passed).length,
    of: results.length,
    fine: by,
    results,
  };
};
