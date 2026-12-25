/**
 * Scenes to begin with: drawings of the editor's own shapes with controls,
 * which can be changed like any other. Told as data, so that tests play the
 * very same ones that people get.
 */
import { GEARS } from "./sampleOfGears";
import { CIRCUIT } from "./sampleOfCircuit";
import { POURING } from "./sampleOfPouring";
import { STRING } from "./sampleOfString";
import { THROW } from "./sampleOfThrow";
import { SLITS } from "./sampleOfWaves";
import { CHAMBERS, DIFFUSION, PISTON } from "./samplesOfGas";
import { BOILING, MIXING, STEAM } from "./samplesOfHeat";
import { CHARGES, LORENTZ } from "./samplesOfFields";
import { CRADLE, DENSITY, TORQUE } from "./samplesOfForces";
import { FALLING, GENERATOR } from "./samplesOfCoils";
import { COMPASSES, WIRE } from "./samplesOfMagnets";
import { SATURATION } from "./sampleOfSolution";
import { VESSELS } from "./sampleOfVessels";
import { LENS, PRISM, REFRACTION } from "./samplesOfLight";
import { REPLICATION, TRANSCRIPTION, TRANSLATION } from "./samplesOfLife";

import type { Control } from "./controls";
import type { Definition } from "./model";

export type SampleThing = {
  id: string;
  type: "line" | "arrow" | "rectangle" | "ellipse" | "text";
  x: number;
  y: number;
  width?: number;
  height?: number;
  /** degrees */
  angle?: number;
  points?: readonly (readonly [number, number])[];
  text?: string;
  size?: number;
  stroke?: string;
  fill?: string;
  thick?: number;
  dashed?: boolean;
  /** things of one group move as one */
  group?: string;
  /** see behaviors/model.ts */
  behavior?: Record<string, unknown>;
  physics?: Record<string, unknown>;
  /** see optics/model.ts */
  optics?: Record<string, unknown>;
  /** see waves/model.ts */
  wave?: Record<string, unknown>;
  /** see circuits/model.ts */
  circuit?: Record<string, unknown>;
  /** see gas/model.ts */
  gas?: Record<string, unknown>;
  /** see vessels/model.ts */
  vessel?: Record<string, unknown>;
  /** see heat/model.ts */
  heat?: Record<string, unknown>;
  /** see matter/model.ts */
  matter?: Record<string, unknown>;
  /** see animation/model.ts */
  animation?: readonly Record<string, unknown>[];
  control?: Partial<Omit<Control, "bindings">> & {
    bindings?: readonly Record<string, unknown>[];
  };
};
export type Sample = {
  name: { en: string; tr: string };
  width: number;
  height: number;
  /** what is set of the scene, see model.ts */
  scene?: Partial<
    Pick<Definition, "trails" | "arrows" | "fieldLines" | "potentials">
  >;
  /** the parts of its animation */
  stages?: readonly { at: number; name: string }[];
  things: readonly SampleThing[];
  /** where its things are on a page that is less wide than it, by their ids */
  onPage?: Readonly<Record<string, Partial<SampleThing>>>;
};

const column =
  (x: number, top: number, width: number, height: number, gap: number) =>
  (
    id: string,
    row: number,
    control: NonNullable<SampleThing["control"]>,
  ): SampleThing => ({
    ...{ id, type: "rectangle", x, y: top + row * (height + gap) },
    ...{ width, height },
    control: { name: id, ...control },
  });
const to = (of: string, property: string, more = {}) => ({
  bindings: [{ id: "b1", to: [{ of, property }], ...more }],
});

// ---- a slope with all that can be asked of it ----

const RAMP = 420;
const UP = 300;
const FOOT = [90, 500] as const;
const [COS, SIN] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
const [BLOCK_W, BLOCK_H] = [70, 40];
const slider = column(620, 30, 270, 60, 6);
const toggle = column(910, 30, 260, 40, 6);
const button = column(910, 410, 260, 44, 6);
const shows = column(390, 540, 210, 32, 4);

