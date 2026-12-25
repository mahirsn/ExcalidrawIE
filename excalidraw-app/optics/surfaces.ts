/**
 * The edges of drawn things as light meets them. Circles and ellipses are
 * reckoned as what they are; a line whose points lie on a circle is an arc
 * of it, so that three points or a stroke by hand make a curved mirror. Of
 * other curves the direction of the edge is taken between their points.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

export type XY = readonly [x: number, y: number];
export type Matrix = readonly [
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
];
export type Hit = {
  /** how far along the ray */
  far: number;
  /** straight away from the edge, one unit long; out of closed shapes */
  normal: XY;
  /** where on the edge, 0 to 1, for lines */
  along: number;
  /** 1: the normal is on the left of the line, as it was drawn from its first
   * point to its last, seen on the page; -1: on its right. Out of a closed
   * shape it is 1. */
  side: 1 | -1;
};
export type Surface = {
  /** The nearest place where a ray meets it, further than `least`. */
  hit(from: XY, way: XY, least: number): Hit | null;
  /** null for what has no inside */
  holds: ((point: XY) => boolean) | null;
};

/** points may lie this far from a circle, as a share of its radius */
const ROUND = 0.01;
/** a bend of more than this is a corner, in radians */
const CORNER = 0.45;

const minus = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]];
const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1];
const cross = (a: XY, b: XY) => a[0] * b[1] - a[1] * b[0];
const unit = (a: XY): XY => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long];
};
export const moved = ([a, b, c, d, e, f]: Matrix, [x, y]: XY): XY => [
  a * x + c * y + e,
  b * x + d * y + f,
];

const nearest = (hits: readonly (Hit | null)[]) =>
  hits.reduce<Hit | null>(
    (best, hit) => (hit && (!best || hit.far < best.far) ? hit : best),
    null,
  );

/** The points of an element, where it is now. */
export const pointsOf = (element: ExcalidrawElement, matrix: Matrix): XY[] => {
  const { x, y, width, height, angle } = element;
  const own: XY[] =
    "points" in element
      ? element.points.map((point): XY => [x + point[0], y + point[1]])
      : element.type === "diamond"
      ? [
          [x + width / 2, y],
          [x + width, y + height / 2],
          [x + width / 2, y + height],
          [x, y + height / 2],
        ]
      : [
          [x, y],
          [x + width, y],
          [x + width, y + height],
          [x, y + height],
        ];
  const [xs, ys] = [0, 1].map((i) => own.map((point) => point[i]));
  const middle = [xs, ys].map(
    (all) => (Math.min(...all) + Math.max(...all)) / 2,
  );
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return own.map(([px, py]) => {
    const [dx, dy] = [px - middle[0], py - middle[1]];
    return moved(matrix, [
      middle[0] + dx * cos - dy * sin,
      middle[1] + dx * sin + dy * cos,
    ]);
  });
};

/** The circle all points lie on, if there is one that is no straight line. */
export const circleOf = (points: readonly XY[]) => {
  if (points.length < 3) {
    return null;
  }
  const [a, b] = [points[0], points[points.length - 1]];
  const along = unit(minus(b, a));
  const off = points.map((point) => cross(along, minus(point, a)));
  const long = Math.hypot(...minus(b, a));
  const [i] = off.reduce(
    (best, value, k) =>
      Math.abs(value) > Math.abs(best[1]) ? [k, value] : best,
    [0, 0],
  );
  if (!i || Math.abs(off[i]) < 0.01 * long) {
    return null;
  }
  const [p, q] = [minus(points[i], a), minus(b, a)];
  const area = 2 * cross(p, q);
  if (!area) {
    return null;
  }
  const [pp, qq] = [dot(p, p), dot(q, q)];
  const middle: XY = [
    a[0] + (q[1] * pp - p[1] * qq) / area,
    a[1] + (p[0] * qq - q[0] * pp) / area,
  ];
  const radius = Math.hypot(...minus(a, middle));
  // what a hand draws is off by a unit or two, however small it is
  const most = Math.max(ROUND * radius, 1.5);
  return points.every(
    (point) => Math.abs(Math.hypot(...minus(point, middle)) - radius) <= most,
  )
    ? { middle, radius }
    : null;
};

