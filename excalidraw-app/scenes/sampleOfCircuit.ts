/** Two lamps side by side on one battery: a switch before both, one before the second. */
import type { Sample, SampleThing } from "./samples";

const wire = (
  id: string,
  ...[[x, y], ...others]: (readonly [number, number])[]
): SampleThing => ({
  ...{ id, type: "line", x, y, thick: 3, stroke: "#343a40" },
  points: [[0, 0], ...others.map(([a, b]) => [a - x, b - y] as const)],
});
const part = (
  id: string,
  type: "rectangle" | "ellipse",
  [x, y, width, height]: readonly [number, number, number, number],
  circuit: Record<string, unknown>,
  fill?: string,
): SampleThing => ({
  ...{ id, type, x, y, width, height, thick: 2, stroke: "#343a40" },
  ...{ fill, circuit },
});
const label = (id: string, x: number, y: number, text: string) =>
  ({
    ...{ id, type: "text", x, y, text, size: 16, stroke: "#868e96" },
  } as SampleThing);
const slider = (
  id: string,
  y: number,
  of: string,
  property: string,
  name: string,
  range: Record<string, unknown>,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 620, y, width: 250, height: 60 },
  control: {
    ...{ name: id, kind: "slider", label: name, digits: 1, ...range },
    bindings: [{ id: "b1", to: [{ of, property }] }],
  },
});
const value = (
  id: string,
  y: number,
  of: string,
  property: string,
  name: string,
  unit: string,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 620, y, width: 250, height: 36 },
  control: {
    ...{ name: id, kind: "value", label: name, unit, digits: 2 },
    bindings: [{ id: "b1", way: "read", to: [{ of, property }] }],
  },
});

export const CIRCUIT: Sample = {
  name: { en: "Two lamps on a battery", tr: "Pil, anahtar ve iki lamba" },
  width: 900,
  height: 420,
  things: [
    wire("w1", [170, 340], [60, 340], [60, 80], [120, 80]),
    wire("w2", [200, 80], [270, 80]),
    wire("w3", [330, 80], [560, 80], [560, 180]),
    wire("w4", [560, 240], [560, 340], [290, 340]),
    wire("w5", [430, 80], [430, 110]),
    wire("w6", [430, 190], [430, 220]),
    wire("w7", [430, 280], [430, 340]),
    part("battery", "rectangle", [170, 316, 120, 48], {
      ...{ is: "battery", volts: 9 },
    }),
    part("switch", "rectangle", [120, 60, 80, 40], { is: "switch" }),
    part("meter", "ellipse", [270, 50, 60, 60], { is: "ammeter" }),
    part("first", "ellipse", [530, 180, 60, 60], { is: "lamp", ohms: 10 }),
    part("second", "ellipse", [400, 220, 60, 60], { is: "lamp", ohms: 10 }),
    part("other", "rectangle", [410, 110, 40, 80], {
      ...{ is: "switch", closed: false },
    }),
    label("hint", 95, 180, "Anahtarlara dokun:\naçılıp kapanırlar."),
    slider("V", 30, "battery", "volts", "Pil gerilimi", {
      ...{ unit: "V", min: 0, max: 24, step: 0.5, value: 9 },
    }),
    slider("R1", 100, "first", "ohms", "1. lambanın direnci", {
      ...{ unit: "Ω", min: 1, max: 50, step: 1, value: 10, digits: 0 },
    }),
    slider("R2", 170, "second", "ohms", "2. lambanın direnci", {
      ...{ unit: "Ω", min: 1, max: 50, step: 1, value: 10, digits: 0 },
    }),
    value("I", 250, "battery", "amperes", "Toplam akım", "A"),
    value("P1", 296, "first", "watts", "1. lambanın gücü", "W"),
    value("P2", 342, "second", "watts", "2. lambanın gücü", "W"),
  ],
};
