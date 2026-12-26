/**
 * What drawn things are when they move. Circles and boxes fall, and what is in
 * one group with them goes along as if it were glued on. A line from one to
 * another, or to what stays, is a rod, a zigzag a spring; any other line stays
 * where it is and they roll on it, like closed shapes of lines, flat boxes and
 * what is locked. The rules of an element say it, where that isn't what is
 * meant.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { isWithin } from "./fluid";
import { around, passes } from "./pulley";
import { lengthOf } from "./rope";
import { DEPTH, readRules } from "./rules";

import type { Rules } from "./rules";

export type XY = readonly [x: number, y: number];

export type Shape = {
  middle: XY;
  /** of a circle; the corners of anything else, around the middle */
  radius: number | null;
  corners: XY[];
  /** of a part of a group: how heavy it is for its size, against the others */
  heavy?: number;
};
export type Body = Shape & {
  /** the shape, and the text in it, or all of its group */
  ids: string[];
  /** of a group, what it is made of; then the corners are those around all */
  parts?: Shape[];
  rules: Rules;
};
/** An end of a line: on a body, or fixed where it is, or free. */
export type End = {
  at: XY;
  body: number | null;
  free?: boolean;
  /** on something that stays */
  hung?: boolean;
};
export type Link = {
  id: string;
  type: "rod" | "spring" | "rope";
  from: End;
  to: End;
  path: XY[];
  /** of a rope: where it is fixed between its ends, as shares of its length */
  pins?: number[];
  /** of a rope over a wheel: its way there, which stays where it is */
  over?: XY[];
  rules: Rules;
};
export type Ground = {
  id: string;
  points: XY[];
  closed: boolean;
  /** a circle or a box, which could move */
  shape: boolean;
  /** a line that ends at a body, with nothing at its other end */
  loose?: boolean;
  /** a full circle; one with something in it is a ring */
  round?: { middle: XY; radius: number };
  rules: Rules;
};
/** A liquid or a gas: it fills a shape, clockwise on the screen. */
export type Fluid = { id: string; points: XY[]; rules: Rules };
/** Holds a body at a point of the page, or of the body below it. */
export type Pin = {
  id: string;
  at: XY;
  body: number;
  /** null: the page */
  on: number | null;
  rules: Rules;
};
/** Two pins whose bodies turn each other, by their teeth. */
export type Gears = { pins: [number, number]; ratio: number };
export type Scene = {
  pins?: Pin[];
  gears?: Gears[];
  bodies: Body[];
  links: Link[];
  grounds: Ground[];
  fluids?: Fluid[];
  /** zones with a field for the charges in them */
  fields?: Fluid[];
};

/** shorter, in units of the drawing, it is no rod */
const SHORTEST = 20;
/** unless somebody said that it is one */
const SHORTEST_TOLD = 5;
/** units of the drawing for a metre */
export const METRE = 100;
/** a line may end this far from what it holds */
const NEAR = 12;
/** its way is longer than from end to end by this: a zigzag */
const ZIGZAG = 1.5;
/** longer than high by this, a box is a floor or a wall */
const FLAT = 6;
/** more would be slow, and isn't meant as a scene */
const MOST = 80;

const turn = ([x, y]: XY, [cx, cy]: XY, angle: number): XY => {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [
    cx + (x - cx) * cos - (y - cy) * sin,
    cy + (x - cx) * sin + (y - cy) * cos,
  ];
};
const between = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const boxOf = (points: readonly XY[]) => {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const [x1, y1, x2, y2] = [
    Math.min(...xs),
    Math.min(...ys),
    Math.max(...xs),
    Math.max(...ys),
  ];
  return {
    width: x2 - x1,
    height: y2 - y1,
    middle: [(x1 + x2) / 2, (y1 + y2) / 2] as XY,
  };
};

const isRound = (width: number, height: number, by: number) =>
  Math.min(width, height) > 4 &&
  Math.max(width, height) < by * Math.min(width, height);

const ball = (middle: XY, width: number, height: number) => ({
  middle,
  radius: (width + height) / 4,
  corners: [],
});