/** An arc as so many points, whatever points it was drawn with. */
export const alongArc = (points: readonly XY[], count = 24): readonly XY[] => {
  const circle = circleOf(points);
  if (!circle) {
    return points;
  }
  const { middle, radius } = circle;
  const angles = points.map((point) =>
    Math.atan2(point[1] - middle[1], point[0] - middle[0]),
  );
  const sweep = angles.slice(1).reduce((sum, angle, i) => {
    const by = angle - angles[i];
    return sum + by - 2 * Math.PI * Math.round(by / (2 * Math.PI));
  }, 0);
  return Array.from({ length: count + 1 }, (_, i): XY => {
    const at = angles[0] + (sweep * i) / count;
    return [
      middle[0] + radius * Math.cos(at),
      middle[1] + radius * Math.sin(at),
    ];
  });
};

/**
 * The arc of a circle between two points: to the left of the way from the
 * first to the last if `radius` is above 0, less than half of a circle.
 */
export const arcBetween = (from: XY, to: XY, radius: number): XY[] => {
  const [dx, dy] = minus(to, from);
  const long = Math.hypot(dx, dy) || 1;
  const size = Math.max(Math.abs(radius), long / 2);
  const half = Math.asin(long / 2 / size);
  const middle = size * Math.cos(half);
  const left: XY = [dy / long, -dx / long];
  const COUNT = 12;
  return Array.from({ length: COUNT + 1 }, (_, i): XY => {
    const at = half * ((2 * i) / COUNT - 1);
    const along = long / 2 + size * Math.sin(at);
    const off = (size * Math.cos(at) - middle) * Math.sign(radius);
    return [
      from[0] + (dx / long) * along + left[0] * off,
      from[1] + (dy / long) * along + left[1] * off,
    ];
  });
};

/** Both places where a ray meets a circle about the origin of size 1. */
const onUnit = (from: XY, way: XY): number[] => {
  const [a, b, c] = [dot(way, way), dot(from, way), dot(from, from) - 1];
  const root = b * b - a * c;
  if (root < 0) {
    return [];
  }
  // of two ways to write it, the one that loses nothing
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(root));
  return (q ? [q / a, c / q] : [0]).sort((one, two) => one - two);
};

const arcOf = (
  points: readonly XY[],
  { middle, radius }: { middle: XY; radius: number },
): Surface => {
  const angleOf = (point: XY) =>
    Math.atan2(point[1] - middle[1], point[0] - middle[0]);
  const whole = 2 * Math.PI;
  const turn = (angle: number) => ((angle % whole) + whole) % whole;
  // summed from point to point, as an arc may be more than half a circle
  const [first] = points;
  let sweep = 0;
  for (let i = 1; i < points.length; i++) {
    const by = turn(angleOf(points[i]) - angleOf(points[i - 1]));
    sweep += by > Math.PI ? by - whole : by;
  }
  const start = angleOf(first);
  return {
    holds: null,
    hit: (from, way, least) => {
      const [x, y] = minus(from, middle);
      const scaled: XY = [x / radius, y / radius];
      for (const share of onUnit(scaled, [way[0] / radius, way[1] / radius])) {
        if (share <= least) {
          continue;
        }
        const at: XY = [x + way[0] * share, y + way[1] * share];
        const by = turn(Math.atan2(at[1], at[0]) - start);
        const along = (sweep < 0 ? by - whole : by) / sweep;
        // from the end round to the start again it isn't there
        const isOn = along <= 1 || along >= whole / Math.abs(sweep) - 1e-9;
        if (isOn) {
          return {
            ...{ far: share, normal: unit(at), along: Math.min(1, along) },
            side: sweep < 0 ? -1 : 1,
          };
        }
      }
      return null;
    },
  };
};