export const INCLINE: Sample = {
  name: { en: "Inclined plane laboratory", tr: "Eğik düzlem laboratuvarı" },
  width: 1200,
  height: 780,
  things: [
    {
      ...{ id: "floor", type: "line", x: 40, y: FOOT[1] },
      points: [
        [0, 0],
        [540, 0],
      ],
      stroke: "#adb5bd",
      thick: 2,
      physics: { behaves: "stays", collides: false },
    },
    {
      ...{ id: "ramp", type: "line", x: FOOT[0], y: FOOT[1] },
      points: [
        [0, 0],
        [RAMP * COS, -RAMP * SIN],
      ],
      thick: 4,
      physics: { behaves: "stays" },
    },
    {
      ...{ id: "stop", type: "line", x: FOOT[0], y: FOOT[1] },
      points: [
        [0, 0],
        [0, -46],
      ],
      thick: 4,
      physics: { behaves: "stays", bounce: 0 },
    },
    // it turns with the ramp, so that nothing is pushed off its end
    {
      ...{ id: "top", type: "line" },
      ...{ x: FOOT[0] + RAMP * COS, y: FOOT[1] - RAMP * SIN },
      points: [
        [0, 0],
        [-46 * SIN, -46 * COS],
      ],
      thick: 4,
      physics: { behaves: "stays", bounce: 0 },
    },
    {
      ...{ id: "block", type: "rectangle" },
      x: FOOT[0] + UP * COS - (BLOCK_H / 2) * SIN - BLOCK_W / 2,
      y: FOOT[1] - UP * SIN - (BLOCK_H / 2) * COS - BLOCK_H / 2,
      ...{ width: BLOCK_W, height: BLOCK_H, angle: -30 },
      fill: "#a5d8ff",
      thick: 2,
      physics: { mass: 2, bounce: 0 },
    },
    slider("theta", 0, {
      ...{ kind: "slider", label: "Eğim açısı", unit: "°" },
      ...{ min: 0, max: 90, step: 1, value: 30 },
      ...to("ramp", "tilt", { with: ["block", "top"] }),
    }),
    slider("mu_s", 1, {
      ...{ kind: "slider", label: "Statik sürtünme", color: "#e8590c" },
      ...{ min: 0, max: 1, step: 0.01, value: 0.4 },
      ...to("block", "staticFriction"),
    }),
    slider("mu_k", 2, {
      ...{ kind: "slider", label: "Kinetik sürtünme", color: "#e8590c" },
      ...{ min: 0, max: 1, step: 0.01, value: 0.3 },
      ...to("block", "friction"),
    }),
    slider("m", 3, {
      ...{ kind: "slider", label: "Kütle", unit: "kg" },
      ...{ min: 0.1, max: 20, step: 0.1, value: 2 },
      ...to("block", "mass"),
    }),
    slider("g", 4, {
      ...{ kind: "slider", label: "Yer çekimi ivmesi", unit: "m/s²" },
      ...{ min: 0, max: 30, step: 0.01, value: 9.81, snaps: [1.62, 9.81] },
      ...to("scene", "gravity"),
    }),
    slider("v0", 5, {
      ...{ kind: "slider", label: "İlk hız", unit: "m/s" },
      ...{ min: 0, max: 8, step: 0.1, value: 0 },
      ...to("block", "startSpeed"),
    }),
    slider("speed", 6, {
      ...{ kind: "slider", label: "Simülasyon hızı", unit: "×" },
      ...{ min: 0.1, max: 2, step: 0.1, value: 1, color: "#495057" },
      ...to("scene", "simulationSpeed", { way: "both" }),
    }),
    toggle("rough", 0, {
      ...{ kind: "toggle", label: "Sürtünme", value: true, color: "#e8590c" },
      ...to("block", "hasFriction"),
    }),
    ...(
      [
        ["weight", "Ağırlık vektörü", "#495057", true],
        ["normal", "Normal kuvvet", "#2f9e44", true],
        ["friction", "Sürtünme kuvveti", "#e8590c", true],
        ["net", "Net kuvvet", "#9c36b5", false],
        ["velocity", "Hız vektörü", "#1971c2", false],
        ["acceleration", "İvme vektörü", "#e03131", false],
        ["components", "Kuvvet bileşenleri", "#868e96", false],
      ] as const
    ).map(([what, label, color, value], i) =>
      toggle(`show_${what}`, i + 1, {
        ...{ kind: "toggle", label, color, value },
        ...to("block", `show-${what}`),
      }),
    ),
    button("trail", 0, {
      ...{ kind: "toggle", label: "Yörünge izi", value: false },
      ...to("block", "trail"),
    }),
    ...(
      [
        ["v", "speed", "Hız", "m/s"],
        ["a", "acceleration", "İvme", "m/s²"],
        ["Ek", "kinetic", "Kinetik E.", "J"],
        ["Ep", "potential", "Potansiyel E.", "J"],
        ["Fs", "frictionForce", "Sürtünme", "N"],
        ["s", "distance", "Alınan yol", "m"],
      ] as const
    ).map(([id, property, label, unit], i) =>
      shows(id, i, {
        ...{ kind: "value", label, unit, digits: 2 },
        ...to("block", property, { way: "read" }),
      }),
    ),
    {
      ...{ id: "graph", type: "rectangle", x: 30, y: 540 },
      ...{ width: 345, height: 212 },
      control: {
        ...{ kind: "graph", name: "graph", label: "Hız (m/s) – zaman (s)" },
        span: 4,
        series: [
          { of: "block", property: "speed", label: "Hız", color: "#1971c2" },
        ],
      },
    },
  ],
  onPage: Object.fromEntries([
    ...["theta", "mu_s", "mu_k", "m", "g", "v0", "speed", "trail"]
      .concat(["show_velocity", "show_acceleration", "show_components"])
      .map((id) => [id, { width: 222 }]),
    // farther from its foot than the ramp is long, however steep that is
    ...["rough", "show_weight", "show_normal", "show_friction", "show_net"].map(
      (id, i) => [id, { x: 510, y: 16 + 52 * i, width: 222 }],
    ),
  ]),
};

