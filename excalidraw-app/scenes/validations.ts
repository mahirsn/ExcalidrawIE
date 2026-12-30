/**
 * Experiments whose outcome is known on paper. Each is a scene of ordinary
 * shapes, played by the same engine as any other, and what is measured is
 * put beside what the formula says. How far off it may be is written down
 * with it, before anything is measured. They run in the tests, on a device
 * and on the server for agents, also with coarser and finer steps.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { behind, bessel } from "../waves/slits";

import { measure } from "./measure";
import { TICK } from "./player";

import type { Area } from "./bounds";
import type { Expected } from "./measure";

type XY = readonly [number, number];
export type Experiment = {
  id: string;
  /** the entry of capabilities.ts it speaks for */
  mechanism: string;
  title: { en: string; tr: string };
  formula: string;
  parts: ExcalidrawElement[];
  /** the frame, whose edges are walls */
  walls?: Area;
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
/** N·m²/C², for charges in µC */
const COULOMB = 8987.5517923;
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
const animated = (id: string, [x, y]: XY, animation: unknown[]) => {
  const own = block(id, [x, y], {});
  return { ...own, customData: { ...own.customData, animation } };
};
const STAYS = { behaves: "stays" };
/** Something for light, moved by `animation` if there is one. */
const shone = <T extends ExcalidrawElement>(
  element: T,
  optics: Record<string, unknown>,
  animation?: unknown[],
): T => ({
  ...element,
  customData: { optics, ...(animation && { animation }) },
});
/** Light from a place, at so many degrees up from the right. */
const ray = (
  id: string,
  [x, y]: XY,
  angle: number,
  more: Record<string, unknown> = {},
) =>
  shone(
    line(id, [
      [x - 50 * Math.cos(rad(angle)), y + 50 * Math.sin(rad(angle))],
      [x, y],
    ]),
    { is: "source", ...more },
  );
const deg = (radians: number) => (radians * 180) / Math.PI;
/** Along a circle, from and to degrees up from the right. */
const arc = ([x, y]: XY, radius: number, from: number, to: number): XY[] =>
  Array.from({ length: 41 }, (_, i) => {
    const angle = rad(from + ((to - from) * i) / 40);
    return [x + radius * Math.cos(angle), y - radius * Math.sin(angle)];
  });
const PRISM: readonly XY[] = [
  [0, -173.205081],
  [100, 0],
  [-100, 0],
  [0, -173.205081],
];

/** Something for waves: units of the drawing, 1 cm each. */
const wet = <T extends ExcalidrawElement>(
  element: T,
  wave: Record<string, unknown>,
): T => ({ ...element, customData: { wave } });
const water = (width: number, height: number, speed: number) =>
  wet(thing("rectangle", "water", [0, 0, width, height], {}), {
    ...{ is: "tank", speed },
  });
const gauge = (id: string, at: XY) => wet(ball(id, at, {}, 4), { is: "probe" });
const bar = (id: string, points: readonly XY[]) =>
  wet(line(id, points), { is: "barrier" });
/** How high waves of 1 go that leave these places together. */
const heightOf = (from: readonly XY[], at: XY, wavelength: number) => {
  const all = from.map(([x, y]) =>
    bessel((2 * Math.PI * Math.hypot(at[0] - x, at[1] - y)) / wavelength),
  );
  return (
    Math.PI *
    Math.hypot(
      all.reduce((sum, [j]) => sum + j, 0),
      all.reduce((sum, [, y]) => sum + y, 0),
    )
  );
};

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

const fluid = (
  id: string,
  [top, bottom]: XY,
  physics: Record<string, unknown>,
) =>
  thing("rectangle", id, [-400, top, 800, bottom - top], {
    behaves: "fluid",
    ...physics,
  });
/** nothing but Archimedes */
const STILL = { resistance: 0, calming: 0 };

const TWO_WAVES: readonly XY[] = [
  // where they add up, and where they put each other out
  [400, 200],
  [400, 285],
  [300, 330],
];
/** Straight waves of 50 cm come to a wall; gauges stand 3 m behind it. */
const behindSlits = (
  id: string,
  title: Experiment["title"],
  slits: readonly XY[],
  rows: readonly number[],
): Experiment => {
  const [wall, wavelength] = [150, 50];
  const heights = behind(
    slits,
    wavelength,
    rows.map((y) => [450 - wall, y]),
  );
  const edges = [-100, ...slits.flat(), 600];
  return {
    ...{ id, mechanism: "wave", title },
    formula:
      "u = (k/2)·|∫ w·H₀(k·r) ds|, with w from (k/2)·∫ w·H₀ ds = 1 in the slits",
    parts: [
      water(500, 500, 2),
      wet(
        line("from", [
          [50, -100],
          [50, 600],
        ]),
        { is: "source", frequency: 4 },
      ),
      ...edges.flatMap((top, i) =>
        i % 2
          ? []
          : [
              bar(`bar${i}`, [
                [wall, top],
                [wall, edges[i + 1]],
              ]),
            ],
      ),
      ...rows.map((y) => gauge(`y${y}`, [450, y])),
    ],
    seconds: 3.5,
    expect: rows.map((y, i) =>
      says(`y${y}`, "waveHeight", 3.5, heights[i], 0.05, 0.03),
    ),
  };
};

/** Waves on a string of 4 m, 2 m/s fast. */
const STRINGS = (() => {
  const [long, speed, frequency, swing] = [400, 200, 1, 10];
  const string = (wave: Record<string, unknown>, points: XY[] = []) =>
    wet(line("string", [[0, 100], ...points, [long, 100]]), {
      ...{ is: "string", speed: speed / 100, frequency, swing },
      ...wave,
    });
  const sent = (way: number, t: number) =>
    t * speed > way
      ? swing * Math.sin(2 * Math.PI * frequency * (t - way / speed))
      : 0;
  const places = [70, 230, 350];
  const swung = (
    id: string,
    title: Experiment["title"],
    end: string,
    /** what comes back, beside what was sent */
    back: number,
    t: number,
    sign: string,
  ): Experiment => ({
    ...{ id, mechanism: "wave_on_string", title, seconds: t },
    formula: `u = A·sin(ω·(t − x/c))${sign}`,
    parts: [string({ end }), ...places.map((x) => gauge(`x${x}`, [x, 60]))],
    expect: places.map((x) =>
      says(
        ...([`x${x}`, "waveNow", t] as const),
        sent(x, t) + back * sent(2 * long - x, t),
        ...([0, 0.03 * swing] as const),
      ),
    ),
  });
  return [
    swung(
      "string_fixed",
      { en: "A string with a fixed end", tr: "Ucu sabit tel" },
      ...(["fixed", -1, 3.4, " − A·sin(ω·(t − (2L − x)/c))"] as const),
    ),
    swung(
      "string_loose",
      { en: "A string with a loose end", tr: "Ucu serbest tel" },
      ...(["loose", 1, 3.4, " + A·sin(ω·(t − (2L − x)/c))"] as const),
    ),
    swung(
      "string_open",
      { en: "A string without an end", tr: "Sonu olmayan tel" },
      ...(["open", 0, 7.15, ""] as const),
    ),
    {
      id: "string_plucked",
      mechanism: "wave_on_string",
      title: { en: "A plucked string", tr: "Çekilip bırakılan tel" },
      formula: "u(L/2) = h·(1 − 4t/T) for t ≤ T/2, T = 2L/c",
      parts: [
        string({ swing: 0 }, [[long / 2, 60]]),
        gauge("middle", [long / 2, 60]),
      ],
      seconds: 4,
      expect: [
        [0.5, 20],
        [1, 0],
        [2, -40],
        [3.5, 20],
        [4, 40],
      ].map(([at, value]) => says("middle", "waveNow", at, value, 0, 1.2)),
    } as Experiment,
  ];
})();

/** Circuits of drawn lines: each is a part, and they meet at their ends. */
const part = (
  id: string,
  points: readonly XY[],
  circuit: Record<string, unknown>,
): ExcalidrawElement => ({
  ...line(id, points),
  customData: { circuit },
});
const wire = (id: string, points: readonly XY[]): ExcalidrawElement => ({
  ...line(id, points),
  customData: {},
});
const [left, right, top, below] = [0, 400, 0, 300];
/** a battery on the left, from below to above, and wires around */
const battery = (volts: number, inner = 0) =>
  part(
    "battery",
    [
      [left, below],
      [left, top],
    ],
    { is: "battery", volts, inner },
  );

