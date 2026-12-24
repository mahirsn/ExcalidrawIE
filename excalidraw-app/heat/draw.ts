/** Warmth as a color over what was drawn, what is molten, and what is steam. */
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

export const drawHeat = (views: readonly HeatView[], air: number): Shape[] =>
  views.flatMap(({ is, box, state, fluid }): Shape[] => {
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
    const color =
      temperature < air ? COLD : temperature > GLOWS ? GLOWING : HOT;
    const over: Shape = {
      ...{ kind: "box", x, y, width, height, fill: color },
      opacity: Math.round(55 * tint(temperature, air)),
    };
    const solid = 1 - molten - steam;
    const shapes: Shape[] = [over];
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
