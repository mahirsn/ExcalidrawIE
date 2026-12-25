/** Changes to drawn lines that light is about: turned round, or bent. */
import { newElementWith } from "@excalidraw/excalidraw";

import type {
  ExcalidrawElement,
  ExcalidrawLinearElement,
} from "@excalidraw/element/types";

import { amountOf, ownOptics } from "./model";
import { arcBetween, circleOf, pointsOf } from "./surfaces";

import type { XY } from "./surfaces";

const SAME = [1, 0, 0, 1, 0, 0] as const;

export const isLine = (
  element: ExcalidrawElement,
): element is ExcalidrawLinearElement =>
  element.type === "line" || element.type === "arrow";

/** The same line through other points of the page. */
const through = (
  line: ExcalidrawLinearElement,
  points: readonly XY[],
  more: object = {},
) => {
  const [x, y] = points[0];
  const [xs, ys] = [0, 1].map((axis) => points.map((point) => point[axis]));
  return newElementWith(line, {
    ...{ x, y, angle: 0 },
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    points: points.map(([px, py]) => [px - x, py - y]),
    ...more,
  } as any);
};

/** Light leaves its other end, or the other way; a mirror shows its other side. */
export const turned = <T extends ExcalidrawElement>(element: T): T => {
  const optics = ownOptics(element);
  if (optics?.is === "source" && isLine(element)) {
    const { startBinding, endBinding, startArrowhead, endArrowhead } = element;
    return through(element, pointsOf(element, SAME).reverse(), {
      ...{ startBinding: endBinding, endBinding: startBinding },
      ...{ startArrowhead: endArrowhead, endArrowhead: startArrowhead },
    }) as unknown as T;
  }
  if (!optics) {
    return element;
  }
  const aim = amountOf(optics, "aim") + 180;
  return newElementWith(element, {
    customData: {
      ...element.customData,
      optics:
        optics.is === "mirror"
          ? { ...optics, side: amountOf(optics, "side") > 0 ? -1 : 1 }
          : { ...optics, aim: aim > 180 ? aim - 360 : aim },
    },
  } as any);
};

export type Arc = {
  /** units; above 0 it bulges to the left of its way, 0: it is straight */
  radius: number;
  /** from end to end */
  opening: number;
};
/** null for what is neither a straight line nor an arc of a circle */
export const arcOfLine = (element: ExcalidrawElement): Arc | null => {
  if (!isLine(element) || element.points.length < 2) {
    return null;
  }
  const points = pointsOf(element, SAME);
  const [a, b] = [points[0], points[points.length - 1]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const opening = Math.hypot(dx, dy);
  const off = points.map(([x, y]) => (y - a[1]) * dx - (x - a[0]) * dy);
  const most = off.reduce(
    (best, one) => (Math.abs(one) > Math.abs(best) ? one : best),
    0,
  );
  const circle = circleOf(points);
  if (circle) {
    return { radius: circle.radius * (most < 0 ? 1 : -1), opening };
  }
  return Math.abs(most) / (opening || 1) < 0.02 * opening
    ? { radius: 0, opening }
    : null;
};

/** Bent to a radius, or straight; both ends go from its middle if it opens. */
export const bentTo = <T extends ExcalidrawElement>(
  element: T,
  { radius, opening }: Arc,
): T => {
  const now = arcOfLine(element);
  if (!now || !isLine(element) || !now.opening) {
    return element;
  }
  const points = pointsOf(element, SAME);
  const [a, b] = [points[0], points[points.length - 1]];
  const share = (opening / now.opening - 1) / 2;
  const [dx, dy] = [(b[0] - a[0]) * share, (b[1] - a[1]) * share];
  const [from, to]: XY[] = [
    [a[0] - dx, a[1] - dy],
    [b[0] + dx, b[1] + dy],
  ];
  return through(element, radius ? arcBetween(from, to, radius) : [from, to], {
    roundness: null,
  }) as unknown as T;
};
