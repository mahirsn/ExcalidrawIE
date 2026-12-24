/**
 * What drawn things are when they move. Circles and boxes fall; a line that
 * points at one is a rod, a zigzag a spring; any other line stays where it is
 * and they roll on it, like closed shapes of lines, flat boxes and what is
 * locked. The rules of an element say it, where that isn't what is meant.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { around, passes } from "./pulley";
import { readRules } from "./rules";

import type { Rules } from "./rules";

export type XY = readonly [x: number, y: number];

export type Body = {
  /** the shape, and the text in it */
  ids: string[];
  middle: XY;
  /** of a circle; the corners of anything else, around the middle */
  radius: number | null;
  corners: XY[];
  rules: Rules;
};
/** An end of a rod or spring: on a body, or fixed where it is. */
export type End = { at: XY; body: number | null };
export type Link = {
  id: string;
  type: "rod" | "spring" | "rope";
  from: End;
  to: End;
  path: XY[];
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
  /** a full circle; one with something in it is a ring */
  round?: { middle: XY; radius: number };
  rules: Rules;
};
/** A liquid or a gas: it fills a shape without dents. */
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

const bodyOf = (
  element: ExcalidrawElement,
): Omit<Body, "ids" | "rules"> | null => {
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

type Shape = Pick<Body, "middle" | "radius" | "corners">;

/** Its outline where it was drawn. */
const edgeOf = ({ middle, radius, corners }: Shape): XY[] =>
  (radius === null
    ? corners
    : Array.from({ length: 24 }, (_, i): XY => {
        const at = (i / 24) * 2 * Math.PI;
        return [radius * Math.cos(at), radius * Math.sin(at)];
      })
  ).map(([x, y]) => [middle[0] + x, middle[1] + y]);

const isFlat = ({ width, height }: ExcalidrawElement) =>
  Math.max(width, height) > FLAT * Math.min(width, height);

/** How far a point is from the edge of a body; 0 inside. */
const outside = (point: XY, { middle, radius, corners }: Shape) => {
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

/** From the middle to the nearest edge. */
const reach = ({ radius, corners }: Body) =>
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
  bodies.forEach((body, i) => {
    const away = outside(end, body);
    const { middle } = body;
    // a ball that lies on a line touches it too, but beside its middle
    const beside =
      Math.abs(
        (end[0] - other[0]) * (middle[1] - other[1]) -
          (end[1] - other[1]) * (middle[0] - other[0]),
      ) / between(end, other);
    if (
      away <= least &&
      // what ends within a box is tied to it there, as a weight to a beam
      (beside < 0.6 * reach(body) || (body.radius === null && !away)) &&
      outside(other, body) > 0
    ) {
      [found, least] = [i, away];
    }
  });
  return found;
};

const linkOf = (
  id: string,
  path: XY[],
  rules: Rules,
  bodies: readonly Body[],
): Link | null => {
  const [from, to] = [path[0], path[path.length - 1]];
  const straight = between(from, to);
  const { width, height } = boxOf(path);
  // it goes from one end to the other, and is no scribble
  if (straight < SHORTEST || straight < 0.8 * Math.hypot(width, height)) {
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
    behaves === "rod" || behaves === "spring" || behaves === "rope"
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
  for (const element of chosen) {
    const body = bodyOf(element);
    const rules = readRules(element);
    const { behaves } = rules;
    const stays =
      behaves === "stays" || (behaves === undefined && element.locked);
    if (body && behaves === "hinge") {
      hinges.push({ id: element.id, at: body.middle, rules });
    } else if (body && behaves === "fluid") {
      fluids.push({ id: element.id, points: edgeOf(body), rules });
    } else if (body && behaves === "field") {
      fields.push({ id: element.id, points: edgeOf(body), rules });
    } else if (
      body &&
      (stays || (behaves !== "moves" && isFlat(element) && !arms.has(element)))
    ) {
      const { middle, radius } = body;
      grounds.push({
        id: element.id,
        rules,
        shape: true,
        points: edgeOf(body),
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
      if (path && path.length > 1) {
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
  for (const { id, path, stays, rules } of paths) {
    const wheel = wheels.get(id);
    const link = stays
      ? null
      : wheel
      ? overWheel(id, path, rules, bodies, wheel)
      : linkOf(id, path, rules, bodies);
    if (link) {
      links.push(link);
    } else {
      grounds.push({
        id,
        points: path,
        closed: isClosed(path),
        shape: false,
        rules,
      });
    }
  }
  const pins = pinsOf(hinges, bodies);
  const gears = gearsOf(pins, bodies);
  return bodies.length &&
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
