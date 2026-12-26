/** Warmth as a color over what was drawn, what is molten, and what is steam. */
import { PAPER } from "../scenes/shapes";

import type { Shape } from "../scenes/shapes";
import type { HeatView } from "./scene";

const COLD = "#4dabf7";
const HOT = "#fa5252";
const GLOWING = "#fd7e14";
/** K at which something is seen to glow */
const GLOWS = 800;
/** K that a thermometer shows from its lower to its upper end */
const SCALE = [253.15, 393.15] as const;

/** How far from the warmth of the air, 0 to 1, for the eye only. */
const tint = (temperature: number, air: number) =>
  temperature < air
    ? Math.min(1, (air - temperature) / 60)
    : Math.min(1, (temperature - air) / 200);

/** 0 to 1, always the same for one of them. */
const chance = (i: number, k: number) => {
  const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** kg/s that are seen as so many wisps */
const WISP = 0.00004;
const MOST_WISPS = 14;

/** The color it has by its warmth, and how much of that, 0 to 100. */
export const tintOf = (temperature: number, air: number) => ({
  color: temperature < air ? COLD : temperature > GLOWS ? GLOWING : HOT,
  opacity: Math.round(55 * tint(temperature, air)),
});

export const drawHeat = (
  views: readonly HeatView[],
  air: number,
  /** s, by which what rises has its place */
  time = 0,
): Shape[] =>
  views.flatMap((view): Shape[] => {
    const { is, box, state, fluid, left, flow, rises, wet } = view;
    const [x, y, right, bottom] = box;
    const [width, height] = [right - x, bottom - y];
    const { temperature, molten, steam } = state;
    if (is === "thermometer") {
      const share = (temperature - SCALE[0]) / (SCALE[1] - SCALE[0]);
      const high = Math.min(1, Math.max(0.04, share)) * (height - 6);
      const wide = Math.max(3, width / 3);
      return [
        {
          ...{ kind: "box", x: x + (width - wide) / 2, y: bottom - 3 - high },
          ...{ width: wide, height: high, fill: HOT, round: true },
        },
      ];
    }
    if (view.flows) {
      // it is tinted where it is
      return [];
    }
    const { color, opacity } = tintOf(temperature, air);
    const over: Shape = {
      ...{ kind: "box", x, y, width, height, fill: color },
      opacity,
    };
    const solid = 1 - molten - steam;
    const shapes: Shape[] = [over];
    if (left < 0.999) {
      // as much of it is there still
      const low = (1 - left) * height;
      shapes.push(
        { ...{ kind: "box", x, y, width, height: low, fill: PAPER } },
        {
          ...{ kind: "line", stroke: "#1971c2", thick: 1.5 },
          points: [
            [x, y + low],
            [right, y + low],
          ],
        },
      );
    }
    if (flow > WISP / 10) {
      // steam is invisible: these only show where it goes
      const count = Math.min(MOST_WISPS, 2 + Math.ceil(flow / WISP));
      const long = rises + (1 - left) * height;
      for (let i = 0; i < count; i++) {
        const up = (chance(i, 0) + time * 0.45) % 1;
        const along = chance(i, 1);
        const sway = Math.sin(time * 2 + i * 2.4) * 5;
        shapes.push({
          ...{ kind: "circle", x: x + 10 + along * (width - 20) + sway },
          ...{ y: y + (1 - left) * height - up * long, r: 3 + 4 * up },
          ...{ fill: "#a5d8ff", opacity: Math.round(60 * (1 - up)) + 8 },
        });
      }
      for (let i = 0; i < 8; i++) {
        const up = (chance(i, 2) + time * 0.8) % 1;
        const along = chance(i, 3);
        shapes.push({
          ...{ kind: "circle", x: x + 8 + along * (width - 16) },
          y: bottom - 6 - up * Math.max(0, height * left - 12),
          ...{ r: 2.5 + (i % 3) * 1.5 },
          ...{ stroke: "#1971c2", fill: PAPER, thick: 1.5, opacity: 80 },
        });
      }
    }
    if (wet > 1e-6) {
      // drops hang on it, the larger the more there is
      const size = Math.min(6, 1.5 + Math.cbrt(wet * 1000) * 1.6);
      const count = Math.max(3, Math.floor(width / 26));
      for (let i = 0; i < count; i++) {
        shapes.push({
          ...{ kind: "circle", x: x + ((i + 0.5) * width) / count },
          ...{ y: bottom + size * 0.6, r: size * (0.75 + 0.25 * (i % 2)) },
          ...{ fill: "#74c0fc", stroke: "#1971c2", thick: 1, opacity: 90 },
        });
      }
    }
    if (fluid && solid > 0) {
      // what is still ice floats, as much of it as there is
      const side = Math.sqrt(solid);
      shapes.push({
        ...{ kind: "box", x: x + (width * (1 - side)) / 2, y: y + 2 },
        ...{ width: width * side, height: (height - 4) * side, round: true },
        ...{ fill: "#e7f5ff", stroke: COLD, thick: 1.5, opacity: 85 },
      });
    }
    if (steam > 0 && steam < 1) {
      // bubbles, more of them the more of it is steam; they rise as it boils
      const count = 4 + Math.round(steam * 14);
      for (let i = 0; i < count; i++) {
        const up = (i * 0.618 + steam * 40) % 1;
        const along = (i * 0.382 + 0.1) % 1;
        shapes.push({
          ...{ kind: "circle", x: x + 8 + along * (width - 16) },
          ...{ y: bottom - 6 - up * (height - 12), r: 2.5 + (i % 3) * 1.5 },
          ...{ stroke: "#1971c2", fill: "#ffffff", thick: 1.5, opacity: 80 },
        });
      }
    }
    return shapes;
  });