/** Where the points of a line are in the drawing. */
const pathOf = (element: ExcalidrawElement): XY[] | null => {
  if (element.type !== "line" && element.type !== "freedraw") {
    return null;
  }
  const { x, y, angle, points } = element;
  const all = points.map((point): XY => [x + point[0], y + point[1]]);
  const { middle } = boxOf(all);
  return angle ? all.map((point) => turn(point, middle, angle)) : all;
};

const isClosed = (path: readonly XY[]) => {
  const { width, height } = boxOf(path);
  return (
    path.length > 3 &&
    between(path[0], path[path.length - 1]) < 0.18 * (width + height)
  );
};

/** A closed path as an outline, whichever way round it was drawn. */
const clockwise = (path: readonly XY[]): XY[] => {
  const points = path.filter(
    (point, i) => between(point, path[(i + 1) % path.length]) > 0.5,
  );
  const twice = points.reduce((sum, [x, y], i) => {
    const next = points[(i + 1) % points.length];
    return sum + x * next[1] - y * next[0];
  }, 0);
  return twice < 0 ? points.reverse() : points;
};

const areaOf = ({ radius, corners }: Shape) =>
  radius !== null
    ? Math.PI * radius ** 2
    : Math.abs(
        corners.reduce((sum, [x, y], i) => {
          const next = corners[(i + 1) % corners.length];
          return sum + x * next[1] - y * next[0];
        }, 0),
      ) / 2;

/** Its outline where it was drawn. */
const edgeOf = ({ middle, radius, corners }: Shape): XY[] =>
  (radius === null
    ? corners
    : Array.from({ length: 24 }, (_, i): XY => {
        const at = (i / 24) * 2 * Math.PI;
        return [radius * Math.cos(at), radius * Math.sin(at)];
      })
  ).map(([x, y]) => [middle[0] + x, middle[1] + y]);

const wholeOf = (parts: Shape[]): Shape & Pick<Body, "parts"> => {
  if (parts.length === 1) {
    return parts[0];
  }
  const area = parts.reduce((sum, part) => sum + areaOf(part), 0);
  const weighs = (part: Shape) => areaOf(part) * (part.heavy ?? 1);
  const all = parts.reduce((sum, part) => sum + weighs(part), 0);
  const middle = [0, 1].map(
    (i) =>
      parts.reduce((sum, part) => sum + part.middle[i] * weighs(part), 0) / all,
  ) as [number, number];
  const box = boxOf(parts.flatMap(edgeOf));
  const [x, y] = [box.middle[0] - middle[0], box.middle[1] - middle[1]];
  const [a, b] = [box.width / 2, box.height / 2];
  return {
    middle,
    radius: null,
    corners: [
      [x - a, y - b],
      [x + a, y - b],
      [x + a, y + b],
      [x - a, y + b],
    ],
    parts: parts.map((part) =>
      part.heavy === undefined
        ? part
        : { ...part, heavy: (part.heavy * area) / all },
    ),
  };
};

/** What the eraser left of a filled shape is as solid as that was. */
const isSolid = (element: ExcalidrawElement) =>
  element.type === "line" &&
  element.customData?.solid === true &&
  element.points.length > 3;

/** units that an outline may be off, for fewer parts */
const COARSE = 0.75;
/** Without the points that lie on a straight line between others. */
const fewer = (points: readonly XY[]): XY[] => {
  if (points.length < 3) {
    return [...points];
  }
  const [a, b] = [points[0], points[points.length - 1]];
  const long = between(a, b);
  let [most, at] = [0, 0];
  points.forEach((point, i) => {
    const away = long
      ? Math.abs(
          (point[0] - a[0]) * (b[1] - a[1]) - (point[1] - a[1]) * (b[0] - a[0]),
        ) / long
      : between(point, a);
    if (away > most) {
      [most, at] = [away, i];
    }
  });
  return most > COARSE
    ? [
        ...fewer(points.slice(0, at + 1)).slice(0, -1),
        ...fewer(points.slice(at)),
      ]
    : [a, b];
};
const crossed = (a: XY, b: XY, c: XY) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** Triangles that fill an outline, by cutting off one ear after another. */
const trianglesOf = (path: readonly XY[]): Shape[] => {
  const left = clockwise(fewer(path));
  const found: Shape[] = [];
  while (left.length > 2) {
    const ear = left.findIndex((b, i) => {
      const a = left[(i + left.length - 1) % left.length];
      const c = left[(i + 1) % left.length];
      return (
        crossed(a, b, c) > 0 &&
        !left.some(
          (point) =>
            // corners at one place are those of a cut to a hole
            ![a, b, c].some((corner) => between(corner, point) < 0.1) &&
            crossed(a, b, point) >= 0 &&
            crossed(b, c, point) >= 0 &&
            crossed(c, a, point) >= 0,
        )
      );
    });
    const i = Math.max(0, ear);
    const three = [
      left[(i + left.length - 1) % left.length],
      left[i],
      left[(i + 1) % left.length],
    ];
    left.splice(i, 1);
    // slips have no weight, and the engine can't have them
    if (crossed(three[0], three[1], three[2]) > 8) {
      const middle = [0, 1].map(
        (axis) => three.reduce((sum, point) => sum + point[axis], 0) / 3,
      ) as unknown as XY;
      found.push({
        ...{ middle, radius: null },
        corners: three.map(([x, y]): XY => [x - middle[0], y - middle[1]]),
      });
    }
  }
  return found;
};

