/** A gas under a piston, and two gases with a wall between them. */
import type { Sample, SampleThing } from "./samples";

const dial = (
  id: string,
  [x, y]: readonly [number, number],
  of: string,
  property: string,
  name: string,
  range: Record<string, unknown>,
): SampleThing => ({
  ...{ id, type: "rectangle", x, y, width: 270, height: 60 },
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
): SampleThing => ({
  ...{ id, type: "rectangle", x, y, width: 270, height: 36 },
  control: {
    ...{ name: id, kind: "value", label: name, unit, digits: 0 },
    bindings: [{ id: "b1", way: "read", to: [{ of, property }] }],
  },
});
const box = (width: number, height: number): SampleThing => ({
  ...{ id: "box", type: "rectangle", x: 30, y: 30, width, height },
  ...{ thick: 4, gas: { is: "box" } },
});

export const PISTON: Sample = {
  name: { en: "A gas under a piston", tr: "Pistonlu gaz kabı" },
  width: 900,
  height: 400,
  things: [
    box(520, 340),
    {
      ...{ id: "gas", type: "rectangle", x: 50, y: 50, width: 480 },
      ...{ height: 300, stroke: "#1971c2", dashed: true },
      gas: { is: "gas", count: 120, radius: 3 },
    },
    dial("room", [590, 30], "box", "room", "Kap genişliği", {
      ...{ unit: "", min: 0.2, max: 1, step: 0.01, value: 1, digits: 2 },
    }),
    dial("sides", [590, 100], "box", "sides", "Çeper (0: yalıtık)", {
      ...{ unit: "K", min: 0, max: 1000, step: 50, value: 0 },
    }),
    dial("N", [590, 170], "gas", "count", "Tanecik sayısı", {
      ...{ min: 10, max: 300, step: 10, value: 120 },
    }),
    value("T", [590, 246], "box", "warmth", "Sıcaklık", "K"),
    value("P", [590, 290], "box", "pressure", "Basınç", "kPa"),
    value("PV", [590, 334], "box", "idealPressure", "N·k·T/V", "kPa"),
  ],
};

export const DIFFUSION: Sample = {
  name: { en: "Two gases mix", tr: "İki gazın karışması" },
  width: 900,
  height: 400,
  things: [
    box(520, 340),
    {
      ...{ id: "hot", type: "rectangle", x: 40, y: 40, width: 240 },
      ...{ height: 320, stroke: "#e03131", dashed: true },
      gas: { is: "gas", count: 100, temperature: 600 },
    },
    {
      ...{ id: "cold", type: "rectangle", x: 300, y: 40, width: 240 },
      ...{ height: 320, stroke: "#1971c2", dashed: true },
      gas: { is: "gas", count: 100, temperature: 150 },
    },
    {
      ...{ id: "wall", type: "line", x: 290, y: 30, thick: 4 },
      points: [
        [0, 0],
        [0, 340],
      ],
      gas: { is: "wall" },
    },
    {
      ...{ id: "left", type: "rectangle", x: 30, y: 30, width: 260 },
      ...{ height: 340, stroke: "transparent", gas: { is: "meter" } },
    },
    {
      ...{ id: "right", type: "rectangle", x: 290, y: 30, width: 260 },
      ...{ height: 340, stroke: "transparent", gas: { is: "meter" } },
    },
    {
      ...{ id: "hint", type: "text", x: 590, y: 40, size: 16 },
      ...{ text: "Ortadaki bölmeye dokun: açılır.", stroke: "#868e96" },
    },
    value("Tl", [590, 90], "left", "warmth", "Soldaki sıcaklık", "K"),
    value("Tr", [590, 134], "right", "warmth", "Sağdaki sıcaklık", "K"),
    value("Nl", [590, 178], "left", "inside", "Soldaki tanecik", ""),
  ],
};

// ---- two chambers and a channel ----

const [HALF, WIDE, HIGH, LEVEL] = [16, 115, 120, 190];
const chamber = (
  id: string,
  middle: number,
  /** where the channel is: 0 to the right, π to the left */
  side: number,
  mass: number,
  stroke: string,
): SampleThing => {
  const gap = Math.asin(HALF / HIGH);
  const points = Array.from({ length: 49 }, (_, i) => {
    const at = side + gap + ((2 * Math.PI - 2 * gap) * i) / 48;
    return [WIDE * Math.cos(at), HIGH * Math.sin(at)] as const;
  });
  const [x, y] = points[0];
  return {
    ...{ id, type: "line", x: middle + x, y: LEVEL + y, stroke, thick: 4 },
    points: points.map(([a, b]) => [a - x, b - y]),
    gas: { is: "chamber", mass, count: 120, radius: 3 },
  };
};
const upright = (id: string, x: number): SampleThing => ({
  ...{ id, type: "line", x, y: LEVEL - HALF, stroke: "#868e96", thick: 4 },
  points: [
    [0, 0],
    [0, 2 * HALF],
  ],
  gas: { is: "wall" },
});
const [LEFT, RIGHT] = [150, 430];
const END = WIDE * Math.cos(Math.asin(HALF / HIGH));
const name = (id: string, x: number, text: string): SampleThing => ({
  ...{ id, type: "text", x, y: 36, text, size: 24 },
});

export const CHAMBERS: Sample = {
  name: { en: "Two chambers and a channel", tr: "İki hazne ve kanal" },
  width: 900,
  height: 400,
  things: [
    chamber("hydrogen", LEFT, 0, 2, "#e03131"),
    chamber("oxygen", RIGHT, Math.PI, 32, "#1971c2"),
    ...[-HALF, HALF].map(
      (y): SampleThing => ({
        ...{ id: `side${y}`, type: "line", x: LEFT + END, y: LEVEL + y },
        thick: 4,
        points: [
          [0, 0],
          [RIGHT - LEFT - 2 * END, 0],
        ],
      }),
    ),
    upright("gate1", LEFT + END + 4),
    upright("gate2", RIGHT - END - 4),
    name("name1", LEFT - 14, "H₂"),
    name("name2", RIGHT - 14, "O₂"),
    {
      ...{ id: "hint", type: "text", x: 590, y: 40, size: 16 },
      text: "Kanalın iki ucuna dokun: açılır.",
      stroke: "#868e96",
    },
    value("x1", [590, 80], "hydrogen", "moleFraction", "Sol: H₂ kesri", "%"),
    value("x2", [590, 124], "oxygen", "moleFraction", "Sağ: O₂ kesri", "%"),
    value("p1", [590, 180], "hydrogen", "pressure", "Sol basınç", "kPa"),
    value("p2", [590, 224], "oxygen", "pressure", "Sağ basınç", "kPa"),
    dial("N1", [590, 280], "hydrogen", "count", "H₂ tanecikleri", {
      ...{ min: 20, max: 300, step: 10, value: 120 },
    }),
  ],
};
