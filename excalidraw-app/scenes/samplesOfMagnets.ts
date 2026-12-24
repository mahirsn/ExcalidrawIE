/** Compasses around a magnet, and around a wire that comes out of the page. */
import type { Sample, SampleThing } from "./samples";

type At = readonly [number, number];

const compass = (id: string, [x, y]: At): SampleThing[] => [
  {
    ...{ id, type: "rectangle", x: x - 30, y: y - 6, width: 60, height: 12 },
    // one that points straight against the field would stay so
    ...{ stroke: "#868e96", thick: 1, angle: 25 },
    physics: {
      ...{ behaves: "moves", collides: false },
      ...{ gravity: 0, mass: 0.01, magnet: 40 },
    },
  },
  {
    ...{ id: `${id}pin`, type: "ellipse", x: x - 4, y: y - 4 },
    ...{ width: 8, height: 8, fill: "#ffffff", stroke: "#495057", thick: 1 },
    physics: { behaves: "hinge", hingeDamping: 0.0015 },
  },
];
const strength = (
  label: string,
  property: string,
  of: string,
  range: Record<string, unknown>,
): SampleThing => ({
  ...{ id: "much", type: "rectangle", x: 620, y: 40, width: 250, height: 60 },
  control: {
    ...{ name: "much", kind: "slider", label, digits: 0, ...range },
    bindings: [{ id: "b1", to: [{ of, property }] }],
  },
});
const field = (label: string, of: string): SampleThing => ({
  ...{ id: "B", type: "rectangle", x: 620, y: 120, width: 250, height: 36 },
  control: {
    ...{ name: "B", kind: "value", label, unit: "mT", digits: 2 },
    bindings: [{ id: "b1", way: "read", to: [{ of, property: "magnetNow" }] }],
  },
});

export const COMPASSES: Sample = {
  name: { en: "A magnet and compasses", tr: "Mıknatıs ve pusulalar" },
  width: 900,
  height: 460,
  scene: { fieldLines: true },
  things: [
    {
      ...{ id: "magnet", type: "rectangle", x: 220, y: 210 },
      ...{ width: 160, height: 40, fill: "#f1f3f5", thick: 2 },
      physics: { behaves: "moves", gravity: 0, mass: 5, magnet: 5000 },
    },
    {
      ...{ id: "pin", type: "ellipse", x: 294, y: 224, width: 12, height: 12 },
      ...{ fill: "#ffffff", stroke: "#1e1e1e", thick: 2 },
      physics: { behaves: "hinge", hingeFriction: 3 },
    },
    ...compass("n1", [110, 100]),
    ...compass("n2", [300, 70]),
    ...compass("n3", [490, 100]),
    ...compass("n4", [90, 230]),
    ...compass("n5", [510, 230]),
    ...compass("n6", [110, 360]),
    ...compass("n7", [300, 390]),
    ...compass("n8", [490, 360]),
    strength("Mıknatısın gücü", "magnet", "magnet", {
      ...{ unit: "A·m²", min: -10_000, max: 10_000, step: 500, value: 5000 },
    }),
    field("Sağ pusulada B", "n5"),
    {
      ...{ id: "hint", type: "text", x: 620, y: 180, size: 16 },
      ...{
        text: "Mıknatısı tutup çevir:\npusulalar ona uyar.",
        stroke: "#868e96",
      },
    },
  ],
};

export const WIRE: Sample = {
  name: { en: "Compasses around a wire", tr: "Telin çevresinde pusulalar" },
  width: 900,
  height: 460,
  scene: { fieldLines: true },
  things: [
    {
      ...{ id: "wire", type: "ellipse", x: 284, y: 214, width: 32, height: 32 },
      ...{ fill: "#ffe8cc", stroke: "#e8590c", thick: 2 },
      physics: { behaves: "stays", collides: false, current: 5000 },
    },
    ...Array.from({ length: 8 }, (_, i) => {
      const angle = (i / 8) * 2 * Math.PI;
      return compass(`n${i}`, [
        Math.round(300 + 130 * Math.cos(angle)),
        Math.round(230 + 130 * Math.sin(angle)),
      ]);
    }).flat(),
    strength("Dışarı akan akım", "current", "wire", {
      ...{ unit: "A", min: -10_000, max: 10_000, step: 500, value: 5000 },
    }),
    field("Pusulalarda B", "n0"),
  ],
};
