/**
 * Tools to measure with: a ruler has two ends and a protractor a corner and
 * two arms; axes have an origin, and a point whose place they tell. Hands put
 * them anywhere in the scene. An end that is put on the
 * middle of a body stays on it. Where they are is the value of the control:
 * places in units from the corner of its box, or things, as in "20,30 @ball".
 */
import { FAINT, INK, PAPER, widthOf } from "./shapes";

import type { Box, Shape, XY } from "./shapes";

export const TOOLS = ["ruler", "protractor", "axes"] as const;
export type Tool = typeof TOOLS[number];
export const isTool = (kind: string): kind is Tool =>
  (TOOLS as readonly string[]).includes(kind);

/** units for each metre */
const METRE = 100;
const PLACE = /^-?\d{1,6}(\.\d+)?,-?\d{1,6}(\.\d+)?$/;
const THING = /^@[\w-]{1,60}$/;

/** what an end is: a place, or the id of what it is on */
export type End = XY | string;

const usualEnds = (kind: Tool, { width, height }: Omit<Box, "x" | "y">) => {
  const low = height - 14;
  return kind === "axes"
    ? [[14, low] as const, [0.6 * width, 0.4 * height] as const]
    : kind === "ruler"
    ? [[14, low] as const, [width - 14, low] as const]
    : [
        [14, low] as const,
        [width - 14, low] as const,
        [14 + 0.7 * (height - 28), 14] as const,
      ];
};

const read = (kind: Tool, value: unknown): End[] | null => {
  const parts = typeof value === "string" ? value.split(" ") : [];
  return parts.length === (kind === "protractor" ? 3 : 2) &&
    parts.every((part) => PLACE.test(part) || THING.test(part))
    ? parts.map((part) => {
        if (part.startsWith("@")) {
          return part.slice(1);
        }
        const [x, y] = part.split(",").map(Number);
        return [x, y] as const;
      })
    : null;
};
export const isToolValue = (kind: Tool, value: unknown) => !!read(kind, value);

/** Where the ends are on the canvas, and on what. */
export const endsOfTool = (
  kind: Tool,
  value: unknown,
  box: Box,
  middleOf: (id: string) => XY | null = () => null,
): { at: XY; on: string | null }[] => {
  const usual = usualEnds(kind, box);
  return (read(kind, value) ?? usual).map((end, i) => {
    const on = typeof end === "string" ? end : null;
    const middle = on && middleOf(on);
    const [x, y] = typeof end === "string" ? usual[i] : end;
    return middle ? { at: middle, on } : { at: [box.x + x, box.y + y], on };
  });
};

export const writeEnds = (
  ends: readonly { at: XY; on: string | null }[],
  box: Box,
) =>
  ends
    .map(({ at: [x, y], on }) =>
      on
        ? `@${on}`
        : `${Number((x - box.x).toFixed(1))},${Number((y - box.y).toFixed(1))}`,
    )
    .join(" ");

/** Metres from an origin to the right and up. */
export const placeOf = ([from, to]: readonly { at: XY }[]) =>
  [(to.at[0] - from.at[0]) / METRE, (from.at[1] - to.at[1]) / METRE] as const;

/** Metres between the ends, or the degrees between the arms: 0 to 180. */
export const measureOf = (kind: Tool, ends: readonly { at: XY }[]) => {
  const [[ax, ay], [bx, by], [cx, cy] = [0, 0]] = ends.map(({ at }) => at);
  if (kind !== "protractor") {
    return Math.hypot(bx - ax, by - ay) / METRE;
  }
  const [ux, uy, vx, vy] = [bx - ax, by - ay, cx - ax, cy - ay];
  const turn = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  return Math.abs((turn * 180) / Math.PI);
};