const ellipseOf = (
  { x, y, width, height, angle }: ExcalidrawElement,
  matrix: Matrix,
): Surface => {
  const middle = moved(matrix, [x + width / 2, y + height / 2]);
  const scale = Math.hypot(matrix[0], matrix[1]);
  const turned = angle + Math.atan2(matrix[1], matrix[0]);
  const [cos, sin] = [Math.cos(turned), Math.sin(turned)];
  const [rx, ry] = [(width * scale) / 2 || 1, (height * scale) / 2 || 1];
  /** seen from it, where it is a circle of size 1 */
  const inside = ([dx, dy]: XY): XY => [
    (dx * cos + dy * sin) / rx,
    (dy * cos - dx * sin) / ry,
  ];
  return {
    holds: (point) => Math.hypot(...inside(minus(point, middle))) < 1,
    hit: (from, way, least) => {
      const own = inside(minus(from, middle));
      const goes = inside(way);
      const far = onUnit(own, goes).find((share) => share > least);
      if (far === undefined) {
        return null;
      }
      const [u, v] = [
        (own[0] + goes[0] * far) / rx,
        (own[1] + goes[1] * far) / ry,
      ];
      return {
        far,
        normal: unit([u * cos - v * sin, u * sin + v * cos]),
        ...{ along: 0, side: 1 },
      };
    },
  };
};

export const pathOf = (given: readonly XY[], isClosed: boolean): Surface => {
  // one after the other in the same place has no direction
  const points = given.filter(
    (point, i) => !i || Math.hypot(...minus(point, given[i - 1])) > 1e-6,
  );
  if (
    isClosed &&
    points.length > 2 &&
    Math.hypot(...minus(points[0], points[points.length - 1])) < 1e-6
  ) {
    points.pop();
  }
  const count = isClosed ? points.length : points.length - 1;
  const pieces = Array.from({ length: Math.max(0, count) }, (_, i) => {
    const [a, b] = [points[i], points[(i + 1) % points.length]];
    return { a, way: minus(b, a) };
  });
  const area = pieces.reduce((sum, { a, way }) => sum + cross(a, way), 0);
  const side = area < 0 ? -1 : 1;
  const normals = pieces.map(({ way }) =>
    unit([way[1] * side, -way[0] * side]),
  );
  /** where two pieces of a curve meet, the edge looks between them */
  const shared = (i: number, k: number): XY => {
    const [one, two] = [normals[i], normals[k]];
    return !two || Math.acos(Math.min(1, dot(one, two))) > CORNER
      ? one
      : unit([one[0] + two[0], one[1] + two[1]]);
  };
  const last = pieces.length - 1;
  const ends = pieces.map((_, i) => [
    shared(i, i ? i - 1 : isClosed ? last : -1),
    shared(i, i < last ? i + 1 : isClosed ? 0 : -1),
  ]);
  return {
    holds: isClosed
      ? ([x, y]) => {
          let isIn = false;
          for (const { a, way } of pieces) {
            const [begins, ends] = [a[1] > y, a[1] + way[1] > y];
            if (begins !== ends && x < a[0] + ((y - a[1]) / way[1]) * way[0]) {
              isIn = !isIn;
            }
          }
          return isIn;
        }
      : null,
    hit: (from, way, least) =>
      nearest(
        pieces.map(({ a, way: along }, i) => {
          const all = cross(way, along);
          if (!all) {
            return null;
          }
          const off = minus(a, from);
          const far = cross(off, along) / all;
          const share = cross(off, way) / all;
          if (far <= least || share < 0 || share > 1) {
            return null;
          }
          const [one, two] = ends[i];
          return {
            far,
            normal: unit([
              one[0] + (two[0] - one[0]) * share,
              one[1] + (two[1] - one[1]) * share,
            ]),
            along: (i + share) / pieces.length,
            side: isClosed ? 1 : side,
          };
        }),
      ),
  };
};

export const surfaceOf = (
  element: ExcalidrawElement,
  matrix: Matrix,
): Surface => {
  if (element.type === "ellipse") {
    return ellipseOf(element, matrix);
  }
  const points = pointsOf(element, matrix);
  const isLine = "points" in element;
  const long = points.reduce(
    (sum, point, i) =>
      i ? sum + Math.hypot(...minus(point, points[i - 1])) : 0,
    0,
  );
  const gap = Math.hypot(...minus(points[0], points[points.length - 1]));
  const isClosed =
    !isLine || (points.length > 3 && gap < Math.min(12, 0.1 * long));
  const circle = isClosed ? null : circleOf(points);
  return circle ? arcOf(points, circle) : pathOf(points, isClosed);
};
