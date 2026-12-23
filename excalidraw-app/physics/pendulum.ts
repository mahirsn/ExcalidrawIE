/** A line with a ball at one end is a pendulum: it hangs from the other. */
import type { ExcalidrawElement } from "@excalidraw/element/types";

type XY = readonly [x: number, y: number];

export type Pendulum = {
  /** the line, the ball, and the text in the ball */
  ids: string[];
  pivot: XY;
  ball: XY;
  radius: number;
};

/** shorter, in units of the drawing, it is no line to swing on */
const SHORTEST = 20;
/** the line may end this far from the edge of the ball */
const NEAR = 12;

const turn = ([x, y]: XY, [cx, cy]: XY, angle: number): XY => {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [
    cx + (x - cx) * cos - (y - cy) * sin,
    cy + (x - cx) * sin + (y - cy) * cos,
  ];
};

const hasPoints = (element: ExcalidrawElement) =>
  element.type === "line" || element.type === "freedraw"
    ? element.points
    : null;

const boxOf = (points: readonly (readonly [number, number])[]) => {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const [x1, y1] = [Math.min(...xs), Math.min(...ys)];
  return { x1, y1, width: Math.max(...xs) - x1, height: Math.max(...ys) - y1 };
};

const isRound = (width: number, height: number) =>
  Math.min(width, height) > 4 &&
  Math.max(width, height) < 1.6 * Math.min(width, height);

const ballOf = (element: ExcalidrawElement) => {
  const { x, y, width, height } = element;
  if (element.type === "ellipse") {
    return isRound(width, height)
      ? {
          middle: [x + width / 2, y + height / 2] as XY,
          radius: (width + height) / 4,
        }
      : null;
  }
  // a circle by hand ends where it began
  if (element.type === "freedraw" && element.points.length > 8) {
    const box = boxOf(element.points);
    const [first, last] = [element.points[0], element.points.at(-1)!];
    const size = (box.width + box.height) / 2;
    return isRound(box.width, box.height) &&
      Math.hypot(last[0] - first[0], last[1] - first[1]) < 0.35 * size
      ? {
          middle: [
            x + box.x1 + box.width / 2,
            y + box.y1 + box.height / 2,
          ] as XY,
          radius: size / 2,
        }
      : null;
  }
  return null;
};

const endsOf = (element: ExcalidrawElement): [XY, XY] | null => {
  const points = hasPoints(element);
  if (!points || points.length < 2 || ballOf(element)) {
    return null;
  }
  const { x, y, angle } = element;
  const [first, last] = [points[0], points.at(-1)!];
  const straight = Math.hypot(last[0] - first[0], last[1] - first[1]);
  const box = boxOf(points);
  // it goes from one end to the other, and is no scribble
  if (
    straight < SHORTEST ||
    straight < 0.85 * Math.hypot(box.width, box.height)
  ) {
    return null;
  }
  const middle: XY = [x + box.x1 + box.width / 2, y + box.y1 + box.height / 2];
  return [
    turn([x + first[0], y + first[1]], middle, angle),
    turn([x + last[0], y + last[1]], middle, angle),
  ];
};

const join = (
  line: ExcalidrawElement,
  ball: ExcalidrawElement,
): Omit<Pendulum, "ids"> | null => {
  const ends = endsOf(line);
  const round = ballOf(ball);
  if (!ends || !round) {
    return null;
  }
  const away = ends.map((end) =>
    Math.hypot(end[0] - round.middle[0], end[1] - round.middle[1]),
  );
  const near = away[0] < away[1] ? 0 : 1;
  return away[near] <= round.radius + NEAR && away[1 - near] > round.radius
    ? { pivot: ends[1 - near], ball: round.middle, radius: round.radius }
    : null;
};

/** The selected line and ball as one, if they hang together. */
export const findPendulum = (
  elements: readonly ExcalidrawElement[],
  selected: Readonly<Record<string, boolean>>,
): Pendulum | null => {
  const chosen = elements.filter(
    (element) =>
      selected[element.id] &&
      !element.isDeleted &&
      !(element.type === "text" && element.containerId),
  );
  if (chosen.length !== 2) {
    return null;
  }
  const [one, other] = chosen;
  const found = join(one, other) ?? join(other, one);
  if (!found) {
    return null;
  }
  const ids = [one.id, other.id];
  for (const text of elements) {
    if (
      text.type === "text" &&
      !text.isDeleted &&
      text.containerId &&
      ids.includes(text.containerId)
    ) {
      ids.push(text.id);
    }
  }
  return { ...found, ids };
};
