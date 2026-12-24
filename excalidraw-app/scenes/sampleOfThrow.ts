/** A ball is thrown: axes tell where it is, and a table where it was. */
import type { Sample } from "./samples";

export const THROW: Sample = {
  name: { en: "A throw, measured", tr: "Atılan topun ölçümü" },
  width: 1000,
  height: 460,
  scene: { trails: true },
  things: [
    {
      ...{ id: "floor", type: "line", x: 30, y: 420, thick: 3 },
      points: [
        [0, 0],
        [560, 0],
      ],
      stroke: "#adb5bd",
      physics: { behaves: "stays", bounce: 0, friction: 1 },
    },
    {
      ...{ id: "ball", type: "ellipse", x: 45, y: 380, width: 30, height: 30 },
      ...{ fill: "#ffc9c9", stroke: "#e03131", thick: 2 },
      physics: { speedX: 4, speedY: 7, mass: 0.5, bounce: 0 },
    },
    {
      ...{ id: "axes", type: "rectangle", x: 46, y: 67 },
      ...{ width: 528, height: 342 },
      control: { name: "axes", kind: "axes", value: "14,328 @ball" },
    },
    {
      ...{ id: "table", type: "rectangle", x: 620, y: 40 },
      ...{ width: 350, height: 300 },
      control: {
        ...{ name: "table", kind: "table", label: "Topun yeri ve hızı" },
        ...{ step: 0.1, digits: 2 },
        series: [
          { of: "ball", property: "awayX", label: "x (m)", color: "#1971c2" },
          { of: "ball", property: "awayY", label: "y (m)", color: "#2f9e44" },
          { of: "ball", property: "speed", label: "v (m/s)", color: "#e03131" },
        ],
      },
    },
    {
      ...{ id: "v", type: "rectangle", x: 620, y: 360, width: 350, height: 60 },
      control: {
        ...{ name: "v", kind: "slider", label: "Başlangıç hızı", unit: "m/s" },
        ...{ min: 1, max: 8, step: 0.1, value: 8 },
        bindings: [{ id: "b1", to: [{ of: "ball", property: "startSpeed" }] }],
      },
    },
  ],
};
