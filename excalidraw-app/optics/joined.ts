/**
 * Glass that was drawn as several lines in one group: where their ends come
 * together they are the edge of one piece, each as exact as it is alone. An
 * end that meets no other one is told, as light would find no inside.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { alongArc, pathOf } from "./surfaces";

import type { Surface, XY } from "./surfaces";

/** units that two ends may lie apart */
const NEAR = 12;

export type Edge = {
  element: ExcalidrawElement;
  surface: Surface;
  points: readonly XY[];
};
export type Joined = {
  /** the first is the one that stands for all */
  members: ExcalidrawElement[];
  surface: Surface;
  points: XY[];
  /** where its edge crosses itself */
  crossings: XY[];
};

const between = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);

type Step = Edge & { isBack: boolean; path: readonly XY[] };

const surfaceFrom = (steps: readonly Step[]): Surface & { points: XY[] } => {
  const points = steps.flatMap(({ path }) => [...path]);
  const twice = points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + x * ny - y * nx;
  }, 0);
  // what is on the left of a way round it is outside, or inside
  const round = twice < 0 ? -1 : 1;
  const parts = steps.flatMap(({ surface, isBack, path }, i) => {
    const next = steps[(i + 1) % steps.length].path[0];
    const last = path[path.length - 1];
    return [
      { surface, turn: isBack ? -round : round },
      // a hand leaves a little gap
      ...(between(last, next) > 1e-6
        ? [{ surface: pathOf([last, next], false), turn: round }]
        : []),
    ];
  });
  return {
    points,
    holds: pathOf(points, true).holds,
    hit: (from, way, least) => {
      let best: ReturnType<Surface["hit"]> = null;
      for (const { surface, turn } of parts) {
        const hit = surface.hit(from, way, least);
        if (hit && (!best || hit.far < best.far)) {
          const out = hit.side * turn;
          best = {
            ...hit,
            normal: [hit.normal[0] * out, hit.normal[1] * out],
            side: 1,
          };
        }
      }
      return best;
    },
  };
};

const endsOf = ({ points }: Edge): [XY, XY] => [
  points[0],
  points[points.length - 1],
];
const areaIn = (points: readonly XY[]) =>
  Math.abs(
    points.reduce((sum, [x, y], i) => {
      const [nx, ny] = points[(i + 1) % points.length];
      return sum + x * ny - y * nx;
    }, 0),
  ) / 2;

/** of a group with very many lines not every way round is tried */
const MOST_TRIES = 4000;

/** The way round that holds the most: lines within it are no edge of it. */
const largestOf = (edges: readonly Edge[]): Step[] | null => {
  const ways = edges.map((edge) => alongArc(edge.points, 48));
  let best: Step[] | null = null;
  // an 8 holds as much on one side as on the other
  let most = -1;
  let tries = 0;
  const go = (steps: Step[], used: ReadonlySet<number>, first: number) => {
    if (++tries > MOST_TRIES) {
      return;
    }
    const { path } = steps[steps.length - 1];
    const end = path[path.length - 1];
    if (steps.length > 1 && between(end, steps[0].path[0]) <= NEAR) {
      const area = areaIn(steps.flatMap((one) => [...one.path]));
      if (area > most) {
        [best, most] = [steps, area];
      }
      return;
    }
    // those before the first had their turn
    for (let i = first + 1; i < edges.length; i++) {
      if (used.has(i)) {
        continue;
      }
      endsOf(edges[i]).forEach((point, k) => {
        if (between(point, end) <= NEAR) {
          const step = {
            ...{ ...edges[i], isBack: k === 1 },
            path: k ? [...ways[i]].reverse() : ways[i],
          };
          go([...steps, step], new Set([...used, i]), first);
        }
      });
    }
  };
  edges.forEach((edge, i) =>
    go([{ ...edge, isBack: false, path: ways[i] }], new Set([i]), i),
  );
  return best;
};

/** Where a way round crosses itself: there it has no one inside. */
const crossingsOf = (points: readonly XY[]): XY[] => {
  const found: XY[] = [];
  const count = points.length;
  for (let i = 0; i < count; i++) {
    const [a, b] = [points[i], points[(i + 1) % count]];
    const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
    for (let k = i + 2; k < count; k++) {
      const [c, d] = [points[k], points[(k + 1) % count]];
      const [vx, vy] = [d[0] - c[0], d[1] - c[1]];
      const turn = ux * vy - uy * vx;
      if ((!i && k === count - 1) || Math.abs(turn) < 1e-12) {
        continue;
      }
      const [wx, wy] = [c[0] - a[0], c[1] - a[1]];
      const [t, u] = [(wx * vy - wy * vx) / turn, (wx * uy - wy * ux) / turn];
      const at: XY = [a[0] + t * ux, a[1] + t * uy];
      // ends that a hand drew a little too far are no crossing
      if (t > 0 && t < 1 && u > 0 && u < 1) {
        found.push(at);
      }
    }
  }
  return found;
};

export const joinedOf = (
  edges: readonly Edge[],
): { joined: Joined[]; inner: ExcalidrawElement[]; open: XY[] } => {
  const groups = new Map<string, Edge[]>();
  for (const edge of edges) {
    const { groupIds, id } = edge.element;
    const group = groupIds?.[groupIds.length - 1] ?? ` ${id}`;
    groups.set(group, [...(groups.get(group) ?? []), edge]);
  }
  const joined: Joined[] = [];
  const inner: ExcalidrawElement[] = [];
  const open: XY[] = [];
  for (const all of groups.values()) {
    let left = [...all];
    const own: Joined[] = [];
    for (let steps = largestOf(left); steps; steps = largestOf(left)) {
      const { points, ...surface } = surfaceFrom(steps);
      const members = steps.map(({ element }) => element);
      const corners = steps.flatMap(endsOf);
      own.push({
        ...{ members, surface, points },
        crossings: crossingsOf(points).filter((at) =>
          corners.every((corner) => between(at, corner) > NEAR),
        ),
      });
      left = left.filter(({ element }) => {
        if (members.includes(element)) {
          return false;
        }
        const edge = all.find((one) => one.element === element)!;
        // all of it, but for its ends, which may lie on the edge
        const path = alongArc(edge.points, 48);
        const isInner = path
          .slice(1)
          .every((to, i) =>
            [0.1, 0.3, 0.5, 0.7, 0.9].every((part) =>
              surface.holds!([
                path[i][0] + (to[0] - path[i][0]) * part,
                path[i][1] + (to[1] - path[i][1]) * part,
              ]),
            ),
          );
        if (isInner) {
          inner.push(element);
        }
        return !isInner;
      });
    }
    joined.push(...own);
    const ends = all.flatMap(endsOf);
    open.push(
      ...left
        .flatMap(endsOf)
        .filter(
          (point) =>
            ends.filter((one) => between(one, point) <= NEAR).length < 2,
        ),
    );
  }
  return { joined, inner, open };
};
