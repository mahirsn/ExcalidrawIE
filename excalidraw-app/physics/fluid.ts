/**
 * What a liquid or gas does to a body in it, by Archimedes and by the drag
 * that grows with the square of the speed. The part that is under is cut out
 * of the body's own outline, so a body floats as deep, tips and rights itself
 * by its shape and density alone.
 *
 * Everything here is in SI units, y down, the outlines clockwise on a screen.
 * A drawing has two dimensions: what is missing is the `depth` of a body.
 * Not reckoned: the surface stays where it is drawn, whatever dips in; the
 * water that is moved along has no mass of its own; nothing flows.
 */
export type Point = readonly [x: number, y: number];

/** the part of `shape` that lies within `area`; both without dents */
export const cutOut = (
  shape: readonly Point[],
  area: readonly Point[],
): readonly Point[] =>
  area.reduce<readonly Point[]>((left, [ax, ay], i) => {
    const [bx, by] = area[(i + 1) % area.length];
    const sides = left.map(
      ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax),
    );
    return left.flatMap((point, k): Point[] => {
      const last = (k + left.length - 1) % left.length;
      const [now, was] = [sides[k], sides[last]];
      const isIn = now >= 0;
      const wasIn = was >= 0;
      const own = isIn ? [point] : [];
      if (isIn === wasIn) {
        return own;
      }
      const share = was / (was - now);
      const [x, y] = left[last];
      return [[x + (point[0] - x) * share, y + (point[1] - y) * share], ...own];
    });
  }, shape);

/** Whether an outline that goes clockwise turns the other way somewhere. */
export const isDented = (shape: readonly Point[]) =>
  shape.some(([ax, ay], i) => {
    const [bx, by] = shape[(i + 1) % shape.length];
    const [cx, cy] = shape[(i + 2) % shape.length];
    const turn = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    return turn < -1e-9;
  });

export const isWithin = ([x, y]: Point, area: readonly Point[]) =>
  area.every(([ax, ay], i) => {
    const [bx, by] = area[(i + 1) % area.length];
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
  });

/** Its area and the middle of it. */
export const middleOf = (shape: readonly Point[]) => {
  let [twice, x, y] = [0, 0, 0];
  if (shape.length > 2) {
    // from a corner of its own: far from the middle of the drawing it would
    // lose digits
    const [ox, oy] = shape[0];
    for (let i = 1; i + 1 < shape.length; i++) {
      const [ax, ay] = [shape[i][0] - ox, shape[i][1] - oy];
      const [bx, by] = [shape[i + 1][0] - ox, shape[i + 1][1] - oy];
      const cross = ax * by - ay * bx;
      twice += cross;
      x += (cross * (ax + bx)) / 3;
      y += (cross * (ay + by)) / 3;
    }
    if (twice > 1e-12) {
      return { area: twice / 2, middle: [ox + x / twice, oy + y / twice] };
    }
  }
  return { area: 0, middle: shape[0] ?? [0, 0] };
};

/** How wide it is, seen from where it goes. */
export const across = (shape: readonly Point[], [vx, vy]: Point) => {
  const long = Math.hypot(vx, vy) || 1;
  let [least, most] = [Infinity, -Infinity];
  for (const [x, y] of shape) {
    const at = (x * -vy + y * vx) / long;
    least = Math.min(least, at);
    most = Math.max(most, at);
  }
  return Math.max(0, most - least);
};

const SIDES = 48;
/** a circle as an outline that has the same area */
export const roundOutline = (radius: number): Point[] => {
  const turn = (2 * Math.PI) / SIDES;
  const long = radius * Math.sqrt(turn / Math.sin(turn));
  return Array.from({ length: SIDES }, (_, i): Point => {
    const at = i * turn;
    return [long * Math.cos(at), long * Math.sin(at)];
  });
};
