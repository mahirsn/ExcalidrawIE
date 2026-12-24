/**
 * Where everything is at a moment. That depends on the moment alone and not
 * on what was shown before, so that one can go to any of them, forward and
 * back, and always finds the same.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { unitsOf } from "../behaviors/play";

import { readAnimation } from "./model";

import type { Ease, Step } from "./model";

type XY = readonly [x: number, y: number];
type Matrix = readonly [
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
];

/** How something looks between two of its looks. */
export type Look = { from: number; to: number; share: number };
/** what is unlike the drawing in a look */
export type Colors = { stroke?: string; fill?: string };
export type Pose = {
  matrix: Matrix;
  /** the middle, on the canvas */
  middle: XY;
  /** degrees clockwise */
  angle: number;
  scale: number;
  opacity: number;
  look: Look;
};
export type Moving = {
  /** the first element, which it is known by */
  id: string;
  ids: readonly string[];
  /** the first is as it was drawn */
  looks: readonly Colors[];
};
export type Timeline = {
  readonly moving: readonly Moving[];
  /** when the last step is over, in seconds */
  readonly end: number;
  /** something goes on for ever */
  readonly endless: boolean;
  readonly problems: readonly {
    id: string;
    /** what it needs is gone, is no line, or holds it in turn */
    what: "missing" | "noLine" | "cycle";
    detail: string;
  }[];
  /** `id`: of any element in it; null if that doesn't move by itself */
  pose(id: string, time: number): Pose | null;
};

const STILL: Matrix = [1, 0, 0, 1, 0, 0];
/** first the second, then the first */
const both = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const inverse = ([a, b, c, d, e, f]: Matrix): Matrix => {
  const all = a * d - b * c;
  return [
    d / all,
    -b / all,
    -c / all,
    a / all,
    (c * f - d * e) / all,
    (b * e - a * f) / all,
  ];
};
const moved = ([a, b, c, d, e, f]: Matrix, [x, y]: XY): XY => [
  a * x + c * y + e,
  b * x + d * y + f,
];

const EASED: Record<Ease, (share: number) => number> = {
  linear: (u) => u,
  smooth: (u) => u * u * (3 - 2 * u),
  in: (u) => u * u,
  out: (u) => u * (2 - u),
};

const roundOf = (step: Step) => step.for * (step.back ? 2 : 1);
export const endOf = (step: Step) =>
  step.hold && !step.for
    ? step.at
    : step.at + roundOf(step) * Math.max(1, step.times);

/** How much of a step is done: 0 to 1. */
export const shareOf = (step: Step, time: number) => {
  const { at, times, back, ease } = step;
  const since = time - at;
  if (since < 0) {
    return 0;
  }
  const round = roundOf(step);
  if (!round || (times && since >= round * times)) {
    return back ? 0 : 1;
  }
  const way = (since % round) / step.for;
  return EASED[ease](way > 1 ? 2 - way : way);
};

