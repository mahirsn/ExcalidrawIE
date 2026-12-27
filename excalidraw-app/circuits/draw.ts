/** What a circuit does, drawn over it: what flows, what shines, what is read. */
import { written } from "../scenes/controls";
import { ACCENT, INK, PAPER, widthOf } from "../scenes/shapes";

import type { Shape, XY } from "../scenes/shapes";
import type { View } from "./scene";

const FLOW = "#f08c00";
const GLOW = "#ffd43b";
const WRONG = "#e03131";
const COPPER = "#d9480f";
/** units between two dots */
const APART = 24;
/** A: less than this isn't seen to flow */
const STILL = 1e-4;
/** W, at which a lamp shines with two thirds of all it can */
const BRIGHT = 5;

const dotsOn = (points: readonly XY[], shift: number): Shape[] => {
  const dots: Shape[] = [];
  let next = ((shift % APART) + APART) % APART;
  let before = 0;
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const long = Math.hypot(bx - ax, by - ay);
    for (; next <= before + long && long; next += APART) {
      const share = (next - before) / long;
      dots.push({
        ...{ kind: "circle", r: 3, fill: FLOW, thick: 0 },
        ...{ x: ax + (bx - ax) * share, y: ay + (by - ay) * share },
      });
    }
    before += long;
  }
  return dots;
};

/** Where a wire has to go, and which of the two ends has none. */
export const drawEnds = (parts: View["parts"], size = 1): Shape[] =>
  parts.flatMap(({ ends, touched }) =>
    ends.map(
      ([x, y], end): Shape =>
        touched[end]
          ? { kind: "circle", x, y, r: 3 * size, fill: INK, thick: 0 }
          : {
              ...{ kind: "circle", x, y, r: 6 * size, thick: 2 * size },
              ...{ stroke: WRONG, fill: PAPER },
            },
    ),
  );

export const drawCircuit = ({ ways, parts }: View): Shape[] => {
  const shapes: Shape[] = [];
  const line = (points: readonly XY[], stroke = INK) =>
    shapes.push({ kind: "line", points, stroke, thick: 3 });
  const text = (words: string, [x, y]: XY, size: number, stroke = INK) =>
    shapes.push({
      ...{ kind: "text", x, y, text: words, size, stroke },
      align: "center",
    });
  for (const lamp of parts) {
    if (lamp.is === "lamp") {
      const share = 1 - Math.exp(-lamp.watts / BRIGHT);
      if (share > 0.01) {
        const [x, y] = lamp.middle;
        shapes.push(
          {
            ...{ kind: "circle", x, y, r: lamp.size * 0.85, thick: 0 },
            ...{ fill: GLOW, opacity: 30 * share },
          },
          {
            ...{ kind: "circle", x, y, r: lamp.size * 0.45, thick: 0 },
            ...{ fill: GLOW, opacity: 60 * share },
          },
        );
      }
    }
  }
  for (const { points, amperes, shift } of ways) {
    if (Math.abs(amperes) > STILL) {
      shapes.push(...dotsOn(points, shift));
    }
  }
  shapes.push(...drawEnds(parts));
  for (const part of parts) {
    const { ends, middle, size, is, hasText } = part;
    const [a, b] = ends;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const along: XY = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const at = (by: number, aside = 0): XY => [
      middle[0] + along[0] * by - along[1] * aside,
      middle[1] + along[1] * by + along[0] * aside,
    ];
    if (is === "battery") {
      const far = long / 2 - Math.min(14, long / 5);
      // above what flows through it
      const aside = along[0] < 0 ? 1 : -1;
      const off = aside * Math.min(12, size / 4);
      text("−", at(-far, off), 20);
      text("+", at(far, off), 20);
      if (part.shorted) {
        text("⚡", [middle[0], middle[1] - size / 2 - 16], 22, WRONG);
      }
    } else if (is === "switch") {
      const half = Math.min(long / 2, 24);
      // it opens upwards, on whichever side that is
      const lift = part.closed ? 0 : along[0] < 0 ? half : -half;
      line([a, at(-half)]);
      line([at(half), b]);
      line([at(-half), part.closed ? at(half) : at(half * 0.7, lift)]);
      for (const by of [-half, half]) {
        const [x, y] = at(by);
        shapes.push({
          ...{ kind: "circle", x, y, r: 4, thick: 2 },
          ...{ stroke: INK, fill: PAPER },
        });
      }
    } else if (is === "coil") {
      // seen from its side: around the axis, and on by one turn
      const count = Math.max(4, Math.min(14, Math.round(long / 14)));
      const lean = long / count / 2;
      line(
        Array.from({ length: count * 16 + 1 }, (_, i) => {
          const turn = (i / 16) * 2 * Math.PI;
          const by = (i / (count * 16) - 0.5) * (long - 2 * lean);
          return at(
            by + lean * Math.sin(turn),
            (part.wide / 2) * -Math.cos(turn),
          );
        }),
        COPPER,
      );
    } else if (is === "capacitor" && !hasText) {
      const high = Math.min(size * 0.35, 20);
      for (const by of [-5, 5]) {
        line([at(by, -high), at(by, high)]);
      }
    } else if (is === "ammeter" || is === "voltmeter") {
      const words =
        is === "ammeter"
          ? written(part.amperes, 2, "A")
          : written(
              Number.isFinite(part.voltage) ? part.voltage : null,
              2,
              "V",
            );
      // beside what somebody wrote in it
      const [x, y]: XY = hasText
        ? [middle[0], middle[1] - size / 2 - 14]
        : middle;
      const wide = widthOf(words, 15) + 10;
      shapes.push({
        ...{ kind: "box", x: x - wide / 2, y: y - 11, width: wide },
        ...{ height: 22, round: true, fill: PAPER, opacity: 90 },
      });
      text(words, [x, y], 15, ACCENT);
    }
  }
  return shapes;
};
