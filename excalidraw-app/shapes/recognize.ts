/**
 * What shape a hand-drawn stroke was meant as: a line, an arrow, a triangle
 * or another polygon, a rectangle at any angle, a circle or an ellipse.
 * Plain geometry, without the editor.
 */
export type Point = readonly [x: number, y: number];

type Box = {
  /** the middle */
  x: number;
  y: number;
  width: number;
  height: number;
  /** radians */
  angle: number;
};

type Ends = readonly [Point, Point];

export type Shape =
  | { type: "line"; points: Ends }
  | { type: "arrow"; points: Ends }
  | { type: "polygon"; points: readonly Point[] }
  | ({ type: "rectangle" } & Box)
  | ({ type: "ellipse" } & Box);

const SAMPLES = 96;
const DEGREE = Math.PI / 180;

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const pathLength = (points: readonly Point[]) => {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += distance(points[i - 1], points[i]);
  }
  return length;
};

/** Evenly spaced along the stroke, whatever the speed of the hand. */
const resample = (points: readonly Point[], count: number): Point[] => {
  const step = pathLength(points) / (count - 1);
  const result: Point[] = [points[0]];
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const length = distance(a, b);
    while (
      result.length < count - 1 &&
      walked + length >= step * result.length
    ) {
      const t = length ? (step * result.length - walked) / length : 0;
      result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    walked += length;
  }
  result.push(points[points.length - 1]);
  return result;
};

const distanceToSegment = (p: Point, a: Point, b: Point) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const squared = dx * dx + dy * dy;
  const t = squared
    ? Math.max(
        0,
        Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / squared),
      )
    : 0;
  return distance(p, [a[0] + dx * t, a[1] + dy * t]);
};

const middleOf = (points: readonly Point[]): Point => [
  points.reduce((sum, [x]) => sum + x, 0) / points.length,
  points.reduce((sum, [, y]) => sum + y, 0) / points.length,
];

/** The direction points stretch in, and their extent along and across it. */
const principalAxis = (points: readonly Point[]) => {
  const [cx, cy] = middleOf(points);
  let [xx, yy, xy] = [0, 0, 0];
  for (const [x, y] of points) {
    xx += (x - cx) ** 2;
    yy += (y - cy) ** 2;
    xy += (x - cx) * (y - cy);
  }
  return Math.atan2(2 * xy, xx - yy) / 2;
};

/** The box around points, at an angle. */
const boxAt = (points: readonly Point[], angle: number): Box => {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const along = points.map(([x, y]) => x * cos + y * sin);
  const across = points.map(([x, y]) => y * cos - x * sin);
  const [u1, u2] = [Math.min(...along), Math.max(...along)];
  const [v1, v2] = [Math.min(...across), Math.max(...across)];
  const [u, v] = [(u1 + u2) / 2, (v1 + v2) / 2];
  return {
    x: u * cos - v * sin,
    y: u * sin + v * cos,
    width: u2 - u1,
    height: v2 - v1,
    angle,
  };
};

/** An angle a little off the horizontal or vertical is meant as that. */
const straighten = (angle: number, within: number) => {
  const nearest = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
  return Math.abs(angle - nearest) < within ? nearest : angle;
};

/** Turns a box by quarters to an angle in (-45°, 45°]. */
const upright = (box: Box): Box => {
  const quarters = Math.round(box.angle / (Math.PI / 2));
  const angle = box.angle - quarters * (Math.PI / 2);
  return quarters % 2
    ? { ...box, width: box.height, height: box.width, angle }
    : { ...box, angle };
};

/** Nearly equal sides are meant equal: a square, a circle. */
const evenOut = (box: Box, ratio: number): Box => {
  const [short, long] = [box.width, box.height].sort((a, b) => a - b);
  const size = (short + long) / 2;
  return short / long > ratio ? { ...box, width: size, height: size } : box;
};

const lineOf = (type: "line" | "arrow", from: Point, to: Point): Shape => {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const straight = straighten(angle, 4 * DEGREE);
  const length = distance(from, to);
  return {
    type,
    points: [
      from,
      straight === angle
        ? to
        : [
            from[0] + Math.cos(straight) * length,
            from[1] + Math.sin(straight) * length,
          ],
    ],
  };
};

