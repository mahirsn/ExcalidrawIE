/** Ice that is heated until it is steam, and hot metal in cold water. */
import type { Sample, SampleThing } from "./samples";

const dial = (
  id: string,
  row: number,
  [of, property]: readonly [string, string],
  name: string,
  range: Record<string, unknown>,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 590, y: 30 + row * 70, width: 270 },
  height: 60,
  control: {
    ...{ name: id, kind: "slider", label: name, digits: 0, ...range },
    bindings: [{ id: "b1", to: [{ of, property }] }],
  },
});
const value = (
  id: string,
  y: number,
  [of, property]: readonly [string, string],
  name: string,
  unit: string,
  digits = 0,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 590, y, width: 270, height: 36 },
  control: {
    ...{ name: id, kind: "value", label: name, unit, digits },
    bindings: [{ id: "b1", way: "read", to: [{ of, property }] }],
  },
});
const graph = (
  [x, y, width, height]: readonly number[],
  span: number,
  series: readonly Record<string, string>[],
): SampleThing => ({
  ...{ id: "graph", type: "rectangle", x, y, width, height },
  control: {
    ...{ kind: "graph", name: "graph", span },
    label: "Sıcaklık (°C) – zaman (s)",
    series: series as any,
  },
});

export const BOILING: Sample = {
  name: { en: "From ice to steam", tr: "Buzdan buhara" },
  width: 890,
  height: 460,
  things: [
    {
      ...{ id: "water", type: "rectangle", x: 60, y: 50, width: 240 },
      ...{ height: 190, fill: "#a5d8ff" },
      heat: { is: "body", weight: 0.02, warmth: 253.15 },
    },
    {
      ...{ id: "heater", type: "rectangle", x: 60, y: 243, width: 240 },
      ...{ height: 32, fill: "#ff8787" },
      heat: { is: "heater", watts: 1500 },
    },
    {
      ...{ id: "gauge", type: "rectangle", x: 262, y: 30, width: 18 },
      ...{ height: 170, fill: "#ffffff" },
      heat: { is: "thermometer" },
    },
    dial("P", 0, ["heater", "heatPower"], "Isıtıcı gücü", {
      ...{ unit: "W", min: -500, max: 3000, step: 100, value: 1500 },
    }),
    dial("m", 1, ["water", "weight"], "Suyun kütlesi", {
      ...{ unit: "kg", min: 0.01, max: 0.1, step: 0.01, value: 0.02 },
      digits: 2,
    }),
    value("T", 180, ["gauge", "celsius"], "Sıcaklık", "°C"),
    value("melted", 224, ["water", "molten"], "Erime oranı", "%"),
    value("steamed", 268, ["water", "steam"], "Buhar oranı", "%"),
    graph([60, 300, 500, 140], 50, [
      { of: "water", property: "celsius", label: "T", color: "#e03131" },
    ]),
  ],
};

export const STEAM: Sample = {
  name: { en: "Steam on a cold lid", tr: "Buhar ve yoğuşma" },
  width: 890,
  height: 460,
  things: [
    {
      ...{ id: "lid", type: "rectangle", x: 60, y: 40, width: 240 },
      ...{ height: 26, fill: "#ffd8a8" },
      heat: { is: "body", substance: "copper", weight: 1, warmth: 283.15 },
    },
    {
      ...{ id: "water", type: "rectangle", x: 60, y: 140, width: 240 },
      ...{ height: 100, fill: "#a5d8ff" },
      heat: { is: "body", weight: 0.1, warmth: 353.15, steams: 1 },
    },
    {
      ...{ id: "heater", type: "rectangle", x: 60, y: 243, width: 240 },
      ...{ height: 32, fill: "#ff8787" },
      heat: { is: "heater", watts: 1500 },
    },
    dial("P", 0, ["heater", "heatPower"], "Isıtıcı gücü", {
      ...{ unit: "W", min: 0, max: 3000, step: 100, value: 1500 },
    }),
    dial("M", 1, ["lid", "weight"], "Kapağın kütlesi", {
      ...{ unit: "kg", min: 0.2, max: 5, step: 0.1, value: 1, digits: 1 },
    }),
    value("T", 180, ["water", "celsius"], "Su", "°C"),
    value("Tl", 224, ["lid", "celsius"], "Kapak", "°C"),
    value("left", 268, ["water", "remains"], "Kalan su kütlesi", "g", 1),
    value("gone", 312, ["water", "gaveOff"], "Çıkan buhar", "g", 1),
    value("wet", 356, ["lid", "condensed"], "Yoğuşan", "g", 1),
    graph([60, 300, 500, 140], 60, [
      { of: "water", property: "celsius", label: "H₂O", color: "#1971c2" },
      { of: "lid", property: "celsius", label: "Cu", color: "#e8590c" },
    ]),
  ],
};

export const MIXING: Sample = {
  name: { en: "Hot metal in water", tr: "Suda soğuyan metal" },
  width: 890,
  height: 460,
  things: [
    {
      ...{ id: "water", type: "rectangle", x: 60, y: 50, width: 380 },
      ...{ height: 220, fill: "#a5d8ff" },
      heat: { is: "body", weight: 0.3, warmth: 293.15 },
    },
    {
      ...{ id: "copper", type: "rectangle", x: 190, y: 160, width: 120 },
      ...{ height: 90, fill: "#ffd8a8" },
      heat: {
        ...{ is: "body", substance: "copper", weight: 0.5, warmth: 473.15 },
      },
    },
    dial("Tc", 0, ["copper", "startCelsius"], "Bakırın sıcaklığı", {
      ...{ unit: "°C", min: 0, max: 600, step: 10, value: 200 },
    }),
    dial("mc", 1, ["copper", "weight"], "Bakırın kütlesi", {
      ...{ unit: "kg", min: 0.1, max: 2, step: 0.1, value: 0.5, digits: 1 },
    }),
    dial("mw", 2, ["water", "weight"], "Suyun kütlesi", {
      ...{ unit: "kg", min: 0.1, max: 2, step: 0.1, value: 0.3, digits: 1 },
    }),
    value("copperNow", 250, ["copper", "celsius"], "Bakır", "°C", 1),
    value("waterNow", 294, ["water", "celsius"], "Su", "°C", 1),
    graph([60, 300, 500, 140], 10, [
      { of: "copper", property: "celsius", label: "Cu", color: "#e8590c" },
      { of: "water", property: "celsius", label: "H₂O", color: "#1971c2" },
    ]),
  ],
};
