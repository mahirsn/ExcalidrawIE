/** A motor that turns a small gear, which turns a large one. */
import type { Sample, SampleThing } from "./samples";

const GREY = "#868e96";
const RIGHT = 640;
const control = (
  id: string,
  y: number,
  height: number,
  own: NonNullable<SampleThing["control"]>,
): SampleThing => ({
  ...{ id, type: "rectangle", x: RIGHT, y, width: 250, height },
  control: { name: id, ...own },
});
const tied = (of: string, property: string, more = {}) => ({
  bindings: [{ id: "b1", to: [{ of, property }], ...more }],
});
/** The number on it turns with it: a circle alone shows nothing. */
const gear = (
  id: string,
  [x, y]: readonly [number, number],
  r: number,
  teeth: number,
  mass: number,
  fill: string,
): SampleThing[] => [
  {
    ...{ id, type: "ellipse", x: x - r, y: y - r, group: id },
    ...{ width: 2 * r, height: 2 * r, fill, stroke: "#1e1e1e" },
    physics: { behaves: "moves", teeth, mass },
  },
  {
    ...{ id: `${id}-teeth`, type: "text", group: id, size: 20 },
    ...{ x: x - 13, y: y - 0.72 * r, text: String(teeth) },
  },
  {
    ...{ id: `${id}-axis`, type: "ellipse", x: x - 8, y: y - 8 },
    ...{ width: 16, height: 16, fill: "#1e1e1e", stroke: "#1e1e1e" },
    physics: {
      behaves: "hinge",
      ...(id === "small" && { motorSpeed: 4, motorTorque: 2 }),
    },
  },
];

export const GEARS: Sample = {
  name: { en: "Motor and gears", tr: "Motor ve dişliler" },
  width: 920,
  height: 480,
  things: [
    ...gear("large", [410, 230], 140, 40, 1, "#d0ebff"),
    ...gear("small", [200, 230], 70, 20, 0.25, "#ffec99"),
    control("speed", 24, 60, {
      ...{ kind: "slider", label: "Motor hızı", unit: "rad/s", digits: 1 },
      ...{ min: -10, max: 10, step: 0.5, value: 4, snaps: [0] },
      ...tied("small-axis", "motorSpeed"),
    }),
    control("torque", 90, 60, {
      ...{ kind: "slider", label: "En büyük tork", unit: "N·m" },
      ...{ digits: 1, min: 0, max: 10, step: 0.1, value: 2 },
      ...tied("small-axis", "motorTorque"),
    }),
    control("friction", 156, 60, {
      ...{ kind: "slider", label: "Büyükte sürtünme", unit: "N·m" },
      ...{ digits: 1, min: 0, max: 10, step: 0.1, value: 0 },
      ...tied("large-axis", "hingeFriction"),
    }),
    control("one", 236, 36, {
      ...{ kind: "value", label: "Küçük dişli", unit: "rad/s", digits: 2 },
      ...tied("small", "spinNow", { way: "read" }),
    }),
    control("two", 276, 36, {
      ...{ kind: "value", label: "Büyük dişli", unit: "rad/s", digits: 2 },
      ...tied("large", "spinNow", { way: "read" }),
    }),
    control("now", 316, 36, {
      ...{ kind: "value", label: "Motorun torku", unit: "N·m", digits: 2 },
      ...tied("small-axis", "hingeTorque", { way: "read" }),
    }),
    {
      ...{ id: "hint", type: "text", x: RIGHT, y: 380, size: 16 },
      ...{ text: "Büyük dişliye 4 N·m'den fazla\nsürtünme ver: motor yetmez." },
      stroke: GREY,
    },
  ],
};