// ---- planets into their orbits ----

const SUN = [250, 280] as const;
const PLANETS = [
  {
    id: "mercury",
    name: "Merkür",
    far: 75,
    at: -35,
    size: 26,
    fill: "#ced4da",
  },
  { id: "venus", name: "Venüs", far: 135, at: 20, size: 36, fill: "#ffd8a8" },
  { id: "earth", name: "Dünya", far: 195, at: -60, size: 38, fill: "#74c0fc" },
] as const;

export const ORBITS: Sample = {
  name: { en: "Planets into their orbits", tr: "Yörüngeye yerleştir" },
  width: 760,
  height: 540,
  things: [
    {
      ...{ id: "title", type: "text", x: 470, y: 40, size: 16 },
      text: "Gezegenleri Güneş'e yakın olandan\nbaşlayarak yörüngelerine sürükle.",
    },
    ...PLANETS.map(
      ({ id, far }): SampleThing => ({
        ...{ id: `${id}-orbit`, type: "ellipse" },
        ...{
          x: SUN[0] - far,
          y: SUN[1] - far,
          width: 2 * far,
          height: 2 * far,
        },
        ...{ stroke: "#adb5bd", thick: 1 },
      }),
    ),
    {
      ...{ id: "sun", type: "ellipse", x: SUN[0] - 28, y: SUN[1] - 28 },
      ...{ width: 56, height: 56, fill: "#ffd43b", stroke: "#f08c00" },
    },
    // a place comes when the one before it is taken
    ...PLANETS.map(({ id, far, at, size }, i): SampleThing => {
      const angle = (at * Math.PI) / 180;
      return {
        ...{ id: `${id}-place`, type: "ellipse" },
        x: SUN[0] + far * Math.cos(angle) - size / 2 - 4,
        y: SUN[1] + far * Math.sin(angle) - size / 2 - 4,
        ...{ width: size + 8, height: size + 8 },
        ...{ stroke: "#4263eb", dashed: true, fill: "#ffffff" },
        ...(i && { behavior: { after: i } }),
      };
    }),
    // not in the order they belong
    ...[PLANETS[2], PLANETS[0], PLANETS[1]].flatMap(
      ({ id, name, size, fill }, i): SampleThing[] => [
        {
          ...{ id, type: "ellipse", group: id },
          ...{ x: 560 - size / 2, y: 170 + i * 90 - size / 2 },
          ...{ width: size, height: size, fill },
          behavior: {
            ...{ drag: true, target: `${id}-place` },
            step: PLANETS.findIndex((planet) => planet.id === id) + 1,
          },
        },
        {
          ...{ id: `${id}-name`, type: "text", group: id, text: name },
          ...{ x: 588, y: 160 + i * 90, size: 16 },
        },
      ],
    ),
    {
      ...{ id: "right", type: "text", x: 480, y: 450, size: 20 },
      ...{ text: "Harika! Üçü de yörüngesinde.", stroke: "#2f9e44" },
      behavior: { after: 3 },
    },
  ],
};