const bodyOf = (
  element: ExcalidrawElement,
): (Shape & Pick<Body, "parts">) | null => {
  if (isSolid(element)) {
    const parts = trianglesOf(pathOf(element)!);
    return parts.length ? wholeOf(parts) : null;
  }
  const { type, x, y, width, height, angle } = element;
  const middle: XY = [x + width / 2, y + height / 2];
  const [a, b] = [width / 2, height / 2];
  const cornered = (corners: XY[]) => ({
    middle,
    radius: null,
    corners: corners.map((corner) => turn(corner, [0, 0], angle)),
  });
  if (type === "freedraw") {
    // a circle by hand ends where it began
    const path = pathOf(element)!;
    const box = boxOf(path);
    return path.length > 8 &&
      isRound(box.width, box.height, 1.6) &&
      isClosed(path)
      ? ball(box.middle, box.width, box.height)
      : null;
  }
  // a thin box is a thin floor; anything else that thin is a slip
  if (Math.min(width, height) < (type === "rectangle" ? 0.5 : 4)) {
    return null;
  }
  if (type === "ellipse") {
    return isRound(width, height, 1.25)
      ? ball(middle, width, height)
      : cornered(
          Array.from({ length: 8 }, (_, i): XY => {
            const at = ((i + 0.5) / 8) * 2 * Math.PI;
            return [a * Math.cos(at), b * Math.sin(at)];
          }),
        );
  }
  if (type === "rectangle") {
    return cornered([
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ]);
  }
  if (type === "diamond") {
    return cornered([
      [0, -b],
      [a, 0],
      [0, b],
      [-a, 0],
    ]);
  }
  return null;
};

const isFlat = (element: ExcalidrawElement) =>
  !isSolid(element) &&
  Math.max(element.width, element.height) >
    FLAT * Math.min(element.width, element.height);

/** What a body is made of. */
export const partsOf = (body: Shape & Pick<Body, "parts">): readonly Shape[] =>
  body.parts ?? [body];

/** How far a point is from the edge of a body; 0 inside. */
const outside = (point: XY, body: Shape & Pick<Body, "parts">): number => {
  if (body.parts) {
    return Math.min(...body.parts.map((part) => outside(point, part)));
  }
  const { middle, radius, corners } = body;
  if (radius !== null) {
    return Math.max(0, between(point, middle) - radius);
  }
  let nearest = Infinity;
  let inside = true;
  corners.forEach((corner, i) => {
    const next = corners[(i + 1) % corners.length];
    const [px, py] = [
      point[0] - middle[0] - corner[0],
      point[1] - middle[1] - corner[1],
    ];
    const [dx, dy] = [next[0] - corner[0], next[1] - corner[1]];
    const along = Math.max(
      0,
      Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)),
    );
    nearest = Math.min(nearest, Math.hypot(px - along * dx, py - along * dy));
    inside &&= dx * py - dy * px >= 0;
  });
  return inside ? 0 : nearest;
};

/** Whether a line that ends there is tied to it. */
export const isAt = (point: XY, body: Shape & Pick<Body, "parts">) =>
  outside(point, body) <= NEAR;

