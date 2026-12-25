/**
 * Vessels that hold a gas, and pipes with a valve between them. It is kept
 * with the element as data. A document may come from anywhere: only what is
 * known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { isInside } from "../eraser/area";
import { outlineOf } from "../eraser/outline";
import { areaOf } from "../matter/model";
import { DEPTH, ownRules } from "../physics/rules";

export const ROLES = ["vessel", "pipe"] as const;
export type Role = typeof ROLES[number];

/** the least, the most, and what it is when nobody says it */
export const LIMITS = {
  /** l; that of a vessel follows from its drawing, a pipe has none */
  volume: [0, 1_000_000, 0],
  /** kPa of a vessel at the start */
  pressure: [0, 100_000, 101.325],
  /** K that its sides keep it at */
  temperature: [1, 5000, 293.15],
  /** s in which a pipe evens out all but a third of a difference */
  takes: [0.01, 1000, 1],
  /** of a pipe: 1 lets all through */
  open: [0, 1, 0],
} as const;
export type Amount = keyof typeof LIMITS;
export const AMOUNTS: Record<Role, readonly Amount[]> = {
  vessel: ["volume", "pressure", "temperature"],
  pipe: ["open", "volume", "takes"],
};
export type VesselPart = { is: Role } & Partial<Record<Amount, number>>;

/** units between the end of a pipe and what it is at */
const NEAR = 14;

const isLine = ({ type }: ExcalidrawElement) =>
  type === "line" || type === "arrow";

export const readVessel = (element: ExcalidrawElement): VesselPart | null => {
  const given = element.customData?.vessel;
  const is =
    !!given &&
    typeof given === "object" &&
    ROLES.find((role) => role === given.is);
  if (!is || (is === "pipe" && !isLine(element))) {
    return null;
  }
  const part: VesselPart = { is };
  for (const key of AMOUNTS[is]) {
    const value = given[key] === true ? 1 : given[key];
    const [least, most] = LIMITS[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      part[key] = Math.min(most, Math.max(least, value));
    }
  }
  return part;
};

/** l, by how large it is drawn */
export const volumeOf = (element: ExcalidrawElement) =>
  areaOf(element) * (ownRules(element).depth ?? DEPTH) * 1000;

type XY = readonly [x: number, y: number];

const farFrom = (points: readonly XY[], [x, y]: XY) =>
  points.reduce((best, [bx, by], i) => {
    if (!i) {
      return best;
    }
    const [ax, ay] = points[i - 1];
    const [dx, dy] = [bx - ax, by - ay];
    const long = dx * dx + dy * dy || 1;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / long));
    return Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }, Infinity);

export type Joined = {
  vessels: { element: ExcalidrawElement; outline: XY[] }[];
  /** a pipe and what its first and its last end are at */
  pipes: {
    element: ExcalidrawElement;
    path: XY[];
    ends: [from: string, to: string];
  }[];
};

/** A pipe makes a vessel of whatever it ends at. */
export const joinedIn = (things: readonly ExcalidrawElement[]): Joined => {
  if (!things.some(({ customData }) => customData?.vessel)) {
    return { vessels: [], pipes: [] };
  }
  const pathOf = (element: ExcalidrawElement) =>
    (outlineOf(element)?.points ?? []).map(([x, y]): XY => [x, y]);
  const lines = things.filter((one) => readVessel(one)?.is === "pipe");
  const closed = things.flatMap((element) => {
    const outline =
      element.isDeleted || lines.includes(element) ? null : outlineOf(element);
    return outline?.isClosed && element.type !== "arrow"
      ? [{ element, outline: outline.points.map(([x, y]): XY => [x, y]) }]
      : [];
  });
  const at = (spot: XY) =>
    closed
      .filter(
        ({ outline }) =>
          isInside(spot, outline) || farFrom(outline, spot) <= NEAR,
      )
      // of one in another, the inner one
      .sort((a, b) => areaOf(a.element) - areaOf(b.element))[0]?.element.id;
  const pipes = lines.flatMap((element) => {
    const path = pathOf(element);
    if (path.length < 2) {
      return [];
    }
    const [from, to] = [at(path[0]), at(path[path.length - 1])];
    return from && to && from !== to
      ? [{ element, path, ends: [from, to] as [string, string] }]
      : [];
  });
  const joined = new Set(pipes.flatMap(({ ends }) => ends));
  return {
    pipes,
    vessels: closed.filter(
      ({ element }) =>
        joined.has(element.id) || readVessel(element)?.is === "vessel",
    ),
  };
};
