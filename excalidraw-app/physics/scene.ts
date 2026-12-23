/**
 * What drawn things are when they move. Circles and boxes fall; a line that
 * points at one is a rod, a zigzag a spring; any other line stays where it is
 * and they roll on it, like closed shapes of lines, flat boxes and what is
 * locked.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

export type XY = readonly [x: number, y: number];

export type Body = {
  /** the shape, and the text in it */
  ids: string[];
  middle: XY;
  /** of a circle; the corners of anything else, around the middle */
  radius: number | null;
  corners: XY[];
};
/** An end of a rod or spring: on a body, or fixed where it is. */
export type End = { at: XY; body: number | null };
export type Link = {
  id: string;
  type: "rod" | "spring";
  from: End;
  to: End;
};
export type Ground = { points: XY[]; closed: boolean };
export type Scene = { bodies: Body[]; links: Link[]; grounds: Ground[] };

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

const bodyOf = (element: ExcalidrawElement): Omit<Body, "ids"> | null => {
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
  if (Math.min(width, height) < 4) {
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

const isFlat = ({ width, height }: ExcalidrawElement) =>
  Math.max(width, height) > FLAT * Math.min(width, height);

/** How far a point is from the edge of a body; 0 inside. */
const outside = (point: XY, { middle, radius, corners }: Body) => {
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
  let found: number | null = null;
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
      beside < 0.6 * reach(body) &&
      outside(other, body) > 0
    ) {
      [found, least] = [i, away];
    }
  });
  return found;
};

const linkOf = (
  id: string,
  path: readonly XY[],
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
  return { id, type: way > ZIGZAG * straight ? "spring" : "rod", ...link };
};

/** The selected things as a scene, if anything in it can happen. */
export const findScene = (
  elements: readonly ExcalidrawElement[],
  selected: Readonly<Record<string, boolean>>,
): Scene | null => {
  const chosen = elements.filter(
    (element) => selected[element.id] && !element.isDeleted,
  );
  if (chosen.length < 2 || chosen.length > MOST) {
    return null;
  }
  const bodies: Body[] = [];
  const grounds: Ground[] = [];
  const paths: { id: string; path: XY[]; locked: boolean }[] = [];
  for (const element of chosen) {
    const body = bodyOf(element);
    if (body && (element.locked || isFlat(element))) {
      const { middle, radius, corners } = body;
      const edge =
        radius === null
          ? corners
          : Array.from({ length: 24 }, (_, i): XY => {
              const at = (i / 24) * 2 * Math.PI;
              return [radius * Math.cos(at), radius * Math.sin(at)];
            });
      grounds.push({
        points: edge.map(([x, y]) => [middle[0] + x, middle[1] + y]),
        closed: true,
      });
    } else if (body) {
      const texts = elements.filter(
        (text) =>
          text.type === "text" &&
          !text.isDeleted &&
          text.containerId === element.id,
      );
      bodies.push({ ids: [element.id, ...texts.map(({ id }) => id)], ...body });
    } else {
      const path = pathOf(element);
      if (path && path.length > 1) {
        paths.push({ id: element.id, path, locked: element.locked });
      }
    }
  }
  const links: Link[] = [];
  for (const { id, path, locked } of paths) {
    const link = locked ? null : linkOf(id, path, bodies);
    if (link) {
      links.push(link);
    } else {
      grounds.push({ points: path, closed: isClosed(path) });
    }
  }
  return bodies.length && (links.length || grounds.length)
    ? { bodies, links, grounds }
    : null;
};