// ---- around a circle, and what that is seen from the side ----

const drawnOnly = { physics: { behaves: "stays", collides: false } } as const;
const CENTER = [230, 250] as const;
const sideways = column(520, 24, 260, 60, 6);
const numbers = column(520, 224, 260, 32, 4);

export const CIRCLE: Sample = {
  name: { en: "Circular motion", tr: "Dairesel hareket" },
  width: 1160,
  height: 520,
  things: [
    ...(
      [
        ["axis-x", [CENTER[0] - 190, CENTER[1]], [380, 0]],
        ["axis-y", [CENTER[0], CENTER[1] + 190], [0, -380]],
      ] as const
    ).map(
      ([id, [x, y], end]): SampleThing => ({
        ...{ id, type: "arrow", x, y, points: [[0, 0], end] },
        ...{ stroke: "#868e96", thick: 1 },
        ...drawnOnly,
      }),
    ),
    {
      ...{ id: "circle", type: "ellipse" },
      ...{ x: CENTER[0] - 120, y: CENTER[1] - 120, width: 240, height: 240 },
      ...{ stroke: "#adb5bd", ...drawnOnly },
    },
    {
      ...{ id: "projection", type: "line", x: CENTER[0] + 120, y: CENTER[1] },
      points: [
        [0, 0],
        [0, -100],
      ],
      ...{ stroke: "#e8590c", dashed: true, ...drawnOnly },
    },
    {
      ...{ id: "radius", type: "line", x: CENTER[0], y: CENTER[1] },
      points: [
        [0, 0],
        [120, 0],
      ],
      ...drawnOnly,
    },
    {
      ...{ id: "velocity", type: "arrow" },
      ...{ x: CENTER[0] + 120, y: CENTER[1], stroke: "#1971c2" },
      points: [
        [0, 0],
        [0, -100],
      ],
      ...{ thick: 3, ...drawnOnly },
    },
    {
      ...{ id: "point", type: "ellipse" },
      ...{ x: CENTER[0] + 108, y: CENTER[1] - 12, width: 24, height: 24 },
      ...{ fill: "#ff8787", ...drawnOnly },
    },
    {
      ...{ id: "center", type: "ellipse" },
      ...{ x: CENTER[0] - 9, y: CENTER[1] - 9, width: 18, height: 18 },
      ...{ fill: "#1e1e1e", ...drawnOnly, behavior: { drag: true } },
    },
    sideways("r", 0, {
      ...{ kind: "slider", label: "Yarıçap r", unit: "m" },
      ...{ min: 0.4, max: 1.8, step: 0.05, value: 1.2 },
      bindings: [
        { id: "circle", to: [{ of: "circle", property: "radius" }] },
        { id: "line", to: [{ of: "radius", property: "length" }] },
      ],
    }),
    sideways("omega", 1, {
      ...{ kind: "slider", label: "Açısal hız ω", unit: "rad/s" },
      ...{ min: -6, max: 6, step: 0.1, value: 1.5, snaps: [0] },
      bindings: [
        {
          id: "arrow",
          to: [{ of: "velocity", property: "length" }],
          formula: "0.3 * r * abs(value)",
        },
      ],
    }),
    sideways("theta0", 2, {
      ...{ kind: "slider", label: "Başlangıç açısı θ₀", unit: "°" },
      ...{ min: 0, max: 360, step: 5, value: 30 },
    }),
    // θ = θ₀ + ωt, added up step by step: another ω goes on from where it is
    numbers("turned", 0, {
      ...{ kind: "value", label: "Açısal konum", unit: "rad", digits: 2 },
      rate: "omega",
    }),
    numbers("theta", 1, {
      ...{ kind: "value", label: "θ", unit: "rad", digits: 2 },
      formula: "theta0 * pi / 180 + turned",
      bindings: [
        {
          id: "line",
          to: [{ of: "radius", property: "direction" }],
          formula: "value * 180 / pi",
        },
        {
          id: "arrow",
          to: [{ of: "velocity", property: "direction" }],
          formula: "value * 180 / pi + if(omega < 0, -90, 90)",
        },
      ],
    }),
    numbers("px", 2, {
      ...{ kind: "value", label: "x = r cos θ", unit: "m", color: "#1971c2" },
      formula: "r * cos(theta)",
      bindings: [
        {
          id: "x",
          to: ["point", "projection", "velocity"].map((of) => ({
            ...{ of, property: "x" },
          })),
          formula: "(cx + value) * 100",
        },
      ],
    }),
    // up is less on a screen: turned round here, and nowhere else
    numbers("py", 3, {
      ...{ kind: "value", label: "y = r sin θ", unit: "m", color: "#e8590c" },
      formula: "r * sin(theta)",
      bindings: [
        {
          id: "y",
          to: ["point", "velocity"].map((of) => ({ of, property: "y" })),
          formula: "(cy - value) * 100",
        },
        { id: "side", to: [{ of: "projection", property: "length" }] },
      ],
    }),
    numbers("speed", 4, {
      ...{ kind: "value", label: "v = ω r", unit: "m/s" },
      formula: "abs(omega) * r",
    }),
    numbers("cx", 5, {
      ...{ kind: "value", label: "Merkez, yatay", unit: "m" },
      bindings: [
        {
          ...{ id: "read", way: "read", formula: "value / 100" },
          to: [{ of: "center", property: "x" }],
        },
        {
          id: "x",
          to: ["circle", "radius", "axis-y"].map((of) => ({
            ...{ of, property: "x" },
          })),
          formula: "value * 100",
        },
        {
          id: "axis",
          to: [{ of: "axis-x", property: "x" }],
          formula: "value * 100 - 190",
        },
      ],
    }),
    numbers("cy", 6, {
      ...{ kind: "value", label: "Merkez, düşey", unit: "m" },
      bindings: [
        {
          ...{ id: "read", way: "read", formula: "value / 100" },
          to: [{ of: "center", property: "y" }],
        },
        {
          id: "y",
          to: ["circle", "radius", "axis-x", "projection"].map((of) => ({
            ...{ of, property: "y" },
          })),
          formula: "value * 100",
        },
        {
          id: "axis",
          to: [{ of: "axis-y", property: "y" }],
          formula: "value * 100 + 190",
        },
      ],
    }),
    {
      ...{ id: "graph", type: "rectangle", x: 800, y: 24 },
      ...{ width: 340, height: 270 },
      control: {
        ...{ kind: "graph", name: "graph", label: "x ve y (m) – zaman (s)" },
        span: 8,
        series: [
          { of: "px", property: "value", label: "x", color: "#1971c2" },
          { of: "py", property: "value", label: "y", color: "#e8590c" },
        ],
      },
    },
    {
      ...{ id: "hint", type: "text", x: 800, y: 316, size: 16 },
      ...{ text: "Merkezdeki siyah noktayı sürükle.", stroke: "#868e96" },
      ...drawnOnly,
    },
  ],
};

