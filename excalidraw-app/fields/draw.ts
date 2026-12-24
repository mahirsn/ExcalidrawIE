/** Fields as they are drawn: lines of charges, and marks in a zone. */
import { isWithin } from "../physics/fluid";
import { ACCENT, PAPER } from "../scenes/shapes";

import { equalPotential, fieldLines, potentialAt } from "./electric";

import type { FieldsNow, ZoneNow } from "../physics/engine";
import type { Area } from "../scenes/bounds";
import type { Shape, XY } from "../scenes/shapes";

const METRE = 100;
const LINE = "#7048e8";
const EQUAL = "#0ca678";
const PLUS = "#e03131";
/** V, positive and negative */
const LEVELS = [1, 2, 5, 10, 20, 50, 100, 200, 500];
const HOW_MANY = 5;

const inUnits = ([x, y]: readonly [number, number]): XY => [
  x * METRE,
  y * METRE,
];

/** Marks in a grid: which way a field points, on or through the page. */
const marksOf = ({ outline, magnetic, electric }: ZoneNow): Shape[] => {
  const points = outline.map(inUnits);
  const [xs, ys] = [0, 1].map((i) => points.map((point) => point[i]));
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [wide, high] = [Math.max(...xs) - left, Math.max(...ys) - top];
  // a large zone has no more of them than can be looked through
  const apart = Math.max(48, Math.sqrt((wide * high) / 300));
  const [columns, rows] = [wide, high].map((long) =>
    Math.max(1, Math.floor(long / apart)),
  );
  const shapes: Shape[] = [];
  const strong = Math.hypot(...electric);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = left + ((column + 0.5) * wide) / columns;
      const y = top + ((row + 0.5) * high) / rows;
      if (!isWithin([x, y], points)) {
        continue;
      }
      if (strong) {
        const [dx, dy] = electric.map((part) => (part / strong) * 13);
        shapes.push({
          ...{ kind: "line", stroke: PLUS, thick: 1.5, opacity: 45 },
          ...{ arrow: true },
          points: [
            [x - dx, y - dy],
            [x + dx, y + dy],
          ],
        });
      }
      if (magnetic) {
        const look = { stroke: ACCENT, thick: 1.5, opacity: 45 };
        shapes.push({ kind: "circle", x, y, r: 6, ...look });
        if (magnetic > 0) {
          shapes.push({
            ...{ kind: "circle", x, y, r: 1.5, fill: ACCENT, opacity: 45 },
          });
        } else {
          for (const lean of [-4, 4]) {
            shapes.push({
              ...{ kind: "line", ...look },
              points: [
                [x - 4, y - lean],
                [x + 4, y + lean],
              ],
            });
          }
        }
      }
    }
  }
  return shapes;
};

export type Wanted = { fieldLines: boolean; potentials: boolean };

/** Keeps the lines as long as no charge has moved. */
export const createFieldDrawer = () => {
  let known = "";
  let lines: Shape[] = [];

  const linesOf = (
    { charges }: FieldsNow,
    [x, y, width, height]: Area,
    { fieldLines: hasLines, potentials }: Wanted,
  ) => {
    const region = {
      from: [x / METRE, y / METRE],
      to: [(x + width) / METRE, (y + height) / METRE],
    } as const;
    const long = Math.hypot(width, height) / METRE;
    const shapes: Shape[] = [];
    if (potentials) {
      const most = Math.max(...charges.map(({ charge }) => Math.abs(charge)));
      // round ones, about as they are two metres from the strongest
      const usual = Math.abs(
        potentialAt([{ at: [0, 0], charge: most }], [long / 6, 0]),
      );
      const ten = 10 ** Math.floor(Math.log10(usual / 5));
      const first = LEVELS.findIndex((level) => level * ten >= usual / 5);
      const levels = LEVELS.slice(first, first + HOW_MANY).flatMap((level) => [
        level * ten,
        -level * ten,
      ]);
      for (const piece of equalPotential(
        charges,
        region,
        [0, ...levels],
        Math.max(0.08, long / 100),
      )) {
        shapes.push({
          ...{ kind: "line", stroke: EQUAL, thick: 1.5, opacity: 60 },
          points: [inUnits(piece.from), inUnits(piece.to)],
        });
      }
    }
    if (hasLines) {
      for (const line of fieldLines(
        charges,
        region,
        Math.max(0.05, long / 150),
      )) {
        const points = line.map(inUnits);
        const look = { stroke: LINE, thick: 1.5, opacity: 75 };
        shapes.push({ kind: "line", points, ...look });
        // one arrow, where it is still seen
        const i = Math.min(12, points.length >> 1);
        if (i > 0 && points.length > 4) {
          shapes.push({
            ...{ kind: "line", ...look, arrow: true },
            points: [points[i - 1], points[i]],
          });
        }
      }
    }
    return shapes;
  };

  return (now: FieldsNow, area: Area, wanted: Wanted): Shape[] => {
    const charges = now.charges.filter(({ charge }) => charge);
    if (!charges.length && !now.zones.length) {
      return [];
    }
    const isAsked = wanted.fieldLines || wanted.potentials;
    if (isAsked && charges.length) {
      const key = JSON.stringify([
        ...charges.map(({ at, charge }) => [
          Math.round(at[0] * 200),
          Math.round(at[1] * 200),
          charge,
        ]),
        ...[area, wanted],
      ]);
      if (key !== known) {
        known = key;
        lines = linesOf({ ...now, charges }, area, wanted);
      }
    }
    return [
      ...now.zones.flatMap(marksOf),
      ...(isAsked && charges.length ? lines : []),
      // which kind each is
      ...(isAsked || now.zones.length
        ? charges.flatMap(({ at, charge }): Shape[] => {
            const [x, y] = inUnits(at);
            const fill = charge > 0 ? PLUS : ACCENT;
            return [
              { kind: "circle", x, y, r: 9, fill },
              {
                ...{ kind: "text", x, y, text: charge > 0 ? "+" : "−" },
                ...{ size: 16, stroke: PAPER, align: "center" },
              },
            ];
          })
        : []),
    ];
  };
};