const recognizeOpen = (points: readonly Point[]): Shape | null => {
  const start = points[0];
  const end = points[points.length - 1];
  // the first time it gets there: drawing the head goes over the tip again
  const farthest = Math.max(...points.map((point) => distance(start, point)));
  const tip = points.findIndex(
    (point) => distance(start, point) > farthest * 0.97,
  );
  const length = distance(start, points[tip]);
  const strays = (from: number, to: number, a: Point, b: Point) =>
    Math.max(
      ...points.slice(from, to + 1).map((p) => distanceToSegment(p, a, b)),
    );

  if (strays(0, points.length - 1, start, end) < length * 0.09) {
    return lineOf("line", start, end);
  }
  // an arrow: straight to the tip, then back and forth for the head
  const head = points.slice(tip);
  const headLength = pathLength(head);
  if (
    strays(0, tip, start, points[tip]) < length * 0.08 &&
    headLength > length * 0.08 &&
    headLength < length * 1.6 &&
    head.every((point) => distance(point, points[tip]) < length * 0.45)
  ) {
    return lineOf("arrow", start, points[tip]);
  }
  return null;
};

/** The corners of a closed outline (Douglas-Peucker, from two far points). */
const cornersOf = (loop: readonly Point[], tolerance: number): number[] => {
  const middle = middleOf(loop);
  const farthestFrom = (from: Point) =>
    loop.reduce(
      (best, point, i) =>
        distance(point, from) > distance(loop[best], from) ? i : best,
      0,
    );
  const first = farthestFrom(middle);
  const second = farthestFrom(loop[first]);
  const n = loop.length;
  const corners = new Set([first, second]);
  const split = (from: number, to: number) => {
    let [worst, at] = [tolerance, -1];
    for (let i = from + 1; i < to; i++) {
      const d = distanceToSegment(loop[i % n], loop[from % n], loop[to % n]);
      if (d > worst) {
        [worst, at] = [d, i];
      }
    }
    if (at >= 0) {
      corners.add(at % n);
      split(from, at);
      split(at, to);
    }
  };
  split(first, second > first ? second : second + n);
  split(second, first > second ? first : first + n);

  // corners that hardly turn, or crowd another one, are wobble
  const result = [...corners].sort((a, b) => a - b);
  for (let i = 0; i < result.length && result.length > 3; ) {
    const count = result.length;
    const a = loop[result[(i - 1 + count) % count]];
    const b = loop[result[i]];
    const c = loop[result[(i + 1) % count]];
    const turn = Math.abs(
      Math.atan2(
        (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]),
        (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]),
      ),
    );
    if (turn < 24 * DEGREE || distance(b, c) < tolerance * 1.7) {
      result.splice(i, 1);
      i = 0; // its neighbours turn differently now
    } else {
      i++;
    }
  }
  return result;
};

/** The line through the middle part of a side: corners are often rounded. */
const sideLine = (loop: readonly Point[], from: number, to: number) => {
  const n = loop.length;
  const count = ((to - from + n) % n) + 1;
  const trim = Math.floor(count * 0.2);
  const side: Point[] = [];
  for (let i = trim; i < count - trim; i++) {
    side.push(loop[(from + i) % n]);
  }
  if (side.length < 3) {
    side.splice(0, side.length, loop[from], loop[to]);
  }
  const angle = principalAxis(side);
  return { at: middleOf(side), angle };
};

const crossing = (
  a: ReturnType<typeof sideLine>,
  b: ReturnType<typeof sideLine>,
): Point | null => {
  const [ax, ay] = [Math.cos(a.angle), Math.sin(a.angle)];
  const [bx, by] = [Math.cos(b.angle), Math.sin(b.angle)];
  const cross = ax * by - ay * bx;
  if (Math.abs(cross) < 0.15) {
    return null;
  }
  const t = ((b.at[0] - a.at[0]) * by - (b.at[1] - a.at[1]) * bx) / cross;
  return [a.at[0] + ax * t, a.at[1] + ay * t];
};

const polygonOf = (loop: readonly Point[], size: number) => {
  const corners = cornersOf(loop, size * 0.065);
  if (corners.length < 3 || corners.length > 6) {
    return null;
  }
  const n = corners.length;
  const sides = corners.map((from, i) =>
    sideLine(loop, from, corners[(i + 1) % n]),
  );
  const points = corners.map((at, i): Point => {
    const exact = crossing(sides[(i - 1 + n) % n], sides[i]);
    return exact && distance(exact, loop[at]) < size * 0.15 ? exact : loop[at];
  });
  // a scribble turns both ways, or crosses itself
  const turns = points.map((b, i) => {
    const [a, c] = [points[(i - 1 + n) % n], points[(i + 1) % n]];
    const angle =
      Math.atan2(c[1] - b[1], c[0] - b[0]) -
      Math.atan2(b[1] - a[1], b[0] - a[0]);
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  });
  const turned = Math.abs(turns.reduce((sum, turn) => sum + turn, 0));
  if (
    turns.some((turn) => turn * turns[0] <= 0) ||
    Math.abs(turned - Math.PI * 2) > 0.1
  ) {
    return null;
  }
  const error =
    loop.reduce(
      (sum, p) =>
        sum +
        Math.min(
          ...points.map((a, i) => distanceToSegment(p, a, points[(i + 1) % n])),
        ),
      0,
    ) /
    loop.length /
    size;
  return { points, error };
};

