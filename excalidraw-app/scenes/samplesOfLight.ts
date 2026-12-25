/** Benches for light: what is on them is drawn, and can be dragged. */
import type { Sample, SampleThing } from "./samples";

const GREY = "#868e96";
const GLASS = "#d0ebff";
const controls =
  (x: number, top = 24, height = 60, gap = 6) =>
  (
    id: string,
    row: number,
    control: NonNullable<SampleThing["control"]>,
  ): SampleThing => ({
    ...{ id, type: "rectangle", x, y: top + row * (height + gap) },
    ...{ width: 250, height },
    control: { name: id, ...control },
  });
const sets = (of: string, property: string, more = {}) => ({
  bindings: [{ id: "b1", to: [{ of, property }], ...more }],
});
const shows = (of: string, property: string) =>
  sets(of, property, { way: "read" });
const hint = (text: string, x: number, y: number): SampleThing => ({
  ...{ id: "hint", type: "text", x, y, text, size: 16, stroke: GREY },
});
const dashed = (
  id: string,
  x: number,
  y: number,
  to: readonly [number, number],
): SampleThing => ({
  ...{ id, type: "line", x, y, stroke: GREY, thick: 1, dashed: true },
  points: [[0, 0], to],
});

const RIGHT = 890;
const dials = controls(RIGHT);
const numbers = controls(RIGHT, 300, 36, 4);

export const LENS: Sample = {
  name: { en: "Image of a lens", tr: "Mercekte görüntü" },
  width: 1160,
  height: 520,
  things: [
    dashed("axis", 20, 260, [840, 0]),
    {
      // light ends here, short of what is written beside it
      ...{ id: "edge", type: "rectangle", x: 16, y: 16 },
      ...{ width: 858, height: 488, stroke: "#ced4da" },
      optics: { is: "wall" },
    },
    {
      // light leaves its tip, to the right whichever way it points
      ...{ id: "object", type: "arrow", x: 150, y: 260 },
      ...{ stroke: "#e8590c", thick: 4 },
      points: [
        [0, 0],
        [0, -60],
      ],
      optics: { is: "source", rays: 9, spread: 40, aim: -90 },
    },
    {
      ...{ id: "lens", type: "ellipse", x: 436, y: 110 },
      ...{ width: 28, height: 300, fill: GLASS, stroke: "#1971c2" },
      optics: { is: "lens", focal: 120 },
    },
    dials("f", 0, {
      ...{ kind: "slider", label: "Odak uzaklığı f", unit: "cm" },
      ...{ min: -250, max: 250, step: 5, value: 120 },
      ...sets("lens", "focal"),
    }),
    dials("rays", 1, {
      ...{ kind: "slider", label: "Işın sayısı" },
      ...{ min: 2, max: 31, step: 1, value: 9 },
      ...sets("object", "rays"),
    }),
    numbers("a", 0, {
      ...{ kind: "value", label: "Cisim uzaklığı", unit: "cm", digits: 1 },
      ...shows("lens", "objectDistance"),
    }),
    numbers("b", 1, {
      ...{ kind: "value", label: "Görüntü uzaklığı", unit: "cm", digits: 1 },
      ...shows("lens", "imageDistance"),
    }),
    numbers("m", 2, {
      ...{ kind: "value", label: "Büyütme", unit: "×", digits: 2 },
      ...shows("lens", "magnification"),
    }),
    hint("Oku ve merceği sürükle.\nHalka: sanal görüntü.", RIGHT, 440),
  ],
  onPage: {
    axis: {
      points: [
        [0, 0],
        [700, 0],
      ],
    },
    edge: { width: 714 },
    object: { x: 70 },
    lens: { x: 356 },
  },
};

const HIT = [450, 270] as const;
const medium = (
  id: string,
  y: number,
  index: number,
  fill: string,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 30, y, width: 830, height: 240 },
  ...{ fill, stroke: "transparent" },
  optics: { is: "glass", index },
});

