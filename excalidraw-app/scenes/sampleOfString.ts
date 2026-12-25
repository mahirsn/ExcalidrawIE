/** A string of 8 m: its left end is swung, its right end is tied to a wall. */
import type { Sample, SampleThing } from "./samples";

const slider = (
  id: string,
  x: number,
  property: string,
  more: NonNullable<SampleThing["control"]>,
): SampleThing => ({
  ...{ id, type: "rectangle", x, y: 330, width: 200, height: 60 },
  control: {
    ...{ name: id, kind: "slider", ...more },
    bindings: [{ id: "b1", to: [{ of: "string", property }] }],
  },
});
const value = (
  id: string,
  x: number,
  of: string,
  property: string,
  label: string,
): SampleThing => ({
  ...{ id, type: "rectangle", x, y: 400, width: 200, height: 36 },
  control: {
    ...{ name: id, kind: "value", label, unit: "cm", digits: 1 },
    bindings: [{ id: "b1", way: "read", to: [{ of, property }] }],
  },
});

export const STRING: Sample = {
  name: { en: "Waves on a string", tr: "Telde dalga" },
  width: 900,
  height: 460,
  things: [
    {
      ...{ id: "string", type: "line", x: 50, y: 160 },
      ...{ stroke: "#1971c2", thick: 4 },
      points: [
        [0, 0],
        [800, 0],
      ],
      wave: {
        ...{ is: "string", speed: 4, frequency: 1, swing: 20 },
        ...{ damping: 0.3, end: "fixed" },
      },
    },
    {
      ...{ id: "wall", type: "line", x: 852, y: 100 },
      ...{ stroke: "#343a40", thick: 4 },
      points: [
        [0, 0],
        [0, 120],
      ],
      wave: { is: "barrier" },
    },
    {
      ...{ id: "gauge", type: "ellipse", x: 640, y: 250 },
      ...{ width: 20, height: 20, stroke: "#2f9e44", fill: "#b2f2bb" },
      wave: { is: "probe" },
    },
    slider("f", 30, "waveFrequency", {
      ...{ label: "Frekans", unit: "Hz" },
      ...{ min: 0, max: 3, step: 0.05, value: 1, digits: 2 },
    }),
    slider("A", 245, "waveSwing", {
      ...{ label: "Sürücü genliği", unit: "cm" },
      ...{ min: 0, max: 40, step: 1, value: 20, digits: 0 },
    }),
    slider("v", 460, "waveSpeed", {
      ...{ label: "Dalga hızı", unit: "m/s" },
      ...{ min: 1, max: 5, step: 0.1, value: 4, digits: 1 },
    }),
    slider("d", 675, "waveDamping", {
      ...{ label: "Sönüm katsayısı", unit: "1/s" },
      ...{ min: 0, max: 2, step: 0.05, value: 0.3, digits: 2 },
    }),
    value("wavelength", 30, "string", "waterWavelength", "Dalga boyu"),
    value("height", 245, "gauge", "waveHeight", "Genlik"),
    {
      ...{ id: "hint", type: "text", x: 460, y: 398, size: 16 },
      stroke: "#868e96",
      text: "Sağ uç sabit: dalga ters döner.\nFrekansı değiştir, durağan dalgayı bul.",
    },
  ],
  // three halves of a wave are on it instead of four
  onPage: {
    string: {
      points: [
        [0, 0],
        [600, 0],
      ],
    },
    wall: { x: 652 },
    gauge: { x: 440 },
  },
};