/** From the middle to the nearest edge. */
export const reach = ({ radius, corners }: Shape) =>
  radius ??
  Math.min(
    ...corners.map((corner, i) => {
      const next = corners[(i + 1) % corners.length];
      return (
        Math.abs(corner[0] * next[1] - corner[1] * next[0]) /
        between(corner, next)
      );
    }),
  );

/** The body that a line from `other` to `end` points at and reaches. */
const holds = (end: XY, other: XY, bodies: readonly Body[]) => {
  let found = null as number | null;
  let least = NEAR;
  const all = bodies.flatMap((body, i) =>
    partsOf(body).map((part) => ({ part, body, i })),
  );
  for (const { part, body, i } of all) {
    const away = outside(end, part);
    const { middle } = part;
    // a ball that lies on a line touches it too, but beside its middle
    const beside =
      Math.abs(
        (end[0] - other[0]) * (middle[1] - other[1]) -
          (end[1] - other[1]) * (middle[0] - other[0]),
      ) / between(end, other);
    if (
      away <= least &&
      // what ends within a box is tied to it there, as a weight to a beam
      (beside < 0.6 * reach(part) || (part.radius === null && !away)) &&
      outside(other, body) > 0
    ) {
      [found, least] = [i, away];
    }
  }
  return found;
};

/** The body that an end of a rope touches. */
const touched = (end: XY, bodies: readonly Body[]) => {
  const away = bodies.map((body) => outside(end, body));
  const least = Math.min(...away);
  // of two that lie on each other, the one in front
  return least <= NEAR ? away.lastIndexOf(least) : null;
};

const ropeOf = (
  id: string,
  path: XY[],
  rules: Rules,
  bodies: readonly Body[],
): Link | null => {
  const [from, to] = [path[0], path[path.length - 1]];
  let [a, b] = [touched(from, bodies), touched(to, bodies)];
  if (a !== null && a === b && lengthOf(path) < SHORTEST) {
    // it is short: only the end that is nearer is meant
    const [near, far] = [from, to].map((end) => outside(end, bodies[a!]));
    [a, b] = near < far ? [a, null] : [null, b];
  }
  const pins = rules.fixed?.filter(
    (share) => !isEnd(share, 0) && !isEnd(share, 1),
  );
  return lengthOf(path) < SHORTEST_TOLD || (a !== null && a === b)
    ? null
    : {
        ...{ id, type: "rope", path, rules },
        ...(pins?.length && { pins }),
        from: { at: from, body: a },
        to: { at: to, body: b },
      };
};
/** Whether something is fixed there: at the start of a line, or at its end. */
const isEnd = (share: number, end: 0 | 1) => Math.abs(share - end) < 0.02;

const linkOf = (
  id: string,
  path: XY[],
  rules: Rules,
  bodies: readonly Body[],
): Link | null => {
  if (rules.behaves === "rope") {
    return ropeOf(id, path, rules, bodies);
  }
  const [from, to] = [path[0], path[path.length - 1]];
  const straight = between(from, to);
  const { width, height } = boxOf(path);
  // it goes from one end to the other, and is no scribble
  const least = rules.behaves ? SHORTEST_TOLD : SHORTEST;
  if (straight < least || straight < 0.8 * Math.hypot(width, height)) {
    return null;
  }
  const link = {
    from: { at: from, body: holds(from, to, bodies) },
    to: { at: to, body: holds(to, from, bodies) },
  };
  if (link.from.body === link.to.body) {
    return null;
  }
  let way = 0;
  for (let i = 1; i < path.length; i++) {
    way += between(path[i - 1], path[i]);
  }
  const { behaves } = rules;
  const type =
    behaves === "rod" || behaves === "spring"
      ? behaves
      : way > ZIGZAG * straight
      ? "spring"
      : "rod";
  return { id, type, path, rules, ...link };
};

