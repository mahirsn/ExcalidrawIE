/**
 * Drawn matter that lets a current through. Nobody has to say that it is a
 * part of a circuit: what it is made of has a resistivity, and it conducts
 * wherever its bare surface touches an end of a part, the end of a wire or
 * another such thing.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { edgesOf, lineOf, nearestOn } from "../gas/edges";
import { readMatter } from "../matter/model";
import { moved } from "../optics/surfaces";

import type { Edge, XY } from "../gas/edges";
import type { Matrix } from "../optics/surfaces";

/** Ω·m, from which on nothing worth mentioning goes through */
const KEEPS = 1e6;
/** units in a metre */
const METRE = 100;
const SAME: Matrix = [1, 0, 0, 1, 0, 0];

export type Conductor = {
  id: string;
  edges: Edge[];
  /** its inside conducts too, not only what is drawn of its edge */
  isFilled: boolean;
  points: readonly XY[];
  middle: XY;
  /** Ω for each unit on the way to its middle */
  ohms: number;
};

export const isClosed = (element: ExcalidrawElement) => {
  if (!("points" in element)) {
    return ["rectangle", "ellipse", "diamond"].includes(element.type);
  }
  const { points } = element;
  const [a, b] = [points[0], points[points.length - 1]];
  return points.length > 3 && Math.hypot(b[0] - a[0], b[1] - a[1]) < 1;
};

/** Ω·m of what it is made of; null: nobody said what that is. */
export const resistivityOf = (
  element: ExcalidrawElement,
  now?: { resists?: number },
) => {
  const matter = readMatter(element);
  return matter && (now?.resists ?? matter.resists);
};
export const conducts = (ohms: number | null) => ohms !== null && ohms < KEEPS;

export const isInside = ([x, y]: XY, points: readonly XY[]) => {
  let is = false;
  for (let i = 0, k = points.length - 1; i < points.length; k = i++) {
    const [[ax, ay], [bx, by]] = [points[i], points[k]];
    const [isBelow, wasBelow] = [ay > y, by > y];
    if (isBelow !== wasBelow && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      is = !is;
    }
  }
  return is;
};

const crossing = (
  [ax, ay, bx, by]: Edge,
  [cx, cy, dx, dy]: Edge,
): XY | null => {
  const [rx, ry, sx, sy] = [bx - ax, by - ay, dx - cx, dy - cy];
  const turn = rx * sy - ry * sx;
  if (!turn) {
    return null;
  }
  const t = ((cx - ax) * sy - (cy - ay) * sx) / turn;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / turn;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1
    ? [ax + rx * t, ay + ry * t]
    : null;
};
export type Meeting = { off: number; at: XY };
/** How far two straight pieces are from each other, and where. */
export const between = (a: Edge, b: Edge): Meeting => {
  const met = crossing(a, b);
  if (met) {
    return { off: 0, at: met };
  }
  let best: Meeting = { off: Infinity, at: [a[0], a[1]] };
  for (const [edge, other] of [
    [a, b],
    [b, a],
  ]) {
    for (const [x, y] of [
      [edge[0], edge[1]],
      [edge[2], edge[3]],
    ]) {
      const near = nearestOn(other, x, y);
      const off = Math.hypot(near[0] - x, near[1] - y);
      if (off < best.off) {
        best = { off, at: [(near[0] + x) / 2, (near[1] + y) / 2] };
      }
    }
  }
  return best;
};
/** How far some place, a point or a piece of an edge, is from a conductor. */
export const meets = (
  { edges, points, isFilled }: Conductor,
  piece: Edge,
): Meeting => {
  const [ax, ay, bx, by] = piece;
  const middle: XY = [(ax + bx) / 2, (ay + by) / 2];
  if (isFilled) {
    for (const at of [middle, [ax, ay], [bx, by]] as const) {
      if (isInside(at, points)) {
        return { off: 0, at };
      }
    }
  }
  // where it touches along all of it, its middle stands for the rest
  const nearest = (from: Edge) =>
    edges.reduce<Meeting>(
      (best, edge) => {
        const one = between(from, edge);
        return one.off < best.off ? one : best;
      },
      { off: Infinity, at: middle },
    );
  const [whole, own] = [nearest(piece), nearest([...middle, ...middle])];
  return own.off <= whole.off + 1e-6 ? own : whole;
};
export const meet = (one: Conductor, other: Conductor): Meeting => {
  let best: Meeting = { off: Infinity, at: one.middle };
  for (const [a, b] of [
    [one, other],
    [other, one],
  ]) {
    for (const edge of a.edges) {
      const now = meets(b, edge);
      if (now.off < best.off) {
        best = now;
      }
      if (!best.off) {
        return best;
      }
    }
  }
  return best;
};

export const conductorFrom = (
  element: ExcalidrawElement,
  resistivity: number,
  matrix: Matrix = SAME,
): Conductor => {
  const points = lineOf(element).map((point) => moved(matrix, point));
  let [twice, x, y] = [0, 0, 0];
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    const part = ax * by - bx * ay;
    twice += part;
    x += (ax + bx) * part;
    y += (ay + by) * part;
  });
  const middle: XY = twice ? [x / (3 * twice), y / (3 * twice)] : points[0];
  // as if it were a bar as long, with the same area, and a metre deep
  const long =
    2 *
    Math.max(
      1,
      ...points.map(([px, py]) => Math.hypot(px - middle[0], py - middle[1])),
    );
  const wide = Math.max(1, Math.abs(twice) / 2 / long);
  return {
    ...{ id: element.id, points, middle, edges: edgesOf(points) },
    isFilled: element.backgroundColor !== "transparent",
    // a metre of it has ρ ÷ (its width · 1 m)
    ohms: resistivity / (wide / METRE) / METRE,
  };
};
