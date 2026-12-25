/** What is in a vessel, as many dots as it is dense, and the valves. */
import { isInside } from "../eraser/area";
import { INK } from "../scenes/shapes";

import { middleOf } from "./scene";

import type { Shape, XY } from "../scenes/shapes";
import type { VesselPlay } from "./scene";

/** dots for the air around us, and at the most */
const USUAL = 26;
const MOST = 110;
/** mol/l of it */
const DENSE = 0.0416;
const OPEN = "#2f9e44";
const SHUT = "#e03131";

const chance = (i: number, k: number) => {
  const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const written = (value: number) =>
  value >= 100 ? value.toFixed(0) : value.toFixed(1);

export const drawVessels = (
  { vessels, pipes }: ReturnType<VesselPlay["view"]>,
  time: number,
): Shape[] => [
  ...vessels.flatMap(({ outline, pressure, volume, moles, parts }): Shape[] => {
    const [xs, ys] = [0, 1].map((axis) => outline.map((point) => point[axis]));
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const [wide, high] = [Math.max(...xs) - left, Math.max(...ys) - top];
    const dense = volume > 0 ? moles / volume : 0;
    const count = Math.min(MOST, Math.round((USUAL * dense) / DENSE));
    const dots: Shape[] = [];
    // no two vessels alike
    const seed = Math.round(left + 3 * top);
    for (
      let i = 0, tried = seed;
      i < count && tried < seed + 6 * MOST;
      tried++
    ) {
      // the same ones stay when others go
      const spin = time * (1 + chance(tried, 3)) + 6.28 * chance(tried, 4);
      const at: XY = [
        left + wide * chance(tried, 1) + 5 * Math.cos(spin),
        top + high * chance(tried, 2) + 5 * Math.sin(1.3 * spin),
      ];
      if (!isInside(at, outline)) {
        continue;
      }
      let kind = chance(tried, 5);
      const { color } = parts.find(({ share }) => (kind -= share) <= 0) ?? {
        color: "#a5d8ff",
      };
      dots.push({
        ...{ kind: "circle", x: at[0], y: at[1], r: 3 },
        ...{ fill: color, stroke: "#868e96", thick: 0.75 },
      });
      i++;
    }
    const size = Math.min(20, wide / 6, high / 4);
    return size < 5
      ? dots
      : [
          ...dots,
          {
            ...{ kind: "text", x: left + wide / 2, y: top + high / 2 },
            text: `${written(pressure)} kPa`,
            ...{ size, align: "center", stroke: INK },
          },
        ];
  }),
  ...pipes.flatMap(({ path, open }): Shape[] => {
    const { at, way } = middleOf(path);
    const spot = (along: number, across: number): XY => [
      at[0] + way[0] * along - way[1] * across,
      at[1] + way[1] * along + way[0] * across,
    ];
    const stroke = open ? OPEN : SHUT;
    return [
      { kind: "circle", x: at[0], y: at[1], r: 17, fill: "#ffffff", thick: 0 },
      {
        ...{ kind: "line", stroke, thick: 2.5 },
        points: [
          ...[spot(-13, -8), spot(13, 8), spot(13, -8), spot(-13, 8)],
          spot(-13, -8),
        ],
      },
      // its handle lies along the pipe when it is open
      {
        ...{ kind: "line", stroke, thick: 2.5 },
        points: open
          ? [spot(-9, -14), spot(9, -14)]
          : [spot(0, 0), spot(0, -16)],
      },
    ];
  }),
];