const pointsOf = (element: ExcalidrawElement | undefined): XY[] | null => {
  if (!element || !("points" in element) || element.points.length < 2) {
    return null;
  }
  const { x, y, angle, points } = element;
  const placed = points.map((point): XY => [x + point[0], y + point[1]]);
  const [xs, ys] = [0, 1].map((i) => placed.map((point) => point[i]));
  const [cx, cy] = [xs, ys].map(
    (all) => (Math.min(...all) + Math.max(...all)) / 2,
  );
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return placed.map(
    ([px, py]): XY => [
      cx + (px - cx) * cos - (py - cy) * sin,
      cy + (px - cx) * sin + (py - cy) * cos,
    ],
  );
};
/** Goes along a line at one speed: tells where one is, and which way. */
const walkOn = (points: readonly XY[]) => {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(
      lengths[i - 1] +
        Math.hypot(
          points[i][0] - points[i - 1][0],
          points[i][1] - points[i - 1][1],
        ),
    );
  }
  const all = lengths[lengths.length - 1];
  return (share: number) => {
    const done = share * all;
    let i = 1;
    while (i < points.length - 1 && lengths[i] < done) {
      i++;
    }
    const [from, to] = [points[i - 1], points[i]];
    const part = (done - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
    return {
      at: [
        from[0] + (to[0] - from[0]) * part,
        from[1] + (to[1] - from[1]) * part,
      ] as XY,
      angle: (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI,
    };
  };
};

export const middleOfAll = (elements: readonly ExcalidrawElement[]): XY => {
  const corners = elements.flatMap((element): XY[] => {
    const line = pointsOf(element);
    if (line) {
      return line;
    }
    const { x, y, width, height, angle } = element;
    const [cx, cy] = [x + width / 2, y + height / 2];
    const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
    const w = (width * cos + height * sin) / 2;
    const h = (width * sin + height * cos) / 2;
    return [
      [cx - w, cy - h],
      [cx + w, cy + h],
    ];
  });
  const [xs, ys] = [0, 1].map((i) => corners.map((corner) => corner[i]));
  return [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
};

export const createTimeline = (
  elements: readonly ExcalidrawElement[],
): Timeline | null => {
  const { keys, members } = unitsOf(elements);
  const byId = new Map(elements.map((element) => [element.id, element]));
  const problems: Timeline["problems"][number][] = [];

  /** what goes on with one value: from there on it is `next` */
  type Channel<T> = {
    step: Step;
    next: (from: T, share: number) => T;
  }[];
  type Own = {
    id: string;
    middle: XY;
    steps: Step[];
    /** what it goes along with, and from when until when */
    holds: { key: string; from: number; until: number }[];
    place: Channel<XY>;
    turned: Channel<number>;
    size: Channel<number>;
    seen: Channel<number>;
    looks: Colors[];
    colored: { step: Step; look: number }[];
  };
  /** Every step goes on from where the ones before it had come by then. */
  const valueOf = <T>(channel: Channel<T>, start: T, time: number): T => {
    const until = (count: number, now: number): T => {
      for (let i = count - 1; i >= 0; i--) {
        const { step, next } = channel[i];
        if (step.at <= now) {
          return next(until(i, step.at), shareOf(step, now));
        }
      }
      return start;
    };
    return until(channel.length, time);
  };
  const mixed = (to: number) => (from: number, share: number) =>
    from + (to - from) * share;

  const all = new Map<string, Own>();
  for (const [key, own] of members) {
    const steps = own
      .flatMap((element) => readAnimation(element))
      .sort((a, b) => a.at - b.at);
    if (steps.length) {
      all.set(key, {
        id: own.find((element) => readAnimation(element).length)!.id,
        middle: middleOfAll(own),
        steps,
        holds: [],
        place: [],
        turned: [],
        size: [],
        seen: [],
        looks: [{}],
        colored: [],
      });
    }
  }
  if (!all.size) {
    return null;
  }

  // ---- what holds what ----

  const holdersOf = new Map<string, Set<string>>();
  const leadsTo = (from: string, to: string): boolean =>
    from === to ||
    [...(holdersOf.get(from) ?? [])].some((next) => leadsTo(next, to));
  for (const [key, own] of all) {
    for (const step of own.steps) {
      for (const id of [step.to, step.along, step.hold]) {
        if (id && !keys.has(id)) {
          problems.push({ id: own.id, what: "missing", detail: id });
        }
      }
      // what it goes to counts, too: it has to be known where that is
      for (const id of [step.hold, step.to]) {
        const other = id && keys.get(id);
        if (!other) {
          continue;
        }
        if (leadsTo(other, key)) {
          problems.push({ id: own.id, what: "cycle", detail: id });
          continue;
        }
        holdersOf.set(key, (holdersOf.get(key) ?? new Set()).add(other));
        if (id === step.hold) {
          const last = own.holds[own.holds.length - 1];
          if (last) {
            last.until = Math.min(last.until, step.at);
          }
          own.holds.push({
            key: other,
            from: step.at,
            until: step.for ? step.at + step.for : Infinity,
          });
        }
      }
    }
  }

  // ---- where it is ----

  const matrixOf = (key: string, time: number): Matrix => {
    const own = all.get(key);
    if (!own) {
      return STILL;
    }
    const [mx, my] = own.middle;
    const [x, y] = valueOf(own.place, [0, 0], time);
    const angle = (valueOf(own.turned, 0, time) * Math.PI) / 180;
    // nothing can be told from what has no size at all
    const scale = Math.max(1e-6, valueOf(own.size, 1, time));
    const [cos, sin] = [Math.cos(angle) * scale, Math.sin(angle) * scale];
    return both(carried(own, time), [
      cos,
      sin,
      -sin,
      cos,
      mx + x - mx * cos + my * sin,
      my + y - mx * sin - my * cos,
    ]);
  };
  /** What those that held it have done to it until then. */
  const carried = (own: Own, time: number) =>
    own.holds.reduce<Matrix>((before, { key, from, until }) => {
      if (time <= from) {
        return before;
      }
      const now = matrixOf(key, Math.min(time, until));
      return both(both(now, inverse(matrixOf(key, from))), before);
    }, STILL);
  /** A way on the canvas, for what is carried as it is then. */
  const wayIn = (own: Own, time: number, [x, y]: XY): XY => {
    const [a, b, c, d] = inverse(carried(own, time));
    return [a * x + c * y, b * x + d * y];
  };
  const middleAt = (key: string, time: number): XY => {
    const middle = all.get(key)?.middle ?? middleOfAll(members.get(key) ?? []);
    return moved(matrixOf(key, time), middle);
  };

  // those that others hold on to come first
  const ready = new Set<string>();
  const prepare = (key: string) => {
    const own = all.get(key);
    if (!own || ready.has(key)) {
      return;
    }
    ready.add(key);
    holdersOf.get(key)?.forEach(prepare);
    for (const step of own.steps) {
      const { by, to, along, turn, scale, opacity, stroke, fill } = step;
      const then = step.at + step.for;
      const goal = to && keys.get(to);
      const path = along ? pointsOf(byId.get(along)) : null;
      if (goal && holdersOf.get(key)?.has(goal)) {
        const at = middleAt(goal, then);
        const [x, y] = moved(inverse(carried(own, then)), at);
        const target: XY = [x - own.middle[0], y - own.middle[1]];
        own.place.push({
          step,
          next: (from, share) => [
            from[0] + (target[0] - from[0]) * share,
            from[1] + (target[1] - from[1]) * share,
          ],
        });
      } else if (path) {
        const walk = walkOn(path);
        const start = walk(0);
        own.place.push({
          step,
          next: (from, share) => {
            const { at } = walk(share);
            const [x, y] = wayIn(own, then, [
              at[0] - start.at[0],
              at[1] - start.at[1],
            ]);
            return [from[0] + x, from[1] + y];
          },
        });
        if (step.heads) {
          own.turned.push({
            step,
            next: (from, share) => from + walk(share).angle - start.angle,
          });
        }
      } else if (by) {
        const [x, y] = wayIn(own, then, by);
        own.place.push({
          step,
          next: (from, share) => [from[0] + x * share, from[1] + y * share],
        });
      }
      if (along && keys.has(along) && !path) {
        problems.push({ id: own.id, what: "noLine", detail: along });
      }
      if (turn !== undefined && !step.heads) {
        own.turned.push({ step, next: (from, share) => from + turn * share });
      }
      if (scale !== undefined) {
        own.size.push({ step, next: mixed(scale) });
      }
      if (opacity !== undefined) {
        own.seen.push({ step, next: mixed(opacity) });
      }
      if (stroke || fill) {
        own.looks.push({
          ...own.looks[own.looks.length - 1],
          ...(stroke && { stroke }),
          ...(fill && { fill }),
        });
        own.colored.push({ step, look: own.looks.length - 1 });
      }
    }
  };
  [...all.keys()].forEach(prepare);

  const steps = [...all.values()].flatMap((own) => own.steps);
  return {
    moving: [...all].map(([key, { id, looks }]) => ({
      id,
      looks,
      ids: members.get(key)!.map((element) => element.id),
    })),
    end: Math.max(...steps.map(endOf)),
    endless: steps.some(
      (step) => !step.times && step.for > 0 && step.hold === undefined,
    ),
    problems,
    pose: (id, time) => {
      const key = keys.get(id);
      const own = key === undefined ? undefined : all.get(key);
      if (!own) {
        return null;
      }
      const matrix = matrixOf(key!, time);
      const last = own.colored.filter(({ step }) => step.at <= time).pop();
      return {
        matrix,
        middle: moved(matrix, own.middle),
        angle: (Math.atan2(matrix[1], matrix[0]) * 180) / Math.PI,
        scale: Math.hypot(matrix[0], matrix[1]),
        opacity: valueOf(own.seen, 1, time),
        look: last
          ? {
              from: last.look - 1,
              to: last.look,
              share: shareOf(last.step, time),
            }
          : { from: 0, to: 0, share: 0 },
      };
    },
  };
};