const CIRCUITS = (() => {
  const about = {
    mechanism: "circuit",
    seconds: 0.5,
  };
  return [
    (() => {
      const [volts, a, b, c] = [12, 2, 6, 3];
      const whole = a + (b * c) / (b + c);
      const all = volts / whole;
      return {
        ...{ id: "series_parallel", ...about },
        title: {
          en: "One resistor before two side by side",
          tr: "Seri ve paralel dirençler",
        },
        formula: "I = V/(R₁ + R₂R₃/(R₂ + R₃)), I₂ = I·R₃/(R₂ + R₃)",
        parts: [
          battery(volts),
          part(
            "a",
            [
              [left, top],
              [200, top],
            ],
            { is: "resistor", ohms: a },
          ),
          wire("over", [
            [200, top],
            [right, top],
          ]),
          part(
            "b",
            [
              [200, top],
              [200, below],
            ],
            { is: "resistor", ohms: b },
          ),
          part(
            "c",
            [
              [right, top],
              [right, below],
            ],
            {
              ...{ is: "lamp", ohms: c },
            },
          ),
          wire("back", [
            [right, below],
            [left, below],
          ]),
        ],
        expect: [
          says("a", "amperes", 0.5, all, 0.001),
          says("b", "amperes", 0.5, (all * c) / (b + c), 0.001),
          says("c", "watts", 0.5, ((all * b) / (b + c)) ** 2 * c, 0.001),
          says("battery", "watts", 0.5, volts * all, 0.001),
        ],
      };
    })(),
    (() => {
      const [volts, r1, r2, r3, r4, r5] = [10, 1, 2, 3, 4, 5];
      // Kirchhoff's first law in both middles, by Cramer's rule
      const [p, q] = [1 / r1 + 1 / r2 + 1 / r5, 1 / r3 + 1 / r4 + 1 / r5];
      const both = p * q - 1 / r5 ** 2;
      const a = ((volts / r1) * q + volts / r3 / r5) / both;
      const b = ((volts / r3) * p + volts / r1 / r5) / both;
      const [up, down, l, r]: XY[] = [
        [250, 0],
        [250, 300],
        [150, 150],
        [350, 150],
      ];
      return {
        ...{ id: "bridge", ...about },
        title: {
          en: "Wheatstone's bridge, out of balance",
          tr: "Dengesiz Wheatstone köprüsü",
        },
        formula:
          "(V − a)/R₁ = a/R₂ + (a − b)/R₅, (V − b)/R₃ + (a − b)/R₅ = b/R₄",
        parts: [
          battery(volts),
          wire("w1", [[left, top], up]),
          wire("w2", [[left, below], down]),
          part("r1", [up, l], { is: "resistor", ohms: r1 }),
          part("r2", [l, down], { is: "resistor", ohms: r2 }),
          part("r3", [up, r], { is: "resistor", ohms: r3 }),
          part("r4", [r, down], { is: "resistor", ohms: r4 }),
          part("r5", [l, r], { is: "resistor", ohms: r5 }),
        ],
        expect: [
          says("r5", "amperes", 0.5, (a - b) / r5, 0.001),
          says("r2", "voltage", 0.5, a, 0.001),
          says("r4", "voltage", 0.5, b, 0.001),
        ],
      };
    })(),
    (() => {
      const [volts, inner, ohms] = [9, 1, 5];
      const flow = volts / (inner + ohms);
      return {
        ...{ id: "inner_resistance", ...about },
        title: {
          en: "A battery with a resistance of its own",
          tr: "İç direnci olan pil",
        },
        formula: "I = V/(r + R), U = V − r·I",
        parts: [
          battery(volts, inner),
          part(
            "meter",
            [
              [left, top],
              [right, top],
            ],
            { is: "ammeter" },
          ),
          part(
            "load",
            [
              [right, top],
              [right, below],
            ],
            {
              ...{ is: "resistor", ohms },
            },
          ),
          wire("back", [
            [right, below],
            [left, below],
          ]),
          part(
            "volt",
            [
              [80, below],
              [80, 40],
            ],
            { is: "voltmeter" },
          ),
          wire("up", [
            [80, 40],
            [30, 40],
            [left, top],
          ]),
        ],
        expect: [
          says("meter", "amperes", 0.5, flow, 0.001),
          says("battery", "voltage", 0.5, volts - inner * flow, 0.001),
          says("volt", "voltage", 0.5, ohms * flow, 0.001),
        ],
      };
    })(),
    (() => {
      const [volts, ohms, farads] = [12, 10, 0.1];
      const at = (t: number) => volts * (1 - Math.exp(-t / (ohms * farads)));
      return {
        ...{ id: "charging", mechanism: "circuit", seconds: 3 },
        title: {
          en: "A capacitor is charged",
          tr: "Dirençten dolan kondansatör",
        },
        formula: "U = V·(1 − e^(−t/RC)), I = (V/R)·e^(−t/RC)",
        parts: [
          battery(volts),
          part(
            "resistor",
            [
              [left, top],
              [right, top],
            ],
            {
              ...{ is: "resistor", ohms },
            },
          ),
          part(
            "store",
            [
              [right, top],
              [right, below],
            ],
            {
              ...{ is: "capacitor", farads },
            },
          ),
          wire("back", [
            [right, below],
            [left, below],
          ]),
        ],
        expect: [
          says("store", "voltage", 0.5, at(0.5), 0.002),
          says("store", "voltage", 1, at(1), 0.002),
          says("resistor", "amperes", 2, (volts - at(2)) / ohms, 0.002),
          says("store", "voltage", 3, at(3), 0.002),
        ],
      };
    })(),
  ] as Experiment[];
})();

/** Coils: what flows in them grows slowly, and what goes by drives it. */
const COILS = (() => {
  const coil = (
    [x, y, width, height]: readonly number[],
    circuit: Record<string, unknown>,
  ) => ({
    ...thing("rectangle", "coil", [x, y, width, height], {}),
    customData: { circuit: { is: "coil", ...circuit } },
  });
  const round = [
    wire("back", [
      [right, below],
      [left, below],
    ]),
  ];
  const [volts, ohms, henries] = [10, 5, 2];
  const grown = (t: number) =>
    (volts / ohms) * (1 - Math.exp((-t * ohms) / henries));
  const rlc = { volts: 10, hertz: 1, ohms: 2, henries: 0.5, farads: 0.1 };
  const w = 2 * Math.PI * rlc.hertz;
  const aside = w * rlc.henries - 1 / (w * rlc.farads);
  const through = Math.hypot(rlc.ohms + 0.01, aside);
  const flowing = (t: number) =>
    (rlc.volts / through) *
    Math.cos(w * t - Math.atan2(aside, rlc.ohms + 0.01));
  // a small magnet goes by at 1 m/s, along the axis of a coil that is open
  const [turns, long, radius] = [1000, 1, 0.4];
  const [moment, half] = [5000, (0.4 / 2) * (5 / 6)];
  const share = (x: number) => x / Math.hypot(x, radius);
  const by = (x: number) => share(long / 2 - x) - share(-long / 2 - x);
  const driven = (t: number) =>
    ((turns * 4e-7 * Math.PI * (moment / (2 * half))) / (2 * long)) *
    (by(t - 2 + half) - by(t - 2 - half));
  return [
    {
      ...{ id: "coil_grows", mechanism: "induction", seconds: 2 },
      title: {
        en: "What flows in a coil grows slowly",
        tr: "Bobinde yavaş büyüyen akım",
      },
      formula: "I = (V/R)·(1 − e^(−R·t/L))",
      parts: [
        battery(volts),
        wire("top", [
          [left, top],
          [right, top],
        ]),
        coil([right - 30, top, 60, below - top], { ohms, henries }),
        ...round,
      ],
      expect: [
        says("battery", "amperes", 0.4, grown(0.4), 0.005),
        says("battery", "amperes", 1, grown(1), 0.005),
        says("battery", "amperes", 2, grown(2), 0.005),
      ],
    },
    {
      ...{ id: "alternating", mechanism: "induction", seconds: 7 },
      title: {
        en: "Alternating current through all three",
        tr: "Direnç, bobin ve kondansatörde alternatif akım",
      },
      formula: "Î = V̂/√(R² + (ωL − 1/ωC)²), tan φ = (ωL − 1/ωC)/R",
      parts: [
        {
          ...battery(volts),
          customData: {
            circuit: { is: "battery", volts: rlc.volts, hertz: rlc.hertz },
          },
        },
        part(
          "resistor",
          [
            [left, top],
            [200, top],
          ],
          { is: "resistor", ohms: rlc.ohms },
        ),
        part(
          "store",
          [
            [200, top],
            [right, top],
          ],
          { is: "capacitor", farads: rlc.farads },
        ),
        coil([right - 30, top, 60, below - top], {
          ...{ ohms: 0.01, henries: rlc.henries },
        }),
        ...round,
      ],
      expect: [6, 6.25, 6.6].map((t) =>
        says("battery", "amperes", t, flowing(step(t)), 0.01, 0.03),
      ),
    },
    {
      ...{ id: "magnet_goes_by", mechanism: "induction", seconds: 3 },
      title: {
        en: "A magnet flies through a coil",
        tr: "Bobinin içinden geçen mıknatıs",
      },
      formula: "U = N·dΦ/dt, Φ = μ₀·p/2·(1 − x/√(x² + r²))",
      parts: [
        coil([-50, -40, 100, 80], { turns }),
        thing("rectangle", "magnet", [-220, -5, 40, 10], {
          ...{ gravity: 0, mass: 1, speedX: 1, magnet: moment },
        }),
      ],
      expect: [1, 1.5, 2.5].map((t) =>
        says("coil", "voltage", t, driven(step(t)), 0.01),
      ),
    },
  ] as Experiment[];
})();

