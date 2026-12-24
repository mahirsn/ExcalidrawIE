/** Charges: one in a magnetic field, and two whose field is drawn. */
import type { Sample, SampleThing } from "./samples";

const slider = (
  id: string,
  [x, y]: readonly [number, number],
  of: string,
  property: string,
  name: string,
  range: Record<string, unknown>,
): SampleThing => ({
  ...{ id, type: "rectangle", x, y, width: 250, height: 60 },
  control: {
    ...{ name: id, kind: "slider", label: name, digits: 0, ...range },
    bindings: [{ id: "b1", to: [{ of, property }] }],
  },
});
const value = (
  id: string,
  [x, y]: readonly [number, number],
  of: string,
  property: string,
  name: string,
  unit: string,
  digits = 2,
): SampleThing => ({
  ...{ id, type: "rectangle", x, y, width: 250, height: 36 },
  control: {
    ...{ name: id, kind: "value", label: name, unit, digits },
    bindings: [{ id: "b1", way: "read", to: [{ of, property }] }],
  },
});

export const LORENTZ: Sample = {
  name: { en: "A charge in a magnetic field", tr: "Manyetik alanda yük" },
  width: 900,
  height: 460,
  scene: { trails: true },
  things: [
    {
      ...{ id: "zone", type: "rectangle", x: 30, y: 30 },
      ...{ width: 560, height: 400, stroke: "#868e96", thick: 2 },
      dashed: true,
      physics: { behaves: "field", magnetic: 20 },
    },
    {
      ...{ id: "grain", type: "ellipse", x: 298, y: 78, width: 24, height: 24 },
      ...{ stroke: "#e03131", thick: 2 },
      physics: { gravity: 0, mass: 0.01, charge: 1000, speedX: 2 },
    },
    slider("B", [620, 40], "zone", "magnetic", "Manyetik alan", {
      ...{ unit: "T", min: -40, max: 40, step: 1, value: 20 },
    }),
    slider("E", [620, 110], "zone", "electricY", "Elektrik alan, yukarı", {
      ...{ unit: "V/m", min: -20, max: 20, step: 1, value: 0 },
    }),
    slider("v", [620, 180], "grain", "startSpeed", "Başlangıç hızı", {
      ...{ unit: "m/s", min: 0, max: 3, step: 0.1, value: 2, digits: 1 },
    }),
    value("speed", [620, 260], "grain", "speed", "Hızı", "m/s"),
    value("K", [620, 306], "grain", "kinetic", "Kinetik enerji", "J", 3),
  ],
};

/** It stays where a hand puts it: what the other does to it hardly moves it. */
const HELD = { gravity: 0, mass: 10, drag: 1000, collides: false };

export const CHARGES: Sample = {
  name: { en: "Field of two charges", tr: "İki yükün elektrik alanı" },
  width: 900,
  height: 460,
  scene: { fieldLines: true, potentials: true },
  things: [
    {
      ...{ id: "plus", type: "ellipse", x: 180, y: 210, width: 40, height: 40 },
      ...{ stroke: "#e03131", thick: 2 },
      physics: { ...HELD, charge: 5 },
    },
    {
      ...{ id: "minus", type: "ellipse", x: 380, y: 210 },
      ...{ width: 40, height: 40, stroke: "#4263eb", thick: 2 },
      physics: { ...HELD, charge: -5 },
    },
    slider("q1", [620, 40], "plus", "charge", "1. yük", {
      ...{ unit: "µC", min: -10, max: 10, step: 1, value: 5 },
    }),
    slider("q2", [620, 110], "minus", "charge", "2. yük", {
      ...{ unit: "µC", min: -10, max: 10, step: 1, value: -5 },
    }),
    value(
      "E1",
      [620, 190],
      "minus",
      "fieldNow",
      "2. yükün yerindeki E",
      "V/m",
      0,
    ),
    value("V1", [620, 236], "minus", "voltNow", "2. yükün yerindeki V", "V", 0),
  ],
};
