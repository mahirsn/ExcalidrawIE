/**
 * How a scene begins when controls change what was drawn: a slope is steeper,
 * a rod longer, a block begins with a push. The drawing stays as it is; these
 * are copies of its elements, and how each picture gets to where its copy is.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readRules } from "../physics/rules";

import type { Matrix } from "../physics/engine";
import type { Rules } from "../physics/rules";
import type { XY } from "../physics/scene";

export type Change = {
  /** what of it: see `changed` */
  what:
    | "tilt"
    | "direction"
    | "angle"
    | "length"
    | "size"
    | "width"
    | "height"
    | "x"
    | "y"
    | "rule"
    | "push"
    | "aim";
  id: string;
  value: number;
  /** which end of a line stays */
  pivot?: "start" | "end" | "middle";
  /** these go along when it turns */
  with?: readonly string[];
  rule?: keyof Rules;
};

const SAME: Matrix = [1, 0, 0, 1, 0, 0];

/** `a` after `b` */
export const joined = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];
export const moved = (m: Matrix, [x, y]: XY): XY => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];
const turnedAbout = ([x, y]: XY, angle: number): Matrix => {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y];
};
/** Stretched along a direction, by one factor, and across it by another. */
const stretchedAbout = (
  [x, y]: XY,
  angle: number,
  along: number,
  across: number,
): Matrix => {
  const back = turnedAbout([0, 0], angle);
  const there = turnedAbout([0, 0], -angle);
  const stretch: Matrix = [along, 0, 0, across, 0, 0];
  const at = joined(joined(back, stretch), there);
  return joined(joined([1, 0, 0, 1, x, y], at), [1, 0, 0, 1, -x, -y]);
};

const hasPoints = (
  element: ExcalidrawElement,
): element is ExcalidrawElement & { points: readonly XY[] } =>
  "points" in element;

const middleOf = (element: ExcalidrawElement): XY => {
  if (hasPoints(element)) {
    const xs = element.points.map((point) => point[0]);
    const ys = element.points.map((point) => point[1]);
    return [
      element.x + (Math.min(...xs) + Math.max(...xs)) / 2,
      element.y + (Math.min(...ys) + Math.max(...ys)) / 2,
    ];
  }
  return [element.x + element.width / 2, element.y + element.height / 2];
};
/** Where the points of a line are, with its own turn. */
const placesOf = (element: ExcalidrawElement & { points: readonly XY[] }) => {
  const turn = turnedAbout(middleOf(element), element.angle);
  return element.points.map(([x, y]) =>
    moved(turn, [element.x + x, element.y + y]),
  );
};
export const endsOf = (element: ExcalidrawElement): [XY, XY] | null => {
  if (!hasPoints(element) || element.points.length < 2) {
    return null;
  }
  const places = placesOf(element);
  return [places[0], places[places.length - 1]];
};

/** Where a thing is: its middle, or where a line begins. */
export const placeOf = (element: ExcalidrawElement): XY =>
  endsOf(element)?.[0] ?? middleOf(element);

/** Degrees above level, seen from the end that stays; 0 to 90 is up. */
export const tiltOf = (
  element: ExcalidrawElement,
  pivot: Change["pivot"] = "start",
) => {
  const ends = endsOf(element);
  if (!ends) {
    return 0;
  }
  const [from, to] = pivot === "end" ? [ends[1], ends[0]] : ends;
  return (
    (Math.atan2(from[1] - to[1], Math.abs(to[0] - from[0])) * 180) / Math.PI
  );
};

/** An element where a matrix takes it: turned by `turn`, stretched by the rest. */
const placed = (
  element: ExcalidrawElement,
  matrix: Matrix,
  turn: number,
  along: number,
  across: number,
): ExcalidrawElement => {
  if (hasPoints(element)) {
    const places = placesOf(element).map((place) => moved(matrix, place));
    const [[x, y]] = places;
    return {
      ...element,
      x,
      y,
      angle: 0,
      points: places.map((place) => [place[0] - x, place[1] - y]),
    } as unknown as ExcalidrawElement;
  }
  const [x, y] = moved(matrix, middleOf(element));
  const [width, height] = [element.width * along, element.height * across];
  return {
    ...element,
    x: x - width / 2,
    y: y - height / 2,
    width,
    height,
    angle: element.angle + turn,
  } as ExcalidrawElement;
};

