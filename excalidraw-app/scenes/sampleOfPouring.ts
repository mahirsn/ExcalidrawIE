/** A cup of oil that is tilted over water, on which something floats. */
import type { Sample, SampleThing } from "./samples";

const GLASS = "#495057";
const wall = (
  id: string,
  [x, y, width, height]: readonly [number, number, number, number],
  isCup = false,
): SampleThing => ({
  ...{ id, type: "rectangle", x, y, width, height },
  ...{ fill: GLASS, stroke: GLASS },
  ...(isCup && { group: "cup" }),
  physics: { behaves: isCup ? "moves" : "stays" },
});
const tied = (of: string, property: string, more = {}) => ({
  bindings: [{ id: "b1", to: [{ of, property }], ...more }],
});
const shows = (
  id: string,
  row: number,
  [of, property]: readonly [string, string],
  label: string,
  unit: string,
  digits = 1,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 610, y: 184 + row * 44 },
  ...{ width: 250, height: 36 },
  control: {
    ...{ name: id, kind: "value", label, unit, digits },
    ...tied(of, property, { way: "read" }),
  },
});
const slider = (
  id: string,
  row: number,
  [of, property]: readonly [string, string],
  label: string,
  range: Record<string, unknown>,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 610, y: 40 + row * 70 },
  ...{ width: 250, height: 60 },
  control: {
    ...{ name: id, kind: "slider", label, ...range },
    ...tied(of, property),
  },
});

export const POURING: Sample = {
  name: { en: "Pouring oil on water", tr: "Suya yağ dökme" },
  width: 900,
  height: 520,
  things: [
    {
      ...{ id: "water", type: "rectangle", x: 60, y: 330, width: 480 },
      ...{ height: 140, fill: "#a5d8ff", stroke: "transparent" },
      matter: { of: "water" },
      physics: { flows: true },
    },
    {
      ...{ id: "oil", type: "rectangle", x: 160, y: 130, width: 120 },
      ...{ height: 110, fill: "#ffec99", stroke: "transparent" },
      matter: { of: "oil", density: 850 },
      physics: { flows: true },
    },
    wall("left", [50, 220, 10, 250]),
    wall("bottom", [50, 470, 500, 10]),
    wall("right", [540, 220, 10, 250]),
    wall("cup-left", [150, 90, 10, 160], true),
    wall("cup-bottom", [150, 240, 140, 10], true),
    wall("cup-right", [280, 90, 10, 160], true),
    {
      ...{ id: "axis", type: "ellipse", x: 278, y: 164 },
      ...{ width: 14, height: 14, fill: "#fa5252", stroke: "#343a40" },
      physics: { behaves: "hinge", motorSpeed: 0, motorTorque: 2000 },
    },
    {
      ...{ id: "block", type: "rectangle", x: 420, y: 290 },
      ...{ width: 60, height: 60, fill: "#ffd8a8", stroke: "#343a40" },
      physics: { behaves: "moves", density: 900 },
    },
    slider("tilt", 0, ["axis", "motorSpeed"], "Açısal hız", {
      ...{ unit: "rad/s", min: -1, max: 1, step: 0.1, value: 0.4, digits: 1 },
    }),
    slider("rho", 1, ["block", "density"], "Cisim yoğunluğu", {
      ...{ unit: "kg/m³", min: 200, max: 1500, step: 50, value: 900 },
      digits: 0,
    }),
    shows("angle", 0, ["axis", "hingeAngle"], "Kabın eğimi", "°", 0),
    shows("under", 1, ["block", "under"], "Batma oranı", "", 2),
    shows("lift", 2, ["block", "buoyancy"], "Kaldırma kuvveti", "N", 1),
    shows("oilMass", 3, ["oil", "liquidMass"], "Yağın kütlesi", "kg", 1),
    shows("spilled", 4, ["oil", "liquidLeft"], "Dışarı taşan yağ", "kg", 1),
  ],
};