type Drawn = { id: string; path: XY[]; rules: Rules };
/** The things at both ends, if there are two. */
const pairOf = (path: XY[], bodies: readonly Body[]) => {
  const last = path.length - 1;
  // by hand, points lie too close to tell a direction
  const along = (from: number, by: 1 | -1) => {
    let i = from;
    while (path[i + by] && between(path[i], path[from]) < SHORTEST) {
      i += by;
    }
    return path[i];
  };
  const [a, b] = [
    holds(path[0], along(0, 1), bodies),
    holds(path[last], along(last, -1), bodies),
  ];
  return a === null || b === null || a === b ? null : ([a, b] as const);
};
/** For each line that is a rope over one, the wheel. */
const wheelsOf = (
  lines: readonly Drawn[],
  bodies: readonly Body[],
  grounds: readonly Ground[],
) => {
  const found = new Map<string, { id: string; middle: XY; radius: number }>();
  for (const { id, path, rules } of lines) {
    if (path.length < 3 || (rules.behaves ?? "rope") !== "rope") {
      continue;
    }
    const pair = pairOf(path, bodies);
    const wheel =
      pair &&
      [
        ...grounds.flatMap(({ id: own, round }) =>
          round ? [{ id: own, ...round }] : [],
        ),
        ...bodies.flatMap(({ ids: [own], middle, radius }, i) =>
          radius !== null && !pair.includes(i)
            ? [{ id: own, middle, radius }]
            : [],
        ),
      ].find((one) => passes(path, one));
    if (wheel) {
      found.set(id, wheel);
    }
  }
  return found;
};
const overWheel = (
  id: string,
  path: XY[],
  rules: Rules,
  bodies: readonly Body[],
  wheel: { middle: XY; radius: number },
): Link | null => {
  const pair = pairOf(path, bodies);
  const over = around(path, wheel);
  return (
    pair &&
    over && {
      ...{ id, type: "rope", path, over, rules },
      from: { at: path[0], body: pair[0] },
      to: { at: path[path.length - 1], body: pair[1] },
    }
  );
};

/** Texts that are in a group with a single body are its label. */
const labelsOf = (
  body: ExcalidrawElement,
  elements: readonly ExcalidrawElement[],
) =>
  elements.filter(
    (text) =>
      text.type === "text" &&
      !text.isDeleted &&
      (text.containerId === body.id ||
        (!text.containerId &&
          !!text.groupIds.length &&
          text.groupIds[0] === body.groupIds[0] &&
          elements.filter(
            (other) =>
              !other.isDeleted &&
              other.groupIds.includes(text.groupIds[0]) &&
              bodyOf(other),
          ).length === 1)),
  );

// ---- groups ----

/** the thinnest that a line of a group is, in units of the drawing */
const THIN = 4;

/** The strokes of a line, as thin boxes. */
const strokesOf = (path: readonly XY[], thick: number): Shape[] => {
  const points = path.filter((_, i) => i === 0);
  path.forEach((point, i) => {
    const far = between(point, points[points.length - 1]);
    if (far >= SHORTEST || (i === path.length - 1 && far > THIN)) {
      points.push(point);
    }
  });
  const half = Math.max(THIN, thick) / 2;
  return points.slice(1).map((to, i) => {
    const from = points[i];
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const long = between(from, to) / 2;
    return {
      middle: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2],
      radius: null,
      corners: (
        [
          [-long, -half],
          [long, -half],
          [long, half],
          [-long, half],
        ] as XY[]
      ).map((corner) => turn(corner, [0, 0], angle)),
    };
  });
};

/** One body of many shapes; what lies in another one adds nothing to it. */
const joined = (shapes: readonly Shape[]): Shape & Pick<Body, "parts"> => {
  const parts = shapes.filter(
    (one, i) =>
      !shapes.some(
        (other, k) =>
          other !== one &&
          edgeOf(one).every((point) => outside(point, other) < THIN) &&
          // of two that are the same, one stays
          (areaOf(other) > areaOf(one) ||
            (areaOf(other) === areaOf(one) && k < i)),
      ),
  );
  return wholeOf(parts);
};

/** kg: what was said, or as it was drawn. */
export const massOf = ({ parts, rules, ...shape }: Body) => {
  const { mass, density, depth = DEPTH, weight = 1 } = rules;
  const each = density === undefined ? weight : density * depth;
  const area = (parts ?? [shape]).reduce((sum, part) => sum + areaOf(part), 0);
  return mass ?? (each * area) / METRE ** 2;
};

/** What isn't glued to its group, as it has a part of its own. */
const isApart = ({ behaves }: Rules) =>
  behaves !== undefined && behaves !== "moves" && behaves !== "stays";

/**
 * The groups that move, each as one body: those with something in them that
 * would fall, and nothing that has to stay.
 */