/** The elements as the scene begins, and what takes each picture there. */
export const changed = (
  elements: readonly ExcalidrawElement[],
  changes: readonly Change[],
) => {
  const all = new Map(elements.map((element) => [element.id, element]));
  const started = new Map(elements.map(({ id, angle }) => [id, angle]));
  const matrices = new Map<string, Matrix>();
  const put = (id: string, matrix: Matrix, turn = 0, along = 1, across = 1) => {
    const element = all.get(id);
    if (element) {
      all.set(id, placed(element, matrix, turn, along, across));
      matrices.set(id, joined(matrix, matrices.get(id) ?? SAME));
    }
  };
  /** what is written in a shape or beside it goes where it goes */
  const withTexts = (id: string) => [
    id,
    ...elements
      .filter((text) => text.type === "text" && text.containerId === id)
      .map((text) => text.id),
  ];
  const pivotOf = (element: ExcalidrawElement, pivot: Change["pivot"]): XY => {
    const ends = endsOf(element);
    return !ends || pivot === "middle"
      ? middleOf(element)
      : ends[pivot === "end" ? 1 : 0];
  };

  for (const change of changes) {
    const { what, id, value, pivot = "start" } = change;
    const element = all.get(id);
    if (!element || !Number.isFinite(value)) {
      continue;
    }
    const turnBy = (angle: number, about: XY) => {
      const matrix = turnedAbout(about, angle);
      const going = new Set([id, ...(change.with ?? [])].flatMap(withTexts));
      going.forEach((other) => put(other, matrix, angle));
    };
    switch (what) {
      case "tilt": {
        const ends = endsOf(element);
        if (ends) {
          const [from, to] = pivot === "end" ? [ends[1], ends[0]] : ends;
          // to the side it was drawn to; up is less in a drawing
          const side = to[0] < from[0] ? -1 : 1;
          const by = ((tiltOf(element, pivot) - value) * Math.PI) / 180;
          turnBy(side * by, pivotOf(element, pivot));
        }
        break;
      }
      case "direction": {
        // of a line, as on paper: 0 to the right, and more is to the left
        const ends = endsOf(element);
        if (ends) {
          const [from, to] = pivot === "end" ? [ends[1], ends[0]] : ends;
          const now = Math.atan2(to[1] - from[1], to[0] - from[0]);
          turnBy(-(value * Math.PI) / 180 - now, pivotOf(element, pivot));
        }
        break;
      }
      case "angle":
        turnBy((value * Math.PI) / 180 - element.angle, middleOf(element));
        break;
      case "length": {
        const ends = endsOf(element);
        if (ends) {
          const [[ax, ay], [bx, by]] = ends;
          const long = Math.hypot(bx - ax, by - ay) || 1;
          put(
            id,
            stretchedAbout(
              pivotOf(element, pivot),
              Math.atan2(by - ay, bx - ax),
              (value * 100) / long,
              1,
            ),
          );
        }
        break;
      }
      case "size":
      case "width":
      case "height": {
        // `size` is the radius of a circle, in metres as the others
        const [along, across] = [
          what === "height"
            ? 1
            : (value * (what === "size" ? 200 : 100)) / (element.width || 1),
          what === "width"
            ? 1
            : (value * (what === "size" ? 200 : 100)) / (element.height || 1),
        ];
        put(
          id,
          stretchedAbout(middleOf(element), element.angle, along, across),
          0,
          along,
          across,
        );
        break;
      }
      case "x":
      case "y": {
        const [x, y] = placeOf(element);
        const by: XY = what === "x" ? [value - x, 0] : [0, value - y];
        withTexts(id).forEach((other) => put(other, [1, 0, 0, 1, ...by]));
        break;
      }
      case "push":
      case "aim":
      case "rule": {
        const now = all.get(id)!;
        const rules = readRules(now);
        const { speedX = 0, speedY = 0 } = rules;
        const speed = Math.hypot(speedX, speedY);
        // the way it was thrown, turned with it; else along the way it lies,
        // as a block on a slope
        const way =
          what === "aim"
            ? (value * Math.PI) / 180
            : (speed ? Math.atan2(speedY, speedX) + started.get(id)! : 0) -
              now.angle;
        const long = what === "aim" ? speed : value;
        all.set(id, {
          ...now,
          customData: {
            ...now.customData,
            physics:
              what !== "rule"
                ? {
                    ...rules,
                    speedX: long * Math.cos(way),
                    speedY: long * Math.sin(way),
                  }
                : { ...rules, [change.rule!]: value },
          },
        } as ExcalidrawElement);
        break;
      }
    }
  }
  return { elements: elements.map(({ id }) => all.get(id)!), matrices };
};