export const drawTool = (
  kind: Tool,
  ends: readonly { at: XY; on: string | null }[],
  said: string,
  color: string,
  /** how large axes are */
  { width, height }: Omit<Box, "x" | "y">,
): Shape[] => {
  const shapes: Shape[] = [];
  const line = (points: XY[], stroke: string, thick: number) =>
    shapes.push({ kind: "line", points, stroke, thick });
  const [a, b, c] = ends.map(({ at }) => at);
  let words: XY;
  if (kind === "axes") {
    const [right, up] = [width - 28, height - 28];
    const arrow = (to: XY) =>
      shapes.push({
        ...{ kind: "line", points: [a, to], stroke: INK, thick: 2 },
        arrow: true,
      });
    arrow([a[0] + right + 10, a[1]]);
    arrow([a[0], a[1] - up - 10]);
    const mark = (text: string, [x, y]: XY) =>
      shapes.push({
        ...{ kind: "text", x, y, text, size: 11, stroke: INK },
        align: "center",
      });
    for (const [long, isAcross] of [
      [right, true],
      [up, false],
    ] as const) {
      const step = long > 2500 ? 5 * METRE : METRE / 2;
      for (let far = step; far <= long + 1e-6; far += step) {
        const at: XY = isAcross ? [a[0] + far, a[1]] : [a[0], a[1] - far];
        const tip: XY = isAcross ? [at[0], a[1] - 6] : [a[0] + 6, at[1]];
        line([at, tip], INK, 1);
        if (!(far % METRE)) {
          mark(
            String(far / METRE),
            isAcross ? [at[0], a[1] + 11] : [a[0] - 11, at[1]],
          );
        }
      }
    }
    for (const foot of [
      [b[0], a[1]],
      [a[0], b[1]],
    ] as const) {
      shapes.push({
        ...{ kind: "line", points: [b, foot], stroke: color, thick: 1 },
        dashed: true,
      });
    }
    words = [b[0], b[1] - 22];
  } else if (kind === "ruler") {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    // the numbers and marks lie above it, whichever end is the first
    const side = ux < 0 || (ux === 0 && uy > 0) ? -1 : 1;
    const [nx, ny] = [uy * side, -ux * side];
    line([a, b], INK, 2);
    const step = long > 1000 ? METRE : METRE / 10;
    for (let i = 0; i * step <= long + 1e-6 && i <= 100; i++) {
      const at: XY = [a[0] + ux * i * step, a[1] + uy * i * step];
      const high = step === METRE || i % 10 === 0 ? 12 : i % 5 === 0 ? 9 : 5;
      line([at, [at[0] + nx * high, at[1] + ny * high]], FAINT, 1);
    }
    words = [(a[0] + b[0]) / 2 + nx * 24, (a[1] + b[1]) / 2 + ny * 24];
  } else {
    line([b, a, c], INK, 2);
    const from = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const to = Math.atan2(c[1] - a[1], c[0] - a[0]);
    // the shorter way round
    const by = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    const on = (share: number, far: number): XY => [
      a[0] + far * Math.cos(from + by * share),
      a[1] + far * Math.sin(from + by * share),
    ];
    line(
      Array.from({ length: 17 }, (_, i) => on(i / 16, 32)),
      color,
      2,
    );
    words = on(0.5, 62);
  }
  const wide = widthOf(said, 14) + 10;
  shapes.push(
    {
      ...{ kind: "box", x: words[0] - wide / 2, y: words[1] - 10 },
      ...{ width: wide, height: 20, round: true, fill: PAPER, opacity: 85 },
    },
    {
      ...{ kind: "text", x: words[0], y: words[1], text: said, size: 14 },
      ...{ align: "center", stroke: color },
    },
    // filled where it stays on something
    ...ends.map(
      ({ at: [x, y], on }): Shape => ({
        ...{ kind: "circle", x, y, r: 7, thick: 2 },
        ...{ stroke: color, fill: on ? color : PAPER },
      }),
    ),
  );
  return shapes;
};

/** What a finger has of it: one end by its number, or all of it. */
export const partAt = (
  ends: readonly { at: XY }[],
  [x, y]: XY,
  miss: number,
): number | "all" | null => {
  const far = ends.map(({ at }) => Math.hypot(at[0] - x, at[1] - y));
  const nearest = far.indexOf(Math.min(...far));
  if (far[nearest] <= Math.max(12, miss)) {
    return nearest;
  }
  const [from, ...others] = ends.map(({ at }) => at);
  const isOn = others.some(([bx, by]) => {
    const [dx, dy] = [bx - from[0], by - from[1]];
    const share = Math.min(
      1,
      Math.max(
        0,
        ((x - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy || 1),
      ),
    );
    return (
      Math.hypot(from[0] + dx * share - x, from[1] + dy * share - y) <=
      Math.max(8, miss / 2)
    );
  });
  return isOn ? "all" : null;
};