export const REFRACTION: Sample = {
  name: { en: "Refraction, total reflection", tr: "Kırılma ve tam yansıma" },
  width: 1160,
  height: 540,
  things: [
    medium("above", 30, 1, "#f8f9fa"),
    medium("below", 270, 1.5, GLASS),
    {
      ...{ id: "edge", type: "rectangle", x: 32, y: 32 },
      ...{ width: 826, height: 476, stroke: "#ced4da" },
      optics: { is: "wall" },
    },
    dashed("normal", HIT[0], 60, [0, 420]),
    {
      ...{ id: "laser", type: "line", x: HIT[0] - 134, y: HIT[1] - 160.5 },
      ...{ stroke: "#e03131", thick: 4 },
      points: [
        [0, 0],
        [134, 160],
      ],
      optics: { is: "source", wavelength: 650 },
    },
    dials("angle", 0, {
      ...{ kind: "slider", label: "Gelme açısı", unit: "°" },
      ...{ min: 0, max: 89, step: 1, value: 40 },
      ...sets("laser", "direction", { pivot: "end", formula: "90 + value" }),
    }),
    dials("n1", 1, {
      ...{ kind: "slider", label: "Üstteki ortam n₁" },
      ...{ min: 1, max: 2.5, step: 0.01, value: 1, snaps: [1, 1.33, 1.5] },
      ...sets("above", "refractiveIndex"),
    }),
    dials("n2", 2, {
      ...{ kind: "slider", label: "Alttaki ortam n₂" },
      ...{ min: 1, max: 2.5, step: 0.01, value: 1.5, snaps: [1, 1.33, 1.5] },
      ...sets("below", "refractiveIndex"),
    }),
    numbers("leaves", 0, {
      ...{ kind: "value", label: "Sapma açısı", unit: "°", digits: 1 },
      ...shows("laser", "turnedBy"),
    }),
    numbers("critical", 1, {
      ...{ kind: "value", label: "Sınır açısı", unit: "°", digits: 1 },
      // there is none towards the denser side: no number is shown
      formula: "asin(n2 / n1) * 180 / pi",
    }),
    hint("n₁ > n₂ iken açıyı büyüt:\nışık geri döner.", RIGHT, 400),
  ],
  onPage: {
    above: { width: 686 },
    below: { width: 686 },
    edge: { width: 682 },
    normal: { x: 373 },
    laser: { x: 373 - 134 },
  },
};

export const PRISM: Sample = {
  name: { en: "White light in a prism", tr: "Prizmada beyaz ışık" },
  width: 1160,
  height: 540,
  things: [
    {
      ...{ id: "prism", type: "line", x: 400, y: 120 },
      ...{ fill: GLASS, stroke: "#1971c2" },
      points: [
        [0, 0],
        [150, 259.8],
        [-150, 259.8],
        [0, 0],
      ],
      optics: { is: "glass", index: 1.62, abbe: 20 },
    },
    {
      ...{ id: "lamp", type: "line", x: 60, y: 400 },
      ...{ stroke: "#1e1e1e", thick: 6 },
      points: [
        [0, 0],
        [70, -37],
      ],
      optics: { is: "source" },
    },
    {
      ...{ id: "screen", type: "line", x: 840, y: 60, thick: 4 },
      points: [
        [0, 0],
        [0, 440],
      ],
      optics: { is: "screen" },
    },
    dials("n", 0, {
      ...{ kind: "slider", label: "Kırılma indisi n" },
      ...{ min: 1, max: 1.8, step: 0.01, value: 1.62 },
      ...sets("prism", "refractiveIndex"),
    }),
    dials("abbe", 1, {
      ...{ kind: "slider", label: "Abbe sayısı" },
      ...{ min: 15, max: 80, step: 1, value: 20 },
      ...sets("prism", "abbe"),
    }),
    dials("aim", 2, {
      ...{ kind: "slider", label: "Lambanın açısı", unit: "°" },
      ...{ min: 10, max: 45, step: 0.5, value: 28 },
      ...sets("lamp", "direction"),
    }),
    hint("Lambayı, prizmayı ve\nperdeyi sürükle.", RIGHT, 240),
  ],
  onPage: {
    prism: { x: 370 },
    lamp: { x: 30 },
    screen: { x: 716 },
  },
};
