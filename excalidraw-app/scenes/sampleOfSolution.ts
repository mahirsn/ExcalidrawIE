/** More saltpetre than cold water takes: heat it, stir it, cool it again. */
import type { Sample, SampleThing } from "./samples";

const dial = (
  id: string,
  row: number,
  [of, property]: readonly [string, string],
  name: string,
  range: Record<string, unknown>,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 590, y: 30 + row * 66, width: 270 },
  height: 60,
  control: {
    ...{ name: id, kind: "slider", label: name, digits: 0, ...range },
    bindings: [{ id: "b1", to: [{ of, property }] }],
  },
});
const value = (
  id: string,
  row: number,
  [of, property]: readonly [string, string],
  name: string,
  unit: string,
  digits = 1,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 590, y: 236 + row * 42 },
  ...{ width: 270, height: 36 },
  control: {
    ...{ name: id, kind: "value", label: name, unit, digits },
    bindings: [{ id: "b1", way: "read", to: [{ of, property }] }],
  },
});

export const SATURATION: Sample = {
  name: { en: "A saturated solution", tr: "Doygun çözelti" },
  width: 890,
  height: 460,
  things: [
    {
      ...{ id: "water", type: "rectangle", x: 60, y: 50, width: 340 },
      ...{ height: 190, fill: "#a5d8ff" },
      matter: { of: "water" },
      heat: { is: "body", weight: 0.2, warmth: 293.15 },
    },
    {
      ...{ id: "salt", type: "rectangle", x: 200, y: 80, width: 60 },
      ...{ height: 30, fill: "#f1f3f5" },
      ...{ matter: { of: "saltpetre" }, physics: { mass: 0.12 } },
    },
    {
      ...{ id: "heater", type: "rectangle", x: 60, y: 243, width: 340 },
      ...{ height: 32, fill: "#ff8787" },
      heat: { is: "heater", watts: 0 },
    },
    {
      ...{ id: "gauge", type: "rectangle", x: 366, y: 24, width: 18 },
      ...{ height: 170, fill: "#ffffff" },
      heat: { is: "thermometer" },
    },
    dial("P", 0, ["heater", "heatPower"], "Isıtıcı gücü", {
      ...{ unit: "W", min: -1500, max: 1500, step: 100, value: 0 },
    }),
    dial("v", 1, ["water", "stirring"], "Karıştırma", {
      ...{ unit: "m/s", min: 0, max: 1, step: 0.05, value: 0.3, digits: 2 },
    }),
    dial("n", 2, ["salt", "dose"], "Potasyum nitrat", {
      ...{ unit: "kg", min: 0, max: 0.3, step: 0.01, value: 0.12, digits: 2 },
    }),
    value("T", 0, ["gauge", "celsius"], "Sıcaklık", "°C"),
    value("c", 1, ["salt", "concentration"], "Derişim", "g/100 g"),
    value("s", 2, ["salt", "solubility"], "Çözünürlük", "g/100 g"),
    value("b", 3, ["salt", "sediment"], "Çökelti", "kg", 3),
    {
      ...{ id: "graph", type: "rectangle", x: 60, y: 300 },
      ...{ width: 500, height: 140 },
      control: {
        ...{ kind: "graph", name: "graph", span: 60 },
        label: "g/100 g su – zaman (s)",
        series: [
          {
            ...{ of: "salt", property: "concentration" },
            ...{ label: "Derişim", color: "#1971c2" },
          },
          {
            ...{ of: "salt", property: "solubility" },
            ...{ label: "Çözünürlük", color: "#e03131" },
          },
        ] as any,
      },
    },
  ],
};