const gluedOf = (
  chosen: readonly ExcalidrawElement[],
  elements: readonly ExcalidrawElement[],
) => {
  const groups = new Map<string, ExcalidrawElement[]>();
  for (const element of chosen) {
    const group = element.groupIds?.[element.groupIds.length - 1];
    if (group && !isApart(readRules(element))) {
      groups.set(group, [...(groups.get(group) ?? []), element]);
    }
  }
  const found = new Map<ExcalidrawElement, Body>();
  const members = new Set<ExcalidrawElement>();
  /** glued to something that is fixed */
  const fixed = new Set<ExcalidrawElement>();
  for (const [group, all] of groups) {
    const told = all.map((element) => ({
      ...{ element, rules: readRules(element), shape: bodyOf(element) },
    }));
    const falls = told.filter(
      ({ element, rules, shape }) =>
        shape && (rules.behaves === "moves" || !isFlat(element)),
    );
    const isLine = ({ type }: ExcalidrawElement) =>
      type === "line" || type === "freedraw";
    if (
      told.some(
        ({ element, rules, shape }) =>
          shape &&
          (rules.behaves === "stays" ||
            (rules.behaves === undefined && element.locked)),
      )
    ) {
      all.forEach((element) => fixed.add(element));
      continue;
    }
    if (
      !falls.length ||
      told.filter(({ element, shape }) => shape || isLine(element)).length < 2
    ) {
      continue;
    }
    // where it was said how heavy they are, each keeps its own weight
    const isTold = told.some(({ shape, rules }) => shape && rules.mass);
    const kinds = new Set(
      told.flatMap(({ shape, rules }) =>
        shape && rules.density !== undefined ? [rules.density] : [],
      ),
    );
    const isUneven = isTold || kinds.size > 1;
    /** of what nobody said more about is as the first that something is known of */
    const weighing = (rules: Rules): Rules =>
      isTold ? rules : { density: [...kinds][0], ...rules };
    const shapes = told.flatMap(({ element, rules, shape }) => {
      const path = pathOf(element);
      const own = shape && { ...shape, ids: [], rules: weighing(rules) };
      return own && isUneven
        ? partsOf(shape).map((part) => ({
            ...part,
            heavy:
              (massOf(own) * METRE ** 2) /
              partsOf(shape).reduce((sum, one) => sum + areaOf(one), 0),
          }))
        : shape
        ? partsOf(shape)
        : path && path.length > 1 && rules.collides !== false
        ? strokesOf(path, element.strokeWidth ?? 0).map((part) =>
            isUneven ? { ...part, heavy: 0 } : part,
          )
        : [];
    });
    // the masses that were said add up; a shape without one weighs as drawn
    const mass = isUneven
      ? told.reduce(
          (sum, { shape, rules }) =>
            shape
              ? sum + massOf({ ...shape, ids: [], rules: weighing(rules) })
              : sum,
          0,
        )
      : undefined;
    const ids = new Set(all.map(({ id }) => id));
    const first = falls[0].element;
    found.set(first, {
      ids: [
        first.id,
        ...elements
          .filter(
            (one) =>
              one !== first &&
              !one.isDeleted &&
              (ids.has(one.id) ||
                (one.type === "text" &&
                  (one.groupIds?.includes(group) ||
                    (!!one.containerId && ids.has(one.containerId))))),
          )
          .map(({ id }) => id),
      ],
      // one thing is of one kind: what was said of its first counts first
      rules: Object.assign(
        {},
        ...told.map(({ rules }) => rules).reverse(),
        readRules(first),
        mass !== undefined && { mass },
      ),
      ...joined(shapes),
    });
    all.forEach((element) => members.add(element));
  }
  return { found, members, fixed };
};

/** Flat boxes on a hinge: arms, unless it holds something else there. */
const armsOf = (chosen: readonly ExcalidrawElement[]) => {
  const all = chosen.flatMap((element) => {
    const body = bodyOf(element);
    const { behaves } = readRules(element);
    return body ? [{ element, body, behaves }] : [];
  });
  const found = new Set<ExcalidrawElement>();
  for (const { behaves, body: pin } of all) {
    if (behaves !== "hinge") {
      continue;
    }
    const below = all.filter(
      (one) =>
        !one.element.locked &&
        (one.behaves === undefined || one.behaves === "moves") &&
        !outside(pin.middle, one.body),
    );
    const last = below[below.length - 1];
    if (
      last &&
      below.every((one) => one.behaves === undefined && isFlat(one.element))
    ) {
      found.add(last.element);
    }
  }
  return found;
};

