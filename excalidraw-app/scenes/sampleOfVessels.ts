/** A full vessel and an empty one, with a valve between them. */
import type { Sample, SampleThing } from "./samples";

const volume = (id: string, row: number, of: string): SampleThing => ({
  ...{ id, type: "rectangle", x: 590, y: 30 + row * 66, width: 270 },
  height: 60,
  control: {
    ...{ name: id, kind: "slider", label: `${row + 1}. kabın hacmi` },
    ...{ unit: "l", digits: 0, min: 1, max: 30, step: 1, value: 10 },
    bindings: [{ id: "b1", to: [{ of, property: "volume" }] }],
  },
});
const pressure = (id: string, row: number, of: string): SampleThing => ({
  ...{ id, type: "rectangle", x: 590, y: 220 + row * 42 },
  ...{ width: 270, height: 36 },
  control: {
    ...{ name: id, kind: "value", label: `${row + 1}. kap` },
    ...{ unit: "kPa", digits: 1 },
    bindings: [
      { id: "b1", way: "read", to: [{ of, property: "vesselPressure" }] },
    ],
  },
});

export const VESSELS: Sample = {
  name: { en: "Two vessels and a valve", tr: "Vanalı iki kap" },
  width: 890,
  height: 460,
  things: [
    {
      ...{ id: "one", type: "ellipse", x: 60, y: 60, width: 190 },
      ...{ height: 190, matter: { of: "air" } },
      vessel: { is: "vessel", volume: 10, pressure: 100 },
    },
    {
      ...{ id: "two", type: "ellipse", x: 360, y: 60, width: 190 },
      ...{ height: 190, vessel: { is: "vessel", volume: 10, pressure: 0 } },
    },
    {
      ...{ id: "pipe", type: "line", x: 250, y: 155, thick: 4 },
      points: [
        [0, 0],
        [110, 0],
      ],
      vessel: { is: "pipe" },
    },
    volume("V1", 0, "one"),
    volume("V2", 1, "two"),
    {
      ...{ id: "valve", type: "rectangle", x: 590, y: 162, width: 270 },
      height: 44,
      control: {
        ...{ name: "valve", kind: "toggle", label: "Vana", value: false },
        bindings: [{ id: "b1", to: [{ of: "pipe", property: "valve" }] }],
      },
    },
    pressure("P1", 0, "one"),
    pressure("P2", 1, "two"),
    {
      ...{ id: "graph", type: "rectangle", x: 60, y: 300 },
      ...{ width: 490, height: 140 },
      control: {
        ...{ kind: "graph", name: "graph", span: 15 },
        label: "Basınç (kPa) – zaman (s)",
        series: [
          {
            ...{ of: "one", property: "vesselPressure" },
            ...{ label: "1", color: "#1971c2" },
          },
          {
            ...{ of: "two", property: "vesselPressure" },
            ...{ label: "2", color: "#e8590c" },
          },
        ] as any,
      },
    },
  ],
};
