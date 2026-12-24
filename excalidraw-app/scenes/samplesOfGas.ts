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
    dial("room", [590, 30], "box", "room", "Kabın eni", {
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