/**
 * The selected things as a scene, if anything in it can happen. `most`: more
 * than a selection may have, for one that was made to be a scene; there
 * things may also fall with nothing below them.
 */
export const findScene = (
  elements: readonly ExcalidrawElement[],
  selected: Readonly<Record<string, boolean>>,
  most?: number,
): Scene | null => {
  const chosen = elements.filter(
    (element) => selected[element.id] && !element.isDeleted,
  );
  if (
    chosen.length < (most === undefined ? 2 : 1) ||
    chosen.length > (most ?? MOST)
  ) {
    return null;
  }
  const bodies: Body[] = [];
  const grounds: Ground[] = [];
  const fluids: Fluid[] = [];
  const fields: Fluid[] = [];
  const hinges: { id: string; at: XY; rules: Rules }[] = [];
  const paths: { id: string; path: XY[]; stays: boolean; rules: Rules }[] = [];
  const arms = armsOf(chosen);
  const glued = gluedOf(chosen, elements);
  for (const element of chosen) {
    if (glued.members.has(element)) {
      const whole = glued.found.get(element);
      if (whole) {
        bodies.push(whole);
      }
      continue;
    }
    const body = bodyOf(element);
    const edge = body?.parts
      ? clockwise(pathOf(element)!)
      : body
      ? edgeOf(body)
      : [];
    const rules = readRules(element);
    const { behaves } = rules;
    const stays =
      glued.fixed.has(element) ||
      behaves === "stays" ||
      (behaves === undefined && element.locked);
    if (body && behaves === "hinge") {
      hinges.push({ id: element.id, at: body.middle, rules });
    } else if (body && behaves === "fluid") {
      fluids.push({ id: element.id, points: edge, rules });
    } else if (body && behaves === "field") {
      fields.push({ id: element.id, points: edge, rules });
    } else if (
      body &&
      (stays || (behaves !== "moves" && isFlat(element) && !arms.has(element)))
    ) {
      const { middle, radius } = body;
      grounds.push({
        id: element.id,
        rules,
        shape: true,
        points: edge,
        closed: true,
        ...(radius !== null && { round: { middle, radius } }),
      });
    } else if (body) {
      bodies.push({
        ids: [element.id, ...labelsOf(element, elements).map(({ id }) => id)],
        rules,
        ...body,
      });
    } else {
      const path = pathOf(element);
      if (path && behaves === "fluid" && isClosed(path)) {
        fluids.push({ id: element.id, points: clockwise(path), rules });
      } else if (path && path.length > 1) {
        paths.push({ id: element.id, path, stays, rules });
      }
    }
  }
  const wheels = wheelsOf(
    paths.filter(({ stays }) => !stays),
    bodies,
    grounds,
  );
  for (const wheel of wheels.values()) {
    // a rope lies on it: it hangs there, and doesn't fall
    const index = bodies.findIndex(({ ids }) => ids[0] === wheel.id);
    if (index >= 0) {
      const [{ ids, rules, ...shape }] = bodies.splice(index, 1);
      grounds.push({
        ...{ id: ids[0], rules, shape: true, closed: true },
        points: edgeOf(shape),
        round: wheel,
      });
    }
  }
  const links: Link[] = [];
  /** those with an end at no body, until it is known what stays */
  const open: Link[] = [];
  const asGround = ({
    id,
    path,
    rules,
  }: Pick<Link, "id" | "path" | "rules">) => ({
    id,
    points: path,
    closed: isClosed(path),
    shape: false,
    rules,
  });
  for (const { id, path, stays, rules } of paths) {
    const wheel = wheels.get(id);
    const link = stays
      ? null
      : wheel
      ? overWheel(id, path, rules, bodies, wheel)
      : linkOf(id, path, rules, bodies);
    if (
      link &&
      !link.over &&
      (link.from.body === null || link.to.body === null)
    ) {
      open.push(link);
    } else if (link) {
      links.push(link);
    } else {
      grounds.push(asGround({ id, path, rules }));
    }
  }
  const still = [...grounds];
  /** whether there is something at a place that stays */
  const isHeld = (at: XY) =>
    lineAt({ bodies: [], links: [], grounds: still }, at, NEAR) !== null ||
    still.some(({ points, closed }) => closed && isWithin(at, points)) ||
    hinges.some((hinge) => between(hinge.at, at) <= 2 * NEAR);
  for (const link of open) {
    const { behaves, fixed } = link.rules;
    const [from, to] = ([0, 1] as const).map((i): End => {
      const end = i ? link.to : link.from;
      if (end.body !== null) {
        return end;
      }
      const hung = isHeld(end.at);
      // where nobody said what is fixed, only a plain line is loose
      const isFixed = fixed
        ? fixed.some((share) => isEnd(share, i))
        : behaves !== undefined || link.type === "spring";
      return {
        ...end,
        ...(hung && { hung }),
        ...(!hung && !isFixed && { free: true }),
      };
    });
    if (behaves === undefined && (from.free || to.free)) {
      grounds.push({ ...asGround(link), loose: true });
    } else {
      links.push({ ...link, from, to });
    }
  }
  const pins = pinsOf(hinges, bodies);
  const gears = gearsOf(pins, bodies);
  // a liquid that flows moves by itself
  const flows = fluids.some(({ rules }) => rules.flows);
  return (bodies.length || links.length || flows) &&
    (most !== undefined ||
      links.length ||
      grounds.length ||
      fluids.length ||
      fields.length ||
      pins.length ||
      areStacked(bodies))
    ? {
        ...{ bodies, links, grounds },
        ...(fluids.length && { fluids }),
        ...(fields.length && { fields }),
        ...(pins.length && { pins }),
        ...(gears.length && { gears }),
      }
    : null;
};