/** a charge of 0.1 C/kg, in a zone that is wide enough */
const FIELDS = (() => {
  const [magnetic, w] = [20, 2];
  const zone = (rules: Record<string, unknown>) =>
    block("zone", [0, 0], { behaves: "field", ...rules });
  const wide = (rules: Record<string, unknown>) => ({
    ...zone(rules),
    ...{ x: -5000, y: -5000, width: 10_000, height: 10_000 },
  });
  const grain = { gravity: 0, mass: 0.01, charge: 1000 };
  const near = COULOMB * 5;
  return [
    {
      ...{ id: "circle_in_field", mechanism: "field" },
      title: {
        en: "A charge goes round in a magnetic field",
        tr: "Manyetik alanda çember çizen yük",
      },
      formula: "r = m·v/(q·B), ω = q·B/m",
      parts: [
        wide({ magnetic }),
        ball("grain", [0, 0], { ...grain, speedX: 1 }),
      ],
      seconds: 3,
      expect: [
        says("grain", "x", Math.PI / 4, 50, 0.005),
        says("grain", "y", Math.PI / 4, 50, 0.005),
        says("grain", "y", Math.PI / 2, 100, 0.005),
        says("grain", "speed", 3, 1, 1e-6),
      ],
    },
    {
      ...{ id: "crossed_fields", mechanism: "field" },
      title: {
        en: "From rest in crossed fields",
        tr: "Dik elektrik ve manyetik alanda durgun yük",
      },
      formula: "x = (E/B)·(t − sin(ωt)/ω), y = (E/(B·ω))·(1 − cos(ωt))",
      parts: [wide({ magnetic, electricY: 20 }), ball("grain", [0, 0], grain)],
      seconds: 3,
      expect: [
        says("grain", "x", 1.5, 100 * (1.5 - Math.sin(1.5 * w) / w), 0.01),
        says("grain", "y", 1.5, (-100 / w) * (1 - Math.cos(1.5 * w)), 0.01),
        says("grain", "x", 3, 100 * (3 - Math.sin(3 * w) / w), 0.01),
      ],
    },
    {
      ...{ id: "deflected", mechanism: "field" },
      title: {
        en: "Bent between two plates",
        tr: "Levhalar arasında sapan yük",
      },
      formula: "x = v·t, y = q·E·t²/(2·m)",
      parts: [
        wide({ electricY: 10 }),
        ball("grain", [0, 0], { ...grain, speedX: 2 }),
      ],
      seconds: 1,
      expect: [
        says("grain", "x", 1, 200, 0.005),
        says("grain", "vy", 1, 1, 0.001),
        says("grain", "y", 1, -50, 0.01),
      ],
    },
    {
      ...{ id: "field_of_dipole", mechanism: "field" },
      title: {
        en: "Field and potential of two charges",
        tr: "İki yükün alanı ve potansiyeli",
      },
      formula: "E = Σ k·q/r², V = Σ k·q/r",
      parts: [
        ball("plus", [-100, 0], { ...STAYS, charge: 5 }),
        ball("minus", [100, 0], { ...STAYS, charge: -5 }),
        ball("middle", [0, 0], { gravity: 0 }, 5),
        ball("beside", [50, 0], { gravity: 0 }, 5),
      ],
      seconds: 0.1,
      expect: [
        says("middle", "fieldNow", 0, 2 * near, 1e-6),
        says("middle", "voltNow", 0, 0, 1e-6),
        says("beside", "fieldNow", 0, near * (1 / 1.5 ** 2 + 4), 1e-6),
        says("beside", "voltNow", 0, near * (1 / 1.5 - 2), 1e-6),
      ],
    },
  ] as Experiment[];
})();

/** Small and far apart, magnets are what the formulas say of dipoles. */
const MAGNETS = (() => {
  const bar = (id: string, [x, y]: XY, rules: Record<string, unknown>) =>
    thing("rectangle", id, [x - 10, y - 5, 20, 10], rules);
  const still = { gravity: 0, mass: 1000 };
  const [moment, far] = [100_000, 4];
  const [one, other] = [5000, 3000];
  const needle = { magnet: 2, tesla: 0.01, mass: 0.1, turned: 4 };
  const inertia = (needle.mass * (0.8 ** 2 + 0.4 ** 2)) / 12;
  const w = Math.sqrt((needle.magnet * needle.tesla) / inertia);
  const angle = (t: number) => -needle.turned * (1 - Math.cos(w * t));
  return [
    {
      ...{ id: "two_magnets", mechanism: "magnets" },
      title: { en: "Two small magnets in a row", tr: "Art arda iki mıknatıs" },
      formula: "F = 3·μ₀·m₁·m₂/(2π·r⁴), B = μ₀·m/(2π·r³)",
      parts: [
        bar("left", [0, 0], { ...STAYS, magnet: moment }),
        bar("right", [100 * far, 0], { ...still, magnet: moment }),
      ],
      seconds: 0.1,
      expect: [
        says("right", "pullForce", 0, (6e-7 * moment ** 2) / far ** 4, 0.01),
        says("right", "magnetNow", 0, (2e-4 * moment) / far ** 3, 0.01),
      ],
    },
    {
      ...{ id: "two_wires", mechanism: "magnets" },
      title: {
        en: "Two wires pull each other",
        tr: "Birbirini çeken iki tel",
      },
      formula: "F = μ₀·I₁·I₂·L/(2π·r), B = μ₀·I/(2π·r)",
      parts: [
        ball("stays", [0, 0], { ...STAYS, current: one, depth: 1 }, 5),
        ball(
          "goes",
          [100, 0],
          { gravity: 0, mass: 3, current: other, depth: 1 },
          5,
        ),
      ],
      seconds: 0.2,
      expect: [
        says("goes", "pullForce", 0, 2e-7 * one * other, 1e-6),
        says("goes", "magnetNow", 0, 2e-4 * one, 1e-6),
        // it hardly gets nearer: 2 cm at 1 m/s²
        says("goes", "x", 0.2, 98, 0, 0.05),
      ],
    },
    {
      ...{ id: "compass_swings", mechanism: "magnets" },
      title: { en: "A needle swings", tr: "Salınan pusula iğnesi" },
      formula: "T = 2π·√(I/(m·B))",
      parts: [
        {
          ...block("zone", [0, 0], {
            ...{ behaves: "field", magneticX: needle.tesla },
          }),
          ...{ x: -5000, y: -5000, width: 10_000, height: 10_000 },
        },
        block(
          "needle",
          [0, 0],
          { gravity: 0, mass: needle.mass, magnet: needle.magnet },
          rad(needle.turned),
        ),
      ],
      seconds: 4,
      expect: [1, 2, 4].map((t) =>
        says("needle", "angleNow", t, angle(step(t)), 0, 0.04),
      ),
    },
  ] as Experiment[];
})();

/** Many particles: what is exact about them, and what is so on average. */
const GASES = (() => {
  const airy = (
    id: string,
    [x, y, width, height]: readonly number[],
    gas: Record<string, unknown>,
  ): ExcalidrawElement => ({
    ...thing("rectangle", id, [x, y, width, height], {}),
    customData: { gas },
  });
  const [count, temperature] = [300, 300];
  // 60 nm by 40 nm by 10 nm
  const volume = 60 * 40 * 10 * 1e-27;
  const ideal = (count * 1.380649e-23 * temperature) / volume / 1000;
  return [
    {
      ...{ id: "ideal_gas", mechanism: "gas" },
      title: { en: "Pressure of a thin gas", tr: "Seyrek gazın basıncı" },
      formula: "P = N·k·T/V, E = N·k·T",
      parts: [
        airy("box", [0, 0, 600, 400], { is: "box" }),
        airy("gas", [10, 10, 580, 380], {
          ...{ is: "gas", count, temperature, radius: 1 },
        }),
      ],
      seconds: 4,
      expect: [
        // over a second only so many hit the sides: it is never quite still
        says("box", "pressure", 2, ideal, 0.15),
        says("box", "pressure", 4, ideal, 0.15),
        says("box", "warmth", 4, temperature, 1e-6),
        says("box", "idealPressure", 4, ideal, 1e-6),
      ],
    },
    {
      ...{ id: "chambers_shut", mechanism: "gas" },
      title: {
        en: "Two chambers, a channel open at one end",
        tr: "İki hazne, tek ucu açık kanal",
      },
      formula: "x(O₂) = 1, N = N₀",
      parts: [
        airy("first", [0, 0, 200, 200], {
          ...{ is: "chamber", mass: 2, count: 100, radius: 3 },
        }),
        ...[-14, 14].map((y) =>
          line(`side${y}`, [
            [200, 100 + y],
            [280, 100 + y],
          ]),
        ),
        {
          ...line("second", [
            [280, 86],
            [280, 0],
            [480, 0],
            [480, 200],
            [280, 200],
            [280, 114],
          ]),
          customData: {
            gas: { is: "chamber", mass: 32, count: 100, radius: 3 },
          },
        },
      ],
      seconds: 6,
      expect: [
        says("first", "moleFraction", 6, 100, 1e-6),
        says("first", "inside", 6, 100, 1e-6),
        says("second", "moleFraction", 6, 100, 1e-6),
      ],
    },
    {
      ...{ id: "gases_mix", mechanism: "gas" },
      title: { en: "Two gases mix", tr: "İki gaz karışır" },
      formula: "T = (N₁·T₁ + N₂·T₂)/(N₁ + N₂)",
      parts: [
        airy("box", [0, 0, 400, 300], { is: "box" }),
        airy("hot", [0, 0, 200, 300], {
          ...{ is: "gas", count: 150, temperature: 600 },
        }),
        airy("cold", [200, 0, 200, 300], {
          ...{ is: "gas", count: 100, temperature: 100, mass: 4 },
        }),
      ],
      seconds: 6,
      expect: [
        says("box", "warmth", 0, 400, 1e-6),
        says("box", "warmth", 6, 400, 1e-6),
        says("hot", "warmth", 6, 400, 0.25),
        says("cold", "warmth", 6, 400, 0.25),
      ],
    },
  ] as Experiment[];
})();