const ellipseOf = (loop: readonly Point[], size: number) => {
  const box = boxAt(loop, principalAxis(loop));
  const even = evenOut(box, 0.86);
  const shape =
    even !== box
      ? evenOut(boxAt(loop, 0), 0.8)
      : upright(boxAt(loop, straighten(box.angle, 10 * DEGREE)));
  const [cos, sin] = [Math.cos(shape.angle), Math.sin(shape.angle)];
  const [a, b] = [shape.width / 2, shape.height / 2];
  const error =
    loop.reduce((sum, [px, py]) => {
      const [x, y] = [px - shape.x, py - shape.y];
      const radius = Math.hypot(
        (x * cos + y * sin) / a,
        (y * cos - x * sin) / b,
      );
      return sum + Math.abs(radius - 1);
    }, 0) / loop.length;
  return { shape, error: (error * (a + b)) / 2 / size };
};

/** Four corners that are nearly right: a rectangle, at its own angle. */
const rectangleOf = (corners: readonly Point[]): Box | null => {
  if (corners.length !== 4) {
    return null;
  }
  const side = (i: number) => {
    const [a, b] = [corners[i % 4], corners[(i + 1) % 4]];
    return {
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
      length: distance(a, b),
    };
  };
  const sides = [0, 1, 2, 3].map(side);
  // how far each side is from the first one's direction, in right angles
  let [turned, weight] = [0, 0];
  for (const { angle, length } of sides) {
    const off = angle - sides[0].angle;
    const rest = off - Math.round(off / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(rest) > 17 * DEGREE) {
      return null;
    }
    turned += rest * length;
    weight += length;
  }
  const angle = straighten(sides[0].angle + turned / weight, 8 * DEGREE);
  const [x, y] = middleOf(corners);
  return evenOut(
    upright({
      x,
      y,
      width: (sides[0].length + sides[2].length) / 2,
      height: (sides[1].length + sides[3].length) / 2,
      angle,
    }),
    0.9,
  );
};

/** Sides that are nearly level or upright become so. */
const levelSides = (corners: readonly Point[]): Point[] => {
  const points = corners.map(([x, y]) => [x, y] as [number, number]);
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const [dx, dy] = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
    if (dy < dx * 0.12) {
      a[1] = b[1] = (a[1] + b[1]) / 2;
    } else if (dx < dy * 0.12) {
      a[0] = b[0] = (a[0] + b[0]) / 2;
    }
  });
  return points;
};

const recognizeClosed = (loop: readonly Point[], size: number) => {
  const polygon = polygonOf(loop, size);
  const ellipse = ellipseOf(loop, size);
  const best = Math.min(polygon?.error ?? Infinity, ellipse.error);
  if (best > 0.045) {
    return null;
  }
  if (polygon && polygon.error === best) {
    const rectangle = rectangleOf(polygon.points);
    return rectangle
      ? ({ type: "rectangle", ...rectangle } as const)
      : ({ type: "polygon", points: levelSides(polygon.points) } as const);
  }
  return { type: "ellipse", ...ellipse.shape } as const;
};

/** `null` when the stroke isn't clearly one of the shapes. */
export const recognizeStroke = (stroke: readonly Point[]): Shape | null => {
  if (stroke.length < 3 || !pathLength(stroke)) {
    return null;
  }
  const points = resample(stroke, SAMPLES);
  const box = boxAt(points, 0);
  const size = Math.hypot(box.width, box.height);
  const length = pathLength(points);

  // closed when the end comes back to the start, or goes a little past it
  const tail = Math.floor(SAMPLES * 0.7);
  let close = tail;
  for (let i = tail; i < points.length; i++) {
    if (distance(points[i], points[0]) < distance(points[close], points[0])) {
      close = i;
    }
  }
  if (
    length > size * 1.9 &&
    distance(points[close], points[0]) < Math.min(size * 0.28, length * 0.12)
  ) {
    return recognizeClosed(resample(points.slice(0, close + 1), SAMPLES), size);
  }
  return recognizeOpen(points);
};
