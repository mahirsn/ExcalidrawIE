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
const marksOf = ({ outline, magnetic, electric, inPage }: ZoneNow): Shape[] => {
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
  const arrows = [
    { field: electric, stroke: PLUS },
    { field: inPage, stroke: ACCENT },
  ].filter(({ field }) => Math.hypot(...field));
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = left + ((column + 0.5) * wide) / columns;
      const y = top + ((row + 0.5) * high) / rows;
      if (!isWithin([x, y], points)) {
        continue;
      }
      for (const { field, stroke } of arrows) {
        const strong = Math.hypot(...field);
        const [dx, dy] = field.map((part) => (part / strong) * 13);
        shapes.push({
          ...{ kind: "line", stroke, thick: 1.5, opacity: 45 },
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

const NORTH = "#e03131";
const SOUTH = "#4263eb";
/** as many needles as can be looked through, and painted in each frame */
const NEEDLES = 350;

type Covered = { x: number; y: number; width: number; height: number };

/** Needles in a grid that point as the field does: strong ones are darker. */
const needlesOf = (
  { magnets, magneticAt }: FieldsNow,
  [x, y, width, height]: Area,
  covered: readonly Covered[],
): Shape[] => {
  const apart = Math.max(36, Math.sqrt((width * height) / NEEDLES));
  const [columns, rows] = [width, height].map((long) =>
    Math.max(1, Math.floor(long / apart)),
  );
  const things = [...magnets.poles, ...magnets.wires].map(({ at }) =>
    inUnits(at),
  );
  const all: { at: XY; way: XY; strong: number }[] = [];
  for (let i = 0; i < columns * rows; i++) {
    const at: XY = [
      x + (((i % columns) + 0.5) * width) / columns,
      y + ((Math.floor(i / columns) + 0.5) * height) / rows,
    ];
    const [bx, by] = magneticAt([at[0] / METRE, at[1] / METRE]);
    const strong = Math.hypot(bx, by);
    const isFree =
      things.every((one) => Math.hypot(one[0] - at[0], one[1] - at[1]) > 22) &&
      !covered.some(
        (box) =>
          Math.abs(at[0] - box.x - box.width / 2) < box.width / 2 + 10 &&
          Math.abs(at[1] - box.y - box.height / 2) < box.height / 2 + 10,
      );
    if (strong && isFree) {
      all.push({ at, way: [bx / strong, by / strong], strong });
    }
  }
  const sorted = all.map(({ strong }) => strong).sort((a, b) => a - b);
  const much = sorted[Math.floor(sorted.length * 0.9)];
  return all.flatMap(({ at, way, strong }): Shape[] => {
    const look = {
      thick: 2,
      opacity: Math.round(12 + 58 * Math.min(1, strong / much) ** 0.5),
    };
    const tip = (by: number): XY => [at[0] + way[0] * by, at[1] + way[1] * by];
    return [
      { kind: "line", points: [at, tip(9)], stroke: NORTH, ...look },
      { kind: "line", points: [at, tip(-9)], stroke: SOUTH, ...look },
    ];
  });
};

/** Which end is north, and which way a current goes. */
const marksOfMagnets = ({ magnets: { poles, wires } }: FieldsNow): Shape[] => {
  const shapes: Shape[] = [];
  for (let i = 0; i < poles.length; i += 2) {
    const [a, b] = [inUnits(poles[i].at), inUnits(poles[i + 1].at)];
    const middle: XY = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const isSmall = Math.hypot(a[0] - b[0], a[1] - b[1]) < 70;
    for (const [at, strength] of [
      [a, poles[i].strength],
      [b, poles[i + 1].strength],
    ] as const) {
      const color = strength > 0 ? NORTH : SOUTH;
      if (isSmall) {
        shapes.push({
          ...{ kind: "line", points: [middle, at], stroke: color, thick: 5 },
        });
      } else {
        shapes.push(
          { ...{ kind: "circle", r: 11, fill: color }, x: at[0], y: at[1] },
          {
            ...{ kind: "text", text: strength > 0 ? "N" : "S", size: 14 },
            ...{ x: at[0], y: at[1], stroke: PAPER, align: "center" },
          },
        );
      }
    }
  }
  for (const { at, current } of wires) {
    const [x, y] = inUnits(at);
    const look = { stroke: "#e8590c", thick: 2 };
    if (current > 0) {
      shapes.push({ kind: "circle", x, y, r: 3.5, fill: look.stroke });
    } else {
      for (const lean of [-6, 6]) {
        shapes.push({
          ...{ kind: "line", ...look },
          points: [
            [x - 6, y - lean],
            [x + 6, y + lean],
          ],
        });
      }
    }
  }
  return shapes;
};

/** Keeps the lines as long as no charge has moved. */
export const createFieldDrawer = (covered: readonly Covered[] = []) => {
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
    const { poles, wires, coils = [] } = now.magnets;
    const hasMagnets = poles.length + wires.length + coils.length > 0;
    if (!charges.length && !now.zones.length && !hasMagnets) {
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
      ...(hasMagnets && wanted.fieldLines ? needlesOf(now, area, covered) : []),
      ...marksOfMagnets(now),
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