/** Heat: what a heater gives, and what goes from warm to cold. */
const WARM = (() => {
  const hot = (
    id: string,
    [x, y, width, height]: readonly number[],
    heat: Record<string, unknown>,
  ): ExcalidrawElement => ({
    ...thing("rectangle", id, [x, y, width, height], {}),
    customData: { heat },
  });
  // 10 g of ice at −20 °C, 1000 W
  const [grams, watts] = [0.01, 1000];
  const [ice, melt, water, boil] = [2100 * 20, 334000, 418600, 2256000].map(
    (joules) => (joules * grams) / watts,
  );
  // 1.2 m along which they touch, 100 W/K for each
  const [copper, bath] = [0.5 * 385, 0.3 * 4186];
  const even = (copper * 200 + bath * 20) / (copper + bath);
  const fades = 120 * (1 / copper + 1 / bath);
  const apart = (t: number) => Math.exp(-fades * t);
  // 0.5 kg of iron that gives 50 W/K to the air at 20 °C
  const cools = (t: number) => 20 + 80 * Math.exp((-50 * t) / (0.5 * 449));
  return [
    {
      ...{ id: "ice_to_steam", mechanism: "phase_change" },
      title: { en: "From ice to steam", tr: "Buzdan buhara" },
      formula: "Q = m·c·ΔT, Q = m·L",
      parts: [
        hot("water", [0, 0, 200, 150], {
          ...{ is: "body", weight: grams, warmth: 253.15 },
        }),
        hot("heater", [0, 152, 200, 30], { is: "heater", watts }),
        hot("gauge", [90, 0, 10, 100], { is: "thermometer" }),
      ],
      seconds: 15,
      expect: [
        says("water", "celsius", 0.25, -20 + (20 * 0.25) / ice, 0.002, 0.05),
        says("water", "molten", 2, (100 * (2 - ice)) / melt, 0.002),
        says("gauge", "celsius", 2, 0, 0, 1e-6),
        says("water", "celsius", 6, (100 * (6 - ice - melt)) / water, 0.002),
        says(
          ...(["water", "steam", 15] as const),
          (100 * (15 - ice - melt - water)) / boil,
          0.002,
        ),
        says("gauge", "celsius", 15, 100, 1e-6),
      ],
    },
    {
      ...{ id: "steam_leaves", mechanism: "phase_change" },
      title: {
        en: "100 g of boiling water at 1000 W",
        tr: "1000 W'ta kaynayan 100 g su",
      },
      formula: "m = P·t/L",
      parts: [
        hot("water", [0, 0, 200, 150], {
          ...{ is: "body", weight: 0.1, warmth: 373.15, steams: 1 },
        }),
        hot("heater", [0, 152, 200, 30], { is: "heater", watts: 1000 }),
      ],
      seconds: 22.6,
      expect: [
        says("water", "gaveOff", 22.6, (22.6 * 1e6) / 2_256_000, 0.001),
        says("water", "remains", 22.6, 100 - (22.6 * 1e6) / 2_256_000, 0.001),
        says("water", "celsius", 22.6, 100, 0, 1e-6),
      ],
    },
    {
      ...{ id: "steam_condenses", mechanism: "phase_change" },
      title: { en: "Steam on cold copper", tr: "Soğuk bakırda yoğuşan buhar" },
      formula: "m·L = M·c·ΔT",
      parts: [
        hot("cold", [0, -80, 200, 30], {
          ...{ is: "body", substance: "copper", weight: 2, warmth: 293.15 },
        }),
        hot("water", [0, 0, 200, 150], {
          ...{ is: "body", weight: 0.1, warmth: 373.15, steams: 1 },
        }),
        hot("heater", [0, 152, 200, 30], { is: "heater", watts: 1000 }),
      ],
      seconds: 40,
      expect: [
        // all of it at first, then none as it is as warm as the steam
        says("cold", "condensed", 20, (20 * 1e6) / 2_256_000, 0.002),
        says("cold", "celsius", 20, 20 + 20_000 / (2 * 385), 0.002),
      ],
    },
    {
      ...{ id: "metal_in_water", mechanism: "phase_change" },
      title: { en: "Hot metal in water", tr: "Suda soğuyan metal" },
      formula: "T = (m₁c₁T₁ + m₂c₂T₂)/(m₁c₁ + m₂c₂)",
      parts: [
        hot("water", [0, 0, 380, 220], {
          ...{ is: "body", weight: 0.3, warmth: 293.15 },
        }),
        hot("copper", [130, 110, 120, 90], {
          ...{ is: "body", substance: "copper", weight: 0.5, warmth: 473.15 },
        }),
      ],
      seconds: 15,
      expect: [
        ...[1, 3].map((t) =>
          says(
            ...(["copper", "celsius", t] as const),
            even + (200 - even) * apart(t),
            0.003,
          ),
        ),
        says("water", "celsius", 1, even + (20 - even) * apart(1), 0.003),
        says("copper", "celsius", 15, even, 0.002),
        says("water", "celsius", 15, even, 0.002),
      ],
    },
    {
      ...{ id: "cools_in_air", mechanism: "phase_change" },
      title: { en: "Iron cools in the air", tr: "Havada soğuyan demir" },
      formula: "T = Tₐ + ΔT·e^(−k·t/(m·c))",
      parts: [
        hot("iron", [0, 0, 100, 100], {
          ...{ is: "body", substance: "iron", weight: 0.5 },
          ...{ warmth: 373.15, loses: 50 },
        }),
      ],
      seconds: 8,
      expect: [2, 8].map((t) => says("iron", "celsius", t, cools(t), 0.002)),
    },
    {
      ...{ id: "saturated_salt", mechanism: "solution" },
      title: { en: "Too much salt in water", tr: "Suda fazla tuz" },
      formula: "s(20 °C) = 35.89 g/100 g",
      parts: [
        {
          ...hot("water", [0, 0, 300, 200], {}),
          customData: { matter: { of: "water" }, physics: { mass: 0.2 } },
        },
        {
          ...hot("salt", [100, 50, 40, 20], {}),
          customData: {
            matter: { of: "salt", grain: 0.01 },
            physics: { mass: 0.1 },
          },
        },
      ],
      seconds: 40,
      expect: [
        says("salt", "solubility", 1, 35.89, 1e-6),
        says("salt", "concentration", 40, 35.89, 0.005),
        says("water", "sediment", 40, 0.1 - 0.2 * 0.3589, 0.01),
      ],
    },
    {
      ...{ id: "cold_by_dissolving", mechanism: "solution" },
      title: {
        en: "Saltpetre cools the water",
        tr: "Güherçile suyu soğutur",
      },
      formula: "ΔT = −m·ΔH/(m₁c₁ + m·c)",
      parts: [
        {
          ...hot("water", [0, 0, 300, 200], {}),
          customData: {
            matter: { of: "water" },
            heat: { is: "body", weight: 0.2, warmth: 293.15 },
          },
        },
        {
          ...hot("salt", [100, 50, 40, 20], {}),
          customData: {
            matter: { of: "saltpetre", grain: 0.01 },
            physics: { mass: 0.02 },
          },
        },
      ],
      seconds: 40,
      expect: [
        says("salt", "dissolved", 40, 0.02, 0.005),
        says(
          ...(["water", "celsius", 40] as const),
          20 - (0.02 * 345_000) / (0.2 * 4186 + 0.02 * 940),
          0.01,
        ),
      ],
    },
    ...(
      [
        ["twice_the_volume", 100, 100],
        ["three_times_less", 50, 100],
        ["no_volume", 0, 100],
      ] as const
    ).map(([id, volume, pressure]) => ({
      ...{ id, mechanism: "vessels" },
      title: {
        en: `A valve opens to ${volume} l more`,
        tr: `Vana ${volume} l'lik boş kaba açılır`,
      },
      formula: "p = p₁·V₁/(V₁ + V₂)",
      parts: [
        {
          ...thing("ellipse", "one", [0, 0, 100, 100], {}),
          customData: {
            matter: { of: "air" },
            vessel: { is: "vessel", volume: 100, pressure },
          },
        },
        {
          ...thing("ellipse", "two", [200, 0, 100, 100], {}),
          customData: { vessel: { is: "vessel", volume, pressure: 0 } },
        },
        {
          ...thing("line", "pipe", [100, 50, 100, 0], {}),
          points: [
            [0, 0],
            [100, 0],
          ],
          customData: { vessel: { is: "pipe", open: 1 } },
        } as unknown as ExcalidrawElement,
      ],
      seconds: 12,
      expect: [
        // the difference fades as e^(−t/τ), τ = 1 s
        ...(volume
          ? [
              says(
                ...(["one", "vesselPressure", 1] as const),
                (pressure * (100 + volume * Math.exp(-1))) / (100 + volume),
                0.01,
              ),
            ]
          : []),
        says(
          ...(["one", "vesselPressure", 12] as const),
          (pressure * 100) / (100 + volume),
          0.0001,
        ),
        says(
          ...(["one", "moles", 12] as const),
          (pressure * 100 * 100) / (100 + volume) / (8.314462618 * 293.15),
          0.0001,
        ),
      ],
    })),
    {
      ...{ id: "ball_of_matter", mechanism: "material" },
      title: {
        en: "What a matter weighs in water",
        tr: "Maddenin sudaki ivmesi",
      },
      formula: "a = 0 where ρ = ρ(su)",
      parts: [
        {
          ...hot("water", [0, 0, 400, 400], {}),
          customData: { matter: { of: "water" } },
        },
        {
          ...hot("block", [180, 180, 40, 40], {}),
          customData: { matter: { name: "X", density: 1000 } },
        },
      ],
      seconds: 2,
      expect: [says("block", "awayY", 2, 0, 0, 0.01)],
    },
  ] as Experiment[];
})();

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
    const loose = { mass: 1, bounce: 1, friction: 0, gravity: 0 };
    return {
      id: "row_of_balls",
      mechanism: "collision",
      title: { en: "A ball hits a row of three", tr: "Üç bitişik topa vuruş" },
      formula: "the last goes with v, all others stay",
      parts: [
        ball("hits", [0, 0], { ...loose, speedX: 2 }),
        ball("first", [100, 0], loose),
        ball("second", [140, 0], loose),
        ball("last", [180, 0], loose),
      ],
      seconds: 2,
      expect: [
        says("hits", "vx", 2, 0, 0, 0.02),
        says("first", "vx", 2, 0, 0, 0.02),
        says("second", "vx", 2, 0, 0, 0.02),
        says("last", "vx", 2, 2, 0.01),
      ],
    };
  })(),
  {
    id: "bounces_on",
    mechanism: "collision",
    title: { en: "Bounces without loss", tr: "Kayıpsız sekme" },
    formula: "E = m·g·h after every bounce",
    parts: [
      line(
        "floor",
        [
          [-400, 0],
          [400, 0],
        ],
        { ...STAYS, bounce: 1 },
      ),
      ball("ball", [0, -120], { bounce: 1, mass: 1 }),
    ],
    seconds: 20,
    expect: [
      says("ball", "energy", 10, 1.2 * G, 0.01),
      says("ball", "energy", 20, 1.2 * G, 0.01),
    ],
  },
  (() => {
    const smooth = { friction: 0, staticFriction: 0 };
    // the middle of the ball goes round at 1.8 m, from 60° aside
    const [far, high] = [1.8 * Math.sin(rad(60)), 1.8 * Math.cos(rad(60))];
    // how much longer than 2π·√(R/g) it takes, by the mean of Gauss
    let [a, b] = [1, Math.cos(rad(30))];
    for (let i = 0; i < 6; i++) {
      [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
    }
    const period = (2 * Math.PI * Math.sqrt(1.8 / G)) / a;
    return {
      id: "bowl",
      mechanism: "gravity",
      title: { en: "Slides in a round bowl", tr: "Yuvarlak kasede kayma" },
      formula: "v = √(2g·R·(1 − cos θ₀)), T = 2π·√(R/g)/agm(1, cos θ₀/2)",
      parts: [
        line("bowl", arc([0, 0], 200, 180, 360), { ...STAYS, ...smooth }),
        ball("ball", [-100 * far, 100 * high], { ...smooth, mass: 1 }),
      ],
      seconds: 6,
      expect: [
        says("ball", "speed", at(period / 4), Math.sqrt(2 * G * high), 0.01),
        says("ball", "awayX", at(period / 2), 2 * far, 0.01),
        says(
          "ball",
          "speed",
          at(period * 1.25),
          Math.sqrt(2 * G * high),
          0.015,
        ),
      ],
    };
  })(),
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
  (() => {
    const [m, k] = [1, 0.5];
    const last = Math.sqrt((m * G) / k);
    const speed = (t: number) => last * Math.tanh((G * t) / last);
    return {
      id: "drag_squared",
      mechanism: "drag",
      title: {
        en: "Falls through air to its last speed",
        tr: "Havada düşüş, limit hıza kadar",
      },
      formula: "v = v_t·tanh(g·t/v_t), v_t = √(m·g/k)",
      parts: [ball("ball", [0, 0], { mass: m, dragSquared: k })],
      seconds: 3,
      expect: [
        says("ball", "speed", 0.5, speed(0.5), 0.01),
        says("ball", "speed", 3, speed(3), 0.01),
      ],
    };
  })(),
  (() => {
    const [m, k, v] = [1, 0.1, 10];
    const slower = 1 + (k * v * 2) / m;
    return {
      id: "coasting",
      mechanism: "drag",
      title: {
        en: "Slowed by the air alone",
        tr: "Yalnızca havanın yavaşlattığı top",
      },
      formula: "v = v₀/(1 + k·v₀·t/m), x = (m/k)·ln(1 + k·v₀·t/m)",
      parts: [
        ball("ball", [0, 0], {
          mass: m,
          gravity: 0,
          speedX: v,
          dragSquared: k,
        }),
      ],
      seconds: 2,
      expect: [
        says("ball", "speed", 2, v / slower, 0.01),
        says("ball", "x", 2, 100 * (m / k) * Math.log(slower), 0.01),
      ],
    };
  })(),
  (() => {
    const [speedX, speedY, t] = [3, 2, 2.9];
    // back and forth on the way that the radius leaves
    const folded = (from: number, long: number, speed: number) => {
      const both = 2 * (long - 40);
      const way = (((from + 100 * speed * t - 20) % both) + both) % both;
      return 20 + Math.min(way, both - way);
    };
    return {
      id: "between_walls",
      mechanism: "walls",
      title: {
        en: "Back and forth between the edges",
        tr: "Kenarlar arasında gidip gelen top",
      },
      formula: "x = r + |((x₀ − r + v·t) mod 2L) − 2L·[> L]|, L = w − 2r",
      parts: [
        ball("ball", [200, 150], {
          ...{ mass: 1, gravity: 0, bounce: 1, friction: 0 },
          ...{ speedX, speedY },
        }),
      ],
      walls: [0, 0, 400, 300] as const,
      seconds: t,
      expect: [
        says("ball", "x", t, folded(200, 400, speedX), 0.02),
        // its speed is told upwards, its place downwards
        says("ball", "y", t, folded(150, 300, -speedY), 0.02),
        says("ball", "speed", t, Math.hypot(speedX, speedY), 0.01),
      ],
    };
  })(),
  {
    id: "orbit",
    mechanism: "attraction",
    title: {
      en: "Planets around a sun, on a circle and an ellipse",
      tr: "Güneşin çevresinde çember ve elips yörünge",
    },
    formula: "v² = μ·(2/r − 1/a), T = 2π·√(a³/μ)",
    parts: [
      ball("sun", [0, 0], { ...STAYS, pulls: 8 }, 30),
      // round: v = √(8/2) = 2
      ball(
        "round",
        [200, 0],
        { gravity: 0, speedY: 2, mass: 1, collides: false },
        10,
      ),
      // from 4 m, half as fast as round there: a = r/(2 − v²r/μ) = 16/7
      ball(
        "long",
        [-400, 0],
        { gravity: 0, speedY: -Math.SQRT1_2, mass: 1, collides: false },
        10,
      ),
    ],
    seconds: 8.4,
    expect: [
      says("round", "x", 1.5, 200 * Math.cos(1.5), 0, 0.5),
      says("round", "x", Math.PI, -200, 0.005),
      says("round", "speed", 2 * Math.PI, 2, 0.005),
      // nearest after half of its time, at 2a − 4 m, as Kepler says
      says(
        "long",
        "x",
        Math.PI * Math.sqrt((16 / 7) ** 3 / 8),
        (32 / 7 - 4) * 100,
        0.01,
      ),
      says("long", "energy", 8, 0.25 - 2, 0.005),
    ],
  },
  {
    id: "two_stars",
    mechanism: "attraction",
    title: { en: "Two stars around each other", tr: "İkiz yıldız" },
    formula: "T = 2π·√(d³/(μ₁ + μ₂))",
    parts: [
      // each 1 m from their middle
      ball("one", [-100, 0], { gravity: 0, pulls: 4, speedY: 1, mass: 2 }),
      ball("other", [100, 0], { gravity: 0, pulls: 4, speedY: -1, mass: 2 }),
    ],
    seconds: 6.3,
    expect: [
      says("one", "x", Math.PI, 100, 0.005),
      says("one", "x", 2 * Math.PI, -100, 0.005),
      says("other", "speed", 6, 1, 0.005),
    ],
  },
  {
    id: "coulomb",
    mechanism: "attraction",
    title: {
      en: "Two charges push each other away",
      tr: "İki yük birbirini iter",
    },
    formula: "F = k·q₁·q₂/r²; m·v² = k·q₁·q₂·(1/r₀ − 1/r)",
    parts: [
      ball("a", [0, 0], { gravity: 0, charge: 10, mass: 0.5 }),
      ball("b", [100, 0], { gravity: 0, charge: 10, mass: 0.5 }),
      ball("c", [0, 90_000], { gravity: 0, charge: 5, mass: 1 }),
      ball("d", [200, 90_000], { ...STAYS, charge: -8 }),
    ],
    seconds: 2,
    expect: [
      says("a", "pullForce", 0, 0.89875517923, 1e-6),
      says("c", "pullForce", 0, (0.0089875517923 * 40) / 4, 1e-6),
      // all of k·q²/r₀ = 0.8988 J at the start is still there
      says("a", "energy", 2, 0.89875517923 / 2, 0.005),
      says("b", "energy", 2, 0.89875517923 / 2, 0.005),
    ],
  },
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
    id: "carried",
    mechanism: "animation",
    title: {
      en: "Carried along a line, turned and let go",
      tr: "Çizgi boyunca taşınır, döner ve bırakılır",
    },
    formula: "x = L·t/T; smooth: s = 3u² − 2u³",
    parts: [
      line("way", [
        [0, 0],
        [300, 0],
        [300, 100],
      ]),
      animated(
        "ship",
        [0, 0],
        [{ at: 0, for: 4, along: "way", heads: true, ease: "linear" }],
      ),
      animated("load", [20, 0], [{ at: 1, for: 3, hold: "ship" }]),
      animated(
        "fades",
        [500, 0],
        [{ at: 1, for: 2, opacity: 0, by: [80, 0], turn: 60, scale: 3 }],
      ),
    ],
    seconds: 5,
    expect: [
      says("ship", "x", 2, 200, 0, 0.01),
      says("ship", "y", 4, 100, 0, 0.01),
      // it was 80 before the ship at 1 s, and is so after a quarter turn
      says("load", "x", 3, 220, 0, 0.01),
      says("load", "x", 5, 300, 0, 0.01),
      says("load", "y", 5, 20, 0, 0.01),
      // a quarter of the way: 3/16 − 2/64
      says("fades", "opacity", 1.5, 84.375, 0, 0.01),
      says("fades", "x", 1.5, 512.5, 0, 0.01),
      says("fades", "poseAngle", 2, 30, 0, 0.01),
      says("fades", "poseScale", 3, 3, 0, 0.01),
    ],
  },
  {
    id: "mirrors",
    mechanism: "optics",
    title: {
      en: "Between mirrors: at a right angle, and side by side",
      tr: "Aynalar arasında: dik açıda ve karşılıklı",
    },
    formula: "each turns a ray by 180° − 2·i; two at 90° turn it by 180°",
    parts: [
      ray("corner", [0, 0], -20),
      shone(
        line("a", [
          [300, -400],
          [300, 200],
        ]),
        { is: "mirror" },
      ),
      shone(
        line("b", [
          [-400, 200],
          [300, 200],
        ]),
        { is: "mirror", reflects: 0.9 },
      ),
      ray("channel", [0, 1000], 45, { intensity: 1 }),
      shone(
        line("top", [
          [-10, 900],
          [950, 900],
        ]),
        { is: "mirror", reflects: 0.9 },
      ),
      shone(
        line("bottom", [
          [-10, 1100],
          [950, 1100],
        ]),
        { is: "mirror", reflects: 0.9 },
      ),
      // it meets a mirror at 100, 300, 500, 700 and 900
      shone(
        line("end", [
          [1000, 800],
          [1000, 1200],
        ]),
        { is: "screen" },
      ),
    ],
    seconds: 0.1,
    expect: [
      says("corner", "turnedBy", 0, 180, 0, 1e-6),
      says("end", "received", 0, 0.9 ** 5, 0, 1e-6),
    ],
  },
  {
    id: "snell",
    mechanism: "optics",
    title: {
      en: "From air into glass, and out of it near the critical angle",
      tr: "Havadan cama, ve sınır açısının iki yanında camdan havaya",
    },
    formula: "n₁·sin α = n₂·sin β; sin α_c = 1/n",
    parts: [
      ray("enters", [0, -10_100], -40),
      shone(thing("rectangle", "deep", [-9000, -10_000, 18_000, 7000], {}), {
        is: "glass",
        index: 1.5,
      }),
      ray("kept", [0, 100], 47),
      ray("let", [0, 100], 50),
      shone(thing("rectangle", "glass", [-9000, 0, 18_000, 7000], {}), {
        ...{ is: "glass", index: 1.5 },
      }),
    ],
    seconds: 0.1,
    expect: [
      says(
        ...(["enters", "leavesAt", 0] as const),
        ...([deg(Math.asin(Math.sin(rad(50)) / 1.5)) - 90, 0, 1e-6] as const),
      ),
      // 43° is beyond asin(1/1.5) = 41.8°, 40° isn't
      says("kept", "leavesAt", 0, -47, 0, 1e-6),
      says(
        ...(["let", "leavesAt", 0] as const),
        ...([90 - deg(Math.asin(Math.sin(rad(40)) * 1.5)), 0, 1e-6] as const),
      ),
    ],
  },
  {
    id: "prism",
    mechanism: "optics",
    title: {
      en: "Red and blue light through a prism of 60°",
      tr: "60°'lik prizmada kırmızı ve mavi ışık",
    },
    formula: "δ = i − 60° + asin(n·sin(60° − asin(sin i/n))), n = a + b/λ²",
    parts: [
      ...(["red", "blue"] as const).map((id) =>
        // one behind the other: they don't disturb each other
        ray(id, [-200, -20], 25, {
          wavelength: id === "red" ? 656.3 : 486.1,
        }),
      ),
      shone(line("prism", PRISM), { is: "glass", index: 1.62, abbe: 36 }),
    ],
    seconds: 0.1,
    expect: (["red", "blue"] as const).map((id) => {
      const lines = 486.1 ** -2 - 656.3 ** -2;
      const b = 0.62 / 36 / lines;
      const n = 1.62 + b * ((id === "red" ? 656.3 : 486.1) ** -2 - 587.6 ** -2);
      const into = rad(30 + 25);
      const within = rad(60) - Math.asin(Math.sin(into) / n);
      return says(
        ...([id, "turnedBy", 0] as const),
        ...([
          deg(into) - 60 + deg(Math.asin(n * Math.sin(within))),
          0,
          1e-6,
        ] as const),
      );
    }),
  },
  {
    id: "thin_lens",
    mechanism: "optics",
    title: {
      en: "The image of a lens that moves",
      tr: "Hareket eden merceğin görüntüsü",
    },
    formula: "1/f = 1/a + 1/b, m = −b/a",
    parts: [
      ray("object", [0, -40], 0, { rays: 9, spread: 20 }),
      shone(
        line("lens", [
          [300, -200],
          [300, 200],
        ]),
        { is: "lens", focal: 100 },
        // from 300 to 50: past twice the focal length, and past the focus
        [{ at: 0, for: 5, by: [-250, 0], ease: "linear" }],
      ),
    ],
    seconds: 5,
    expect: [
      says("lens", "imageDistance", 0, 150, 0, 1e-6),
      says("lens", "imageDistance", 2, 200, 0, 1e-6),
      says("lens", "magnification", 2, -1, 0, 1e-6),
      says("lens", "imageDistance", 5, -100, 0, 1e-6),
      says("lens", "magnification", 5, 2, 0, 1e-6),
      says("lens", "imageBlur", 5, 0, 0, 1e-6),
    ],
  },
  ...(
    [
      ["outside_2f", 30, -0.5],
      ["at_2f", 20, -1],
      ["within_2f", 15, -2],
      ["within_f", 5, 2],
    ] as const
  ).map(
    ([id, away, times]): Experiment => ({
      id: `object_${id}`,
      mechanism: "optics",
      title: {
        en: `An object ${away} cm from a lens of 10 cm`,
        tr: `Odağı 10 cm olan mercekten ${away} cm uzakta bir cisim`,
      },
      formula: "1/f = 1/a + 1/b, m = −b/a",
      parts: [
        shone(
          line("object", [
            [-away, 0],
            [-away, -2],
          ]),
          { is: "object" },
        ),
        shone(
          line("lens", [
            [0, -10],
            [0, 10],
          ]),
          { is: "lens", focal: 10 },
        ),
      ],
      seconds: 0.1,
      expect: [
        says("lens", "imageDistance", 0, 1 / (1 / 10 - 1 / away), 0, 1e-6),
        says("lens", "magnification", 0, times, 0, 1e-6),
      ],
    }),
  ),
  {
    id: "curved_mirror",
    mechanism: "optics",
    title: { en: "A mirror of 4 m radius", tr: "Yarıçapı 4 m olan ayna" },
    formula: "1/a + 1/b = 2/R near the axis",
    parts: [
      // 6 m before it: b = 3 m
      ray("object", [-200, 0], 0, { rays: 5, spread: 1 }),
      shone(line("mirror", arc([0, 0], 400, -30, 30)), { is: "mirror" }),
    ],
    seconds: 0.1,
    expect: [says("mirror", "imageDistance", 0, 300, 0.001)],
  },
  {
    id: "two_waves",
    mechanism: "wave",
    title: { en: "Two sources on water", tr: "Suda iki kaynak" },
    formula: "u = π·|H₀(k·r₁) + H₀(k·r₂)|, k = 2π·f/c",
    parts: [
      water(500, 400, 2),
      ...[150, 250].map((y, i) =>
        wet(ball(`from${i}`, [100, y], {}, 5), { is: "source", frequency: 4 }),
      ),
      ...TWO_WAVES.map((at, i) => gauge(`at${i}`, at)),
    ],
    seconds: 3,
    expect: [
      says("from0", "waterWavelength", 0, 50, 0, 1e-6),
      ...TWO_WAVES.map((at, i) =>
        says(
          ...([`at${i}`, "waveHeight", 3] as const),
          heightOf(
            [
              [100, 150],
              [100, 250],
            ],
            at,
            50,
          ),
          ...([0, 0.06] as const),
        ),
      ),
    ],
  },
  {
    id: "standing_wave",
    mechanism: "wave",
    title: { en: "A wave thrown back by a wall", tr: "Duvardan dönen dalga" },
    formula: "|u| = 2·|cos(k·d)|: 2 at the wall, 0 a quarter wave before it",
    parts: [
      water(500, 120, 2),
      wet(
        line("from", [
          [200, -100],
          [200, 220],
        ]),
        { is: "source", frequency: 2 },
      ),
      ...[0, 120].map((y) =>
        bar(`side${y}`, [
          [-100, y],
          [600, y],
        ]),
      ),
      bar("wall", [
        [400, -10],
        [400, 130],
      ]),
      gauge("crest", [350, 60]),
      gauge("still", [375, 60]),
    ],
    seconds: 6,
    expect: [
      says("crest", "waveHeight", 6, 2, 0.05),
      says("still", "waveHeight", 6, 0, 0, 0.1),
    ],
  },
  ...STRINGS,
  ...CIRCUITS,
  ...FIELDS,
  ...MAGNETS,
  ...COILS,
  ...GASES,
  ...WARM,
  {
    id: "shallow_water",
    mechanism: "wave",
    title: { en: "A wave comes to shallow water", tr: "Sığ suya geçen dalga" },
    formula: "|u₂| = 2·c₂/(c₁ + c₂)",
    parts: [
      water(500, 120, 2),
      wet(thing("rectangle", "shallow", [250, -20, 400, 160], {}), {
        ...{ is: "medium", speed: 1 },
      }),
      wet(
        line("from", [
          [100, -100],
          [100, 220],
        ]),
        { is: "source", frequency: 2 },
      ),
      ...[0, 120].map((y) =>
        bar(`side${y}`, [
          [-100, y],
          [600, y],
        ]),
      ),
      gauge("there", [400, 60]),
    ],
    seconds: 7,
    expect: [says("there", "waveHeight", 7, 2 / 3, 0, 0.05)],
  },
  behindSlits(
    "two_slits",
    { en: "One wave through two slits", tr: "Çift yarıkta girişim" },
    [
      [185, 215],
      [285, 315],
    ],
    [250, 335, 410],
  ),
  behindSlits(
    "one_slit",
    { en: "One wave through a wide slit", tr: "Tek yarıkta kırınım" },
    [[190, 310]],
    // the first dark place is where sin θ = λ/a
    [250, 330, 387],
  ),
  {
    id: "atwood",
    mechanism: "pulley",
    title: { en: "3 kg and 2 kg over a wheel", tr: "Makarada 3 kg ve 2 kg" },
    formula: "a = g·(m₁ − m₂)/(m₁ + m₂), T = 2·m₁·m₂·g/(m₁ + m₂)",
    parts: [
      ball("wheel", [0, 0], {}, 60),
      block("heavy", [-60, 200], { mass: 3 }),
      block("light", [60, 300], { mass: 2 }),
      line("rope", [
        [-60, 180],
        [0, -60],
        [60, 280],
      ]),
    ],
    seconds: 1,
    expect: [
      says("light", "vy", 1, G / 5, 0.01),
      says("heavy", "awayY", 1, -G / 10, 0.01),
      says("rope", "tension", 1, (2 * 6 * G) / 5, 0.01),
    ],
  },
  (() => {
    const a = ((1 - 0.2 * 2) * G) / 3;
    const both = { friction: 0.2, staticFriction: 0.2 };
    return {
      id: "table_and_pulley",
      mechanism: "pulley",
      title: {
        en: "1 kg pulls 2 kg over a table, μ = 0.2",
        tr: "1 kg, masadaki 2 kg'ı çeker, μ = 0,2",
      },
      formula: "a = g·(m₂ − μ·m₁)/(m₁ + m₂)",
      parts: [
        line(
          "table",
          [
            [-500, 0],
            [-30, 0],
          ],
          { ...STAYS, ...both },
        ),
        ball("wheel", [0, 0], {}, 20),
        block("slides", [-250, -20], { ...both, mass: 2 }),
        block("falls", [20, 120], { mass: 1 }),
        line("rope", [
          [-210, -20],
          [0, -20],
          [20, 0],
          [20, 100],
        ]),
      ],
      seconds: 1,
      expect: [
        says("slides", "vx", 1, a, 0.01),
        says("falls", "awayY", 1, -a / 2, 0.01),
        says("rope", "tension", 1, G - a, 0.01),
      ],
    };
  })(),
  {
    id: "hinge_friction",
    mechanism: "hinge",
    title: {
      en: "A wheel on a dry hinge comes to rest",
      tr: "Sürtünmeli menteşede duran çark",
    },
    formula: "I = m·r²/2, ω = ω₀ − M·t/I",
    parts: [
      ball("wheel", [0, 0], { mass: 2, spin: 10 }, 50),
      ball("pin", [0, 0], { behaves: "hinge", hingeFriction: 0.5 }, 6),
    ],
    seconds: 6,
    expect: [
      says("pin", "hingeSpeed", 2, 6, 0.01),
      says("wheel", "angleNow", 2, (16 * 180) / Math.PI, 0.01),
      says("wheel", "spinNow", 6, 0, 0.01),
    ],
  },
  {
    id: "hinge_damping",
    mechanism: "hinge",
    title: {
      en: "A wheel on a hinge in oil",
      tr: "Yağlı menteşede yavaşlayan çark",
    },
    formula: "I = m·r²/2, ω = ω₀·e^(−c·t/I)",
    parts: [
      ball("wheel", [0, 0], { mass: 2, spin: 10 }, 50),
      ball("pin", [0, 0], { behaves: "hinge", hingeDamping: 0.25 }, 6),
    ],
    seconds: 3,
    expect: [
      says("wheel", "spinNow", 1, 10 * Math.exp(-1), 0.002),
      says("wheel", "angleNow", 1, deg(10 * (1 - Math.exp(-1))), 0.002),
      says("pin", "hingeSpeed", 3, 10 * Math.exp(-3), 0.002),
    ],
  },
  (() => {
    // 0.8 × 0.4 m, held 0.3 m from its middle; it swings by 5°
    const inertia = (0.8 ** 2 + 0.4 ** 2) / 12 + 0.3 ** 2;
    const swing = periodOf(inertia / 0.3, rad(5));
    return {
      id: "hinge_swing",
      mechanism: "hinge",
      title: {
        en: "A board swings on a hinge at its end",
        tr: "Ucundan menteşeli tahta salınır",
      },
      formula: "T = 2π·√(I/(m·g·d)), I = m·(a² + b²)/12 + m·d²",
      parts: [
        block(
          "board",
          [30 * Math.cos(rad(85)), 30 * Math.sin(rad(85))],
          { mass: 3 },
          rad(85),
        ),
        ball("pin", [0, 0], { behaves: "hinge" }, 4),
      ],
      seconds: 2,
      expect: [
        says(
          "pin",
          "hingeAngle",
          swing / 4,
          5 - 5 * Math.cos((2 * Math.PI * step(swing / 4)) / swing),
          0.01,
        ),
        says("pin", "hingeAngle", swing / 2, 10, 0.01),
        says("pin", "hingeAngle", swing, 0, 0, 0.1),
      ],
    };
  })(),
  {
    id: "motor",
    mechanism: "motor",
    title: {
      en: "A motor brings a wheel to its speed",
      tr: "Motor bir çarkı hızına çıkarır",
    },
    formula: "ω = M·t/I, until ω is that of the motor",
    parts: [
      ball("wheel", [0, 0], { mass: 2 }, 50),
      ball(
        "pin",
        [0, 0],
        { behaves: "hinge", motorSpeed: 5, motorTorque: 0.25 },
        6,
      ),
    ],
    seconds: 7,
    expect: [
      says("wheel", "spinNow", 2, 2, 0.01),
      says("pin", "hingeTorque", 2, 0.25, 0.01),
      says("wheel", "spinNow", 7, 5, 0.01),
    ],
  },
  {
    id: "motor_holds",
    mechanism: "motor",
    title: {
      en: "A motor holds an arm where its torque is enough",
      tr: "Motorun torku kolu bu açıda tutar",
    },
    formula: "M = m·g·d·cos α",
    parts: [
      block("arm", [30, 0], { mass: 2 }),
      ball(
        "pin",
        [0, 0],
        { behaves: "hinge", motorSpeed: 0, motorTorque: 10 },
        4,
      ),
    ],
    seconds: 1,
    expect: [
      says("arm", "angleNow", 1, 0, 0, 0.1),
      says("pin", "hingeTorque", 1, -2 * G * 0.3, 0.01),
    ],
  },
  {
    id: "gears",
    mechanism: "gear",
    title: { en: "Gears of 20 and 40 teeth", tr: "20 ve 40 dişli çarklar" },
    formula: "α₁ = M/(I₁ + I₂·(z₁/z₂)²), ω₂ = −ω₁·z₁/z₂",
    parts: [
      ball("small", [0, 0], { mass: 1, teeth: 20, torque: 1 }, 20),
      ball("large", [60, 0], { mass: 4, teeth: 40 }, 40),
      ball("one", [0, 0], { behaves: "hinge" }, 4),
      ball("two", [60, 0], { behaves: "hinge" }, 4),
    ],
    seconds: 1,
    expect: [
      says("small", "spinNow", 1, 10, 0.01),
      says("large", "spinNow", 1, -5, 0.01),
    ],
  },
  {
    id: "floating",
    mechanism: "fluid",
    title: { en: "Wood of 600 kg/m³ on water", tr: "Suda 600 kg/m³ tahta" },
    formula: "under = ρ/ρ_fluid, F = m·g",
    parts: [
      fluid("water", [0, 400], { density: 1000 }),
      block("wood", [0, 0], { density: 600 }),
    ],
    seconds: 12,
    expect: [
      says("wood", "under", 12, 0.6, 0.01),
      // 0.24 m of 0.40 m are under: the middle is 0.04 m below the surface
      says("wood", "awayY", 12, -0.04, 0, 0.004),
      says("wood", "buoyancy", 12, 600 * 0.8 * 0.4 * 0.1 * G, 0.01),
    ],
  },
  {
    id: "floating_where_it_flows",
    mechanism: "flow",
    title: {
      en: "Wood of 600 kg/m³ on water that flows",
      tr: "Akan suda 600 kg/m³ tahta",
    },
    formula: "under = ρ/ρ_fluid, Δm = 0",
    parts: [
      line(
        "tub",
        [
          [-150, 0],
          [-150, 200],
          [150, 200],
          [150, 0],
        ],
        STAYS,
      ),
      thing("rectangle", "water", [-150, 80, 300, 120], {
        ...{ behaves: "fluid", flows: true, density: 1000 },
      }),
      thing("rectangle", "wood", [-30, 40, 60, 40], { density: 600 }),
    ],
    seconds: 8,
    // made of grains of 5 cm: no closer than half of one
    expect: [
      says("wood", "under", 8, 0.6, 0.07),
      says("water", "liquidMass", 8, 3 * 1.2 * 0.1 * 1000, 1e-6),
      says("water", "liquidLeft", 8, 0, 0),
    ],
  },
  {
    id: "warmed_where_it_flows",
    mechanism: "flow",
    title: {
      en: "Water runs to hot copper and cools it",
      tr: "Sıcak bakıra akan su onu soğutur",
    },
    formula: "T = (C₁·T₁ + C₂·T₂)/(C₁ + C₂)",
    parts: [
      line(
        "tub",
        [
          [-150, -100],
          [-150, 200],
          [150, 200],
          [150, -100],
        ],
        STAYS,
      ),
      {
        ...thing("rectangle", "water", [-150, 80, 120, 120], {}),
        customData: {
          physics: { behaves: "fluid", flows: true, density: 1000 },
          heat: { is: "body", substance: "water", weight: 0.4, warmth: 293.15 },
        },
      },
      {
        ...thing("rectangle", "copper", [90, 140, 60, 60], {}),
        customData: {
          physics: STAYS,
          heat: {
            is: "body",
            substance: "copper",
            weight: 0.2,
            warmth: 473.15,
          },
        },
      },
    ],
    seconds: 8,
    expect: [
      // as drawn they are 1.2 m apart
      says("copper", "celsius", 0.1, 200, 1e-6),
      says(
        "copper",
        "celsius",
        8,
        (0.2 * 385 * 200 + 0.4 * 4186 * 20) / (0.2 * 385 + 0.4 * 4186),
        0.01,
      ),
      says(
        "water",
        "celsius",
        8,
        (0.2 * 385 * 200 + 0.4 * 4186 * 20) / (0.2 * 385 + 0.4 * 4186),
        0.01,
      ),
    ],
  },
  {
    id: "two_liquids",
    mechanism: "fluid",
    title: {
      en: "900 kg/m³ between oil of 800 and water of 1000",
      tr: "800'lük yağ ile 1000'lik su arasında 900 kg/m³",
    },
    formula: "ρ·h = ρ₁·h₁ + ρ₂·h₂",
    parts: [
      fluid("oil", [0, 200], { density: 800 }),
      fluid("water", [200, 500], { density: 1000 }),
      block("block", [0, 150], { density: 900 }),
    ],
    seconds: 20,
    // half of it in each: its middle is where they meet
    expect: [
      says("block", "awayY", 20, -0.5, 0, 0.008),
      says("block", "under", 20, 1, 0.002),
    ],
  },
  {
    id: "sinking",
    mechanism: "fluid",
    title: {
      en: "2700 kg/m³ sinks, no drag",
      tr: "2700 kg/m³ batar, dirençsiz",
    },
    formula: "a = g·(1 − ρ_fluid/ρ)",
    parts: [
      fluid("water", [-100, 900], { density: 1000, ...STILL }),
      ball("ball", [0, 0], { density: 2700 }),
    ],
    seconds: 1,
    expect: [says("ball", "speed", 1, G * (1 - 1000 / 2700), 0.01)],
  },
  {
    id: "terminal",
    mechanism: "fluid",
    title: { en: "2000 kg/m³ at its last speed", tr: "2000 kg/m³ limit hızda" },
    formula: "½·ρ_fluid·C·2r·v² = (ρ − ρ_fluid)·π·r²·g",
    parts: [
      fluid("water", [-100, 1400], {
        density: 1000,
        resistance: 1,
        calming: 0,
      }),
      ball("ball", [0, 0], { density: 2000 }),
    ],
    seconds: 4,
    expect: [says("ball", "speed", 4, Math.sqrt(Math.PI * 0.2 * G), 0.01)],
  },
  (() => {
    const w = Math.sqrt((1000 * G) / (500 * 0.4));
    const away = (t: number) => -0.1 * (1 - Math.cos(w * t));
    const [first, later] = [at(Math.PI / 2 / w), at((9 * Math.PI) / 2 / w)];
    return {
      id: "bobbing",
      mechanism: "fluid",
      title: { en: "Bobs on water, no drag", tr: "Suda salınma, dirençsiz" },
      formula: "ω² = ρ_fluid·g/(ρ·h)",
      parts: [
        fluid("water", [0, 400], { density: 1000, ...STILL }),
        block("block", [0, -10], { density: 500 }),
      ],
      seconds: later,
      expect: [
        says("block", "awayY", first, away(first), 0.01),
        says("block", "awayY", later, away(later), 0.04),
      ],
    };
  })(),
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
  { id, mechanism, formula, parts, walls, seconds, expect }: Experiment,
  fine = 1,
): Validation => {
  const steps = Math.round(seconds / TICK);
  const { outcome, expected, cost } = measure(parts, {
    ...{ steps, every: steps, expect, fine },
    ...(walls && { frame: walls, walls: true }),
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
