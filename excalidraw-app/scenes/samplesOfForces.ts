/** Balls that hand a hit on, things that float or sink, and a beam in balance. */
import type { Sample, SampleThing } from "./samples";

const GREY = "#868e96";
const STAYS = { physics: { behaves: "stays" } };

const slider = (
  id: string,
  [x, y]: readonly [number, number],
  of: string,
  property: string,
  label: string,
  range: Record<string, unknown>,
): SampleThing => ({
  ...{ id, type: "rectangle", x, y, width: 250, height: 60 },
  control: {
    ...{ name: id, kind: "slider", label, digits: 0, ...range },
    bindings: [{ id: "b1", to: [{ of, property }] }],
  },
});
const value = (
  id: string,
  [x, y]: readonly [number, number],
  of: string,
  property: string,
  label: string,
  more: Record<string, unknown>,
): SampleThing => ({
  ...{ id, type: "rectangle", x, y, width: 250, height: 36 },
  control: {
    ...{ name: id, kind: "value", label, digits: 0, ...more },
    bindings: [{ id: "b1", way: "read", to: [{ of, property }] }],
  },
});

// ---- Newton's cradle ----

const [LONG, SIZE, LIFTED] = [230, 25, (-40 * Math.PI) / 180];
const hanging = (i: number): SampleThing[] => {
  const [x, y, angle] = [200 + i * 2 * SIZE, 62, i ? 0 : LIFTED];
  const at = (far: number) =>
    [far * Math.sin(angle), far * Math.cos(angle)] as const;
  const [bx, by] = at(LONG);
  return [
    {
      ...{ id: `rod-${i}`, type: "line", x, y, stroke: GREY, thick: 1 },
      points: [[0, 0], at(LONG - SIZE)],
    },
    {
      ...{ id: `ball-${i}`, type: "ellipse", x: x + bx - SIZE },
      ...{ y: y + by - SIZE, width: 2 * SIZE, height: 2 * SIZE },
      ...{ fill: i ? "#ced4da" : "#74c0fc", stroke: "#343a40", thick: 2 },
      physics: { behaves: "moves", mass: 1, bounce: 1, friction: 0 },
    },
  ];
};
export const CRADLE: Sample = {
  name: { en: "Newton's cradle", tr: "Newton sarkacı" },
  width: 600,
  height: 380,
  things: [
    {
      ...{ id: "beam", type: "rectangle", x: 140, y: 40, width: 320 },
      ...{ height: 24, fill: "#495057", stroke: "#343a40", ...STAYS },
    },
    ...[0, 1, 2, 3, 4].flatMap(hanging),
  ],
};

// ---- what floats ----

const block = (
  id: string,
  x: number,
  density: number,
  fill: string,
  text: string,
): SampleThing[] => [
  {
    ...{ id, type: "rectangle", x, y: 60, width: 90, height: 70, group: id },
    ...{ fill, stroke: "#343a40" },
    physics: { behaves: "moves", density },
  },
  {
    ...{ id: `${id}-says`, type: "text", x: x + 16, y: 84, group: id },
    ...{ text, size: 18 },
  },
];
export const DENSITY: Sample = {
  name: { en: "What floats, what sinks", tr: "Yüzen ve batan cisimler" },
  width: 900,
  height: 480,
  things: [
    {
      ...{ id: "liquid", type: "rectangle", x: 40, y: 200, width: 520 },
      ...{ height: 240, fill: "#a5d8ff", stroke: "transparent" },
      physics: { behaves: "fluid", density: 1000 },
    },
    ...(
      [
        ["left", 30, 40, 10, 410],
        ["bottom", 30, 440, 540, 10],
        ["right", 560, 40, 10, 410],
      ] as const
    ).map(
      ([id, x, y, width, height]): SampleThing => ({
        ...{ id, type: "rectangle", x, y, width, height },
        ...{ fill: "#495057", stroke: "#495057", ...STAYS },
      }),
    ),
    ...block("wood", 80, 600, "#ffd8a8", "Tahta"),
    ...block("ice", 255, 917, "#e7f5ff", "Buz"),
    ...block("aluminium", 430, 2700, "#ced4da", "Metal"),
    slider("fluid", [610, 40], "liquid", "density", "Sıvı", {
      ...{ unit: "kg/m³", min: 500, max: 3000, step: 50, value: 1000 },
    }),
    slider("rho", [610, 110], "wood", "density", "Tahta", {
      ...{ unit: "kg/m³", min: 100, max: 1500, step: 50, value: 600 },
    }),
    value("under", [610, 190], "wood", "under", "Tahtanın batanı", {
      ...{ digits: 2 },
    }),
    value("lift", [610, 234], "wood", "buoyancy", "Kaldırma kuvveti", {
      unit: "N",
    }),
  ],
};

// ---- a beam in balance ----

const [MIDDLE, TOP] = [300, 230];
const weight = (id: string, far: number, mass: number, fill: string) => {
  const x = MIDDLE + far;
  return [
    {
      ...{ id: `${id}-rope`, type: "line", x, y: TOP + 16, stroke: GREY },
      points: [
        [0, 0],
        [0, 88],
      ],
    },
    {
      ...{ id, type: "ellipse", x: x - 28, y: TOP + 104, width: 56 },
      ...{ height: 56, fill, stroke: "#343a40" },
      physics: { behaves: "moves", mass },
    },
  ] as SampleThing[];
};
export const TORQUE: Sample = {
  name: { en: "Torques in balance", tr: "Tork dengesi" },
  width: 900,
  height: 580,
  things: [
    {
      ...{ id: "post", type: "rectangle", x: MIDDLE - 8, y: TOP, width: 16 },
      ...{ height: 320, fill: "#495057", stroke: "#495057" },
      physics: { behaves: "stays", collides: false },
    },
    {
      ...{ id: "beam", type: "rectangle", x: MIDDLE - 240, y: TOP - 8 },
      ...{ width: 480, height: 28, fill: "#ffec99", stroke: "#343a40" },
      physics: { behaves: "moves", mass: 2 },
    },
    ...weight("left", -100, 4, "#ffa8a8"),
    ...weight("right", 200, 2, "#74c0fc"),
    {
      ...{ id: "axis", type: "ellipse", x: MIDDLE - 7, y: TOP - 7 },
      ...{ width: 14, height: 14, fill: "#1e1e1e", stroke: "#1e1e1e" },
      physics: { behaves: "hinge", hingeDamping: 12 },
    },
    slider("m1", [610, 40], "left", "mass", "Sol kütle (1 m)", {
      ...{ unit: "kg", min: 1, max: 8, step: 0.5, value: 4, digits: 1 },
    }),
    slider("m2", [610, 110], "right", "mass", "Sağ kütle (2 m)", {
      ...{ unit: "kg", min: 1, max: 8, step: 0.5, value: 2, digits: 1 },
    }),
    value("tilt", [610, 190], "axis", "hingeAngle", "Eğim", {
      ...{ unit: "°", digits: 1 },
    }),
  ],
};