/** One is drawn on another: then the upper one may be a hinge. */
export const areStacked = (bodies: readonly Body[]) =>
  bodies.some((above, i) =>
    bodies.slice(0, i).some((below) => !outside(above.middle, below)),
  );
/** Each holds the upper two bodies it lies on, or the only one to the page. */
const pinsOf = (
  drawn: readonly { id: string; at: XY; rules: Rules }[],
  bodies: readonly Body[],
) =>
  drawn.flatMap(({ id, at, rules }): Pin[] => {
    const below = bodies.flatMap((body, i) => (outside(at, body) ? [] : [i]));
    const body = below.pop();
    return body === undefined
      ? []
      : [{ ...{ id, at, body, rules }, on: below.pop() ?? null }];
  });
const gearsOf = (pins: readonly Pin[], bodies: readonly Body[]) => {
  const turning = pins.flatMap(({ on, body }, pin) => {
    const { middle, radius, rules } = bodies[body];
    return on === null && radius !== null && rules.teeth
      ? [{ pin, body, middle, radius, teeth: rules.teeth }]
      : [];
  });
  return turning.flatMap((a, i) =>
    turning.slice(i + 1).flatMap((b): Gears[] => {
      const away = between(a.middle, b.middle) - a.radius - b.radius;
      return a.body !== b.body && Math.abs(away) <= NEAR
        ? [{ pins: [a.pin, b.pin], ratio: b.teeth / a.teeth }]
        : [];
    }),
  );
};

/** What is at a place, or within `miss` of it, as it was drawn. */
export const lineAt = (
  { links, grounds, fluids = [], fields = [] }: Scene,
  point: XY,
  miss: number,
): string | null => {
  const lines = [
    ...grounds.map(({ id, points, closed }) => ({
      id,
      path: closed ? [...points, points[0]] : points,
    })),
    ...[...fluids, ...fields].map(({ id, points }) => ({
      id,
      path: [...points, points[0]],
    })),
    ...links,
  ];
  let found: string | null = null;
  let least = miss;
  for (const { id, path } of lines) {
    for (let i = 1; i < path.length; i++) {
      const [[ax, ay], [bx, by]] = [path[i - 1], path[i]];
      const [dx, dy] = [bx - ax, by - ay];
      const along = Math.max(
        0,
        Math.min(
          1,
          ((point[0] - ax) * dx + (point[1] - ay) * dy) /
            (dx * dx + dy * dy || 1),
        ),
      );
      const away = between(point, [ax + along * dx, ay + along * dy]);
      if (away <= least) {
        [found, least] = [id, away];
      }
    }
  }
  return found;
};