// ---- waves of two sources ----

const waves = column(650, 24, 260, 60, 6);
const reads = column(930, 24, 250, 32, 4);
const from = (id: string, x: number, y: number, fill: string): SampleThing => ({
  ...{ id, type: "ellipse", x: x - 13, y: y - 13, width: 26, height: 26 },
  ...{ fill, ...drawnOnly, behavior: { drag: true } },
});
const where = (id: string, axis: "x" | "y") => ({
  bindings: [
    {
      ...{ id: "read", way: "read", formula: "value / 100" },
      to: [{ of: id, property: axis }],
    },
  ],
});
const WAVE =
  "A * (sin(2 * pi * hypot(X - x1, Y - y1) / lambda - phase) + sin(2 * pi * hypot(X - x2, Y - y2) / lambda - phase - shift * pi / 180))";
const AMPLITUDE =
  "2 * A * abs(cos(pi * (hypot(X - x1, Y - y1) - hypot(X - x2, Y - y2)) / lambda + shift * pi / 360))";
const inField = (formula: string) =>
  formula.replaceAll("X", "x / 100").replaceAll("Y", "y / 100");
const atProbe = (formula: string) =>
  formula.replaceAll("X", "xp").replaceAll("Y", "yp");

export const WAVES: Sample = {
  name: { en: "Interference of two sources", tr: "İki kaynaktan girişim" },
  width: 1200,
  height: 560,
  things: [
    {
      ...{ id: "field", type: "rectangle", x: 20, y: 24 },
      ...{ width: 610, height: 510 },
      control: {
        ...{ kind: "field", name: "field", label: "Dalga alanı" },
        ...{ min: -4, max: 4 },
        formula: `if(nodes, 2 * ${inField(AMPLITUDE)} - 2 * A, ${inField(
          WAVE,
        )})`,
      },
    },
    from("source-1", 225, 290, "#ffd43b"),
    from("source-2", 425, 290, "#ffd43b"),
    from("probe", 325, 150, "#69db7c"),
    waves("A", 0, {
      ...{ kind: "slider", label: "Genlik A", min: 0, max: 2, step: 0.1 },
      value: 1.5,
    }),
    waves("f", 1, {
      ...{ kind: "slider", label: "Frekans f", unit: "Hz" },
      ...{ min: 0.2, max: 4, step: 0.1, value: 1 },
    }),
    waves("v", 2, {
      ...{ kind: "slider", label: "Dalga hızı v", unit: "m/s" },
      ...{ min: 0.2, max: 3, step: 0.1, value: 0.6 },
    }),
    waves("shift", 3, {
      ...{ kind: "slider", label: "Faz farkı", unit: "°" },
      ...{ min: 0, max: 360, step: 5, value: 0, snaps: [0, 180, 360] },
    }),
    waves("nodes", 4, {
      ...{ kind: "toggle", label: "Düğüm ve karınları göster", value: false },
    }),
    ...(
      [
        ["lambda", "λ = v / f", "m", { formula: "v / f" }],
        ["phase", "Faz 2πft", "rad", { rate: "2 * pi * f" }],
        ["up", "Probdaki dalga", "", { formula: atProbe(WAVE) }],
        ["most", "Probdaki genlik", "", { formula: atProbe(AMPLITUDE) }],
        [
          "path",
          "Yol farkı / λ",
          "",
          {
            formula:
              "abs(hypot(xp - x1, yp - y1) - hypot(xp - x2, yp - y2)) / lambda",
          },
        ],
        ["x1", "1. kaynak, yatay", "m", where("source-1", "x")],
        ["y1", "1. kaynak, düşey", "m", where("source-1", "y")],
        ["x2", "2. kaynak, yatay", "m", where("source-2", "x")],
        ["y2", "2. kaynak, düşey", "m", where("source-2", "y")],
        ["xp", "Prob, yatay", "m", where("probe", "x")],
        ["yp", "Prob, düşey", "m", where("probe", "y")],
      ] as const
    ).map(([id, label, unit, more], i) =>
      reads(id, i, { kind: "value", digits: 2, label, unit, ...more }),
    ),
    {
      ...{ id: "hint", type: "text", x: 650, y: 380, size: 16 },
      text: "Sarı kaynakları ve yeşil probu sürükle.",
      ...{ stroke: "#868e96", ...drawnOnly },
    },
  ],
};

export const SCENE_SAMPLES: readonly Sample[] = [
  INCLINE,
  CRADLE,
  TORQUE,
  DENSITY,
  POURING,
  ORBITS,
  CIRCLE,
  GEARS,
  WAVES,
  SLITS,
  THROW,
  STRING,
  CIRCUIT,
  GENERATOR,
  FALLING,
  COMPASSES,
  WIRE,
  LORENTZ,
  CHARGES,
  PISTON,
  DIFFUSION,
  CHAMBERS,
  BOILING,
  STEAM,
  MIXING,
  SATURATION,
  VESSELS,
  LENS,
  REFRACTION,
  PRISM,
  REPLICATION,
  TRANSCRIPTION,
  TRANSLATION,
];
