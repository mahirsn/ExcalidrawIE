/** Water seen from above: what waves do behind slits isn't told to them. */
import type { Sample, SampleThing } from "./samples";

const WALL = "#343a40";
const wall = (
  id: string,
  from: number,
  to: number,
  more: Partial<SampleThing> = {},
): SampleThing => ({
  ...{ id, type: "line", x: 250, y: from, stroke: WALL, thick: 4 },
  points: [
    [0, 0],
    [0, to - from],
  ],
  wave: { is: "barrier" },
  ...more,
});
const control = (
  id: string,
  y: number,
  height: number,
  more: NonNullable<SampleThing["control"]>,
): SampleThing => ({
  ...{ id, type: "rectangle", x: 890, y, width: 250, height },
  control: { name: id, ...more },
});

export const SLITS: Sample = {
  name: { en: "Waves behind slits", tr: "Tek ve çift yarıkta dalga" },
  width: 1160,
  height: 540,
  things: [
    {
      ...{ id: "water", type: "rectangle", x: 30, y: 30 },
      ...{ width: 840, height: 480, stroke: "#1971c2", fill: "#a5d8ff" },
      wave: { is: "tank", speed: 2 },
    },
    {
      ...{ id: "from", type: "line", x: 100, y: 30 },
      ...{ stroke: "#e8590c", thick: 4 },
      points: [
        [0, 0],
        [0, 480],
      ],
      wave: { is: "source", frequency: 4 },
    },
    wall("top", 30, 195),
    wall("middle", 235, 305),
    wall("bottom", 345, 510),
    wall("plug", 305, 345),
    {
      ...{ id: "gauge", type: "ellipse", x: 690, y: 260 },
      ...{ width: 20, height: 20, stroke: "#2f9e44", fill: "#b2f2bb" },
      wave: { is: "probe" },
    },
    control("f", 24, 60, {
      ...{ kind: "slider", label: "Frekans", unit: "Hz" },
      ...{ min: 2, max: 6, step: 0.1, value: 4, digits: 1 },
      bindings: [{ id: "b1", to: [{ of: "from", property: "waveFrequency" }] }],
    }),
    control("closed", 90, 44, {
      ...{ kind: "toggle", label: "İkinci yarığı kapat", value: false },
      bindings: [{ id: "b1", to: [{ of: "plug", property: "visible" }] }],
    }),
    control("wavelength", 300, 36, {
      ...{ kind: "value", label: "Dalga boyu", unit: "cm", digits: 1 },
      bindings: [
        {
          ...{ id: "b1", way: "read" },
          to: [{ of: "from", property: "waterWavelength" }],
        },
      ],
    }),
    control("height", 340, 36, {
      ...{ kind: "value", label: "Ölçüm genliği", digits: 2 },
      bindings: [
        {
          ...{ id: "b1", way: "read" },
          to: [{ of: "gauge", property: "waveHeight" }],
        },
      ],
    }),
    {
      ...{ id: "hint", type: "text", x: 890, y: 410, size: 16 },
      ...{ stroke: "#868e96", text: "Oynat, sonra yeşil\nölçeri sürükle." },
    },
  ],
  onPage: { water: { width: 704 } },
};
