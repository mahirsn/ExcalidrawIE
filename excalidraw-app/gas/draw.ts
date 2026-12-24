/** Discs of a gas, and the side of its box that was pushed in. */
import { INK } from "../scenes/shapes";

import type { Shape } from "../scenes/shapes";
import type { GasView } from "./scene";

export const drawGas = (views: readonly GasView[]): Shape[] =>
  views.flatMap(({ box: [left, top, right, bottom], drawn, discs }) => [
    ...(drawn - right > 1
      ? [
          {
            ...{ kind: "box" as const, x: right, y: top },
            ...{ width: drawn - right, height: bottom - top },
            ...{ fill: "#ced4da", opacity: 60, thick: 0 },
          },
          {
            ...{ kind: "line" as const, stroke: INK, thick: 5 },
            points: [
              [right, top],
              [right, bottom],
            ] as const,
          },
        ]
      : []),
    ...discs
      .filter(({ x }) => x >= left)
      .map(({ x, y, radius, color }) => ({
        ...{ kind: "circle" as const, x, y, r: radius, fill: color, thick: 0 },
      })),
  ]);
