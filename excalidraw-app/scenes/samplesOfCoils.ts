/** A magnet that a motor turns beside a coil, and one that swings through it. */
import type { Sample, SampleThing } from "./samples";

type At = readonly [number, number];

const wire = (id: string, ...[[x, y], ...others]: At[]): SampleThing => ({
  ...{ id, type: "line", x, y, thick: 3, stroke: "#343a40" },
  points: [[0, 0], ...others.map(([a, b]) => [a - x, b - y] as const)],
});
const part = (
  id: string,
  type: "rectangle" | "ellipse",
  [x, y, width, height]: readonly [number, number, number, number],
  circuit: Record<string, unknown>,
  look: Record<string, unknown> = {},
): SampleThing => ({
  ...{ id, type, x, y, width, height, thick: 2, stroke: "#343a40" },
  ...{ circuit, ...look },
});
const slider = (
  id: string,
  y: number,
  of: string,
  property: string,
  label: string,
  range: Record<string, unknown>,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 620, y, width: 250, height: 60 },
  control: {
    ...{ name: id, kind: "slider", label, ...range },
    bindings: [{ id: "b1", to: [{ of, property }] }],
  },
});
const graph = (y: number, height: number, label: string): SampleThing => ({
  ...{ id: "graph", type: "rectangle", x: 620, y, width: 250, height },
  control: {
    ...{ kind: "graph", name: "graph", label, span: 6 },
    series: [{ of: "coil", property: "voltage", label: "U", color: "#1971c2" }],
  },
});
const COIL = { stroke: "transparent" };

export const GENERATOR: Sample = {
  name: { en: "A generator", tr: "Jeneratör" },
  width: 900,
  height: 460,
  things: [
    wire("w1", [90, 312], [90, 390], [170, 390]),
    wire("w2", [230, 390], [310, 390], [310, 330], [210, 330], [210, 312]),
    part(
      "coil",
      "rectangle",
      [70, 130, 160, 180],
      { is: "coil", turns: 500, ohms: 2 },
      COIL,
    ),
    part(
      "lamp",
      "ellipse",
      [170, 360, 60, 60],
      { is: "lamp", ohms: 5 },
      { fill: "#ffffff" },
    ),
    {
      ...{ id: "magnet", type: "rectangle", x: 280, y: 198 },
      ...{ width: 260, height: 44, fill: "#f1f3f5", thick: 2 },
      physics: {
        ...{ behaves: "moves", collides: false },
        ...{ gravity: 0, mass: 2, magnet: 100_000 },
      },
    },
    {
      ...{ id: "motor", type: "ellipse", x: 402, y: 212 },
      ...{ width: 16, height: 16, fill: "#ffffff", thick: 2 },
      physics: { behaves: "hinge", motorSpeed: 8, motorTorque: 1000 },
    },
    slider("speed", 40, "motor", "motorSpeed", "Dönme hızı", {
      ...{ unit: "rad/s", min: -12, max: 12, step: 0.5, value: 8 },
    }),
    slider("turns", 110, "coil", "turns", "Sarım sayısı", {
      ...{ unit: "", min: 100, max: 1000, step: 50, value: 500 },
    }),
    graph(190, 230, "Bobinin gerilimi (V) – zaman (s)"),
  ],
};

export const FALLING: Sample = {
  name: {
    en: "A magnet swings through a coil",
    tr: "Bobinin içinde salınan mıknatıs",
  },
  width: 900,
  height: 460,
  things: [
    {
      ...{ id: "spring", type: "line", x: 200, y: 30, thick: 2 },
      points: [
        ...([
          [0, 0],
          [0, 15],
          [18, 22],
          [-18, 36],
          [18, 50],
          [-18, 64],
          [18, 78],
          [-18, 92],
          [0, 99],
          [0, 120],
        ] as const),
      ],
      physics: { behaves: "spring", stiffness: 40 },
    },
    {
      ...{ id: "magnet", type: "rectangle", x: 180, y: 150 },
      ...{ width: 40, height: 140, fill: "#f1f3f5", thick: 2 },
      physics: {
        ...{ behaves: "moves", collides: false },
        ...{ mass: 2, magnet: 20_000 },
      },
    },
    wire("w1", [272, 300], [400, 300], [400, 250]),
    wire("w2", [400, 170], [400, 110], [530, 110], [530, 220]),
    wire("w3", [530, 280], [530, 400], [272, 400]),
    part(
      "coil",
      "rectangle",
      [130, 290, 140, 120],
      { is: "coil", turns: 400, ohms: 5 },
      COIL,
    ),
    part("switch", "rectangle", [380, 170, 40, 80], { is: "switch" }, COIL),
    part(
      "lamp",
      "ellipse",
      [500, 220, 60, 60],
      { is: "lamp", ohms: 5 },
      { fill: "#ffffff" },
    ),
    slider("turns", 40, "coil", "turns", "Sarım sayısı", {
      ...{ unit: "", min: 100, max: 2000, step: 100, value: 400 },
    }),
    graph(120, 230, "Bobinin gerilimi (V) – zaman (s)"),
    {
      ...{ id: "hint", type: "text", x: 620, y: 370, size: 16 },
      ...{
        text: "Anahtarı aç: mıknatısı\nfrenleyen kalmaz.",
        stroke: "#868e96",
      },
    },
  ],
};
