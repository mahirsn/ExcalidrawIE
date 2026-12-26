/**
 * What happens while a drawing is used, apart from the screen: what is where,
 * what is shown, which step is done. The document never hears of it.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readBehavior } from "./model";

import type { Action, Behavior } from "./model";

type XY = readonly [x: number, y: number];
type Box = { x1: number; y1: number; x2: number; y2: number };

/** What moves as one: an element with its text, or a group. */
export type Unit = {
  id: string;
  ids: string[];
  box: Box;
  /** the middle of what says what it does: a name beside it doesn't count */
  middle: XY;
  behavior: Behavior | null;
  /** where it is, seen from where it was drawn */
  dx: number;
  dy: number;
  shown: boolean;
  /** in its place, for good */
  placed: boolean;
};
export type Dropped = "right" | "wrong" | "free";
export type Play = {
  readonly units: readonly Unit[];
  /** The topmost thing there that does something. */
  at(point: XY, miss: number): Unit | null;
  move(unit: Unit, dx: number, dy: number): void;
  drop(unit: Unit): Dropped;
  tap(unit: Unit): void;
  /** the steps whose things are all in their places */
  done(): number[];
  reset(): void;
  hold(): HeldPlay;
  takeOver(held: HeldPlay, isSame: (id: string) => boolean): void;
};
export type HeldPlay = ReadonlyMap<
  string,
  Pick<Unit, "dx" | "dy" | "shown" | "placed">
>;

/** nearer to the middle of its place than this, it goes there */
const NEAR = 30;

const boxOf = (element: ExcalidrawElement): Box => {
  const { x, y, width, height, angle } = element;
  let [x1, y1, x2, y2] = [x, y, x + width, y + height];
  if ("points" in element && element.points.length) {
    // lines begin at their first point, not in the corner
    const xs = element.points.map((point) => x + point[0]);
    const ys = element.points.map((point) => y + point[1]);
    [x1, y1] = [Math.min(...xs), Math.min(...ys)];
    [x2, y2] = [Math.max(...xs), Math.max(...ys)];
  }
  const [cx, cy] = [(x1 + x2) / 2, (y1 + y2) / 2];
  const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  const [a, b] = [(x2 - x1) / 2, (y2 - y1) / 2];
  const [w, h] = [a * cos + b * sin, a * sin + b * cos];
  return { x1: cx - w, y1: cy - h, x2: cx + w, y2: cy + h };
};

const joined = (boxes: readonly Box[]): Box => ({
  x1: Math.min(...boxes.map(({ x1 }) => x1)),
  y1: Math.min(...boxes.map(({ y1 }) => y1)),
  x2: Math.max(...boxes.map(({ x2 }) => x2)),
  y2: Math.max(...boxes.map(({ y2 }) => y2)),
});

export const middleOf = ({ middle, dx, dy }: Unit): XY => [
  middle[0] + dx,
  middle[1] + dy,
];

/** Which elements belong together, by the id they are known by. */
export const unitsOf = (elements: readonly ExcalidrawElement[]) => {
  const keys = new Map<string, string>();
  const members = new Map<string, ExcalidrawElement[]>();
  const all = elements.filter((element) => !element.isDeleted);
  for (const element of all) {
    const container =
      element.type === "text" && element.containerId
        ? all.find(({ id }) => id === element.containerId)
        : null;
    // the outermost group, or else the shape a text is in
    const key =
      (container ?? element).groupIds.at(-1) ?? (container ?? element).id;
    keys.set(element.id, key);
    members.set(key, [...(members.get(key) ?? []), element]);
  }
  return { keys, members };
};

export const createPlay = (
  elements: readonly ExcalidrawElement[],
  behaviorOf: (element: ExcalidrawElement) => Behavior | null = readBehavior,
): Play => {
  const { keys, members } = unitsOf(elements);
  const units: Unit[] = [...members.values()].map((own) => {
    // of a group, one says what all of it does
    const [id, behavior] = own
      .map((element) => [element.id, behaviorOf(element)] as const)
      .find((entry) => entry[1]) ?? [own[0].id, null];
    const box = joined(own.map(boxOf));
    const core = behavior
      ? boxOf(own.find((element) => element.id === id)!)
      : box;
    return {
      id,
      ids: own.map((element) => element.id),
      box,
      middle: [(core.x1 + core.x2) / 2, (core.y1 + core.y2) / 2],
      behavior,
      dx: 0,
      dy: 0,
      shown: !behavior?.hidden,
      placed: false,
    };
  });
  const find = (id: string) => {
    const key = keys.get(id);
    return key === undefined
      ? undefined
      : units.find(({ ids }) => ids.includes(id));
  };
  const placeOf = (unit: Unit) =>
    unit.behavior?.target ? find(unit.behavior.target) ?? null : null;

  const done = () => {
    const steps = new Map<number, boolean>();
    for (const unit of units) {
      // what has no place can't be put right
      if (unit.behavior && placeOf(unit)) {
        const { step } = unit.behavior;
        steps.set(step, (steps.get(step) ?? true) && unit.placed);
      }
    }
    return [...steps].flatMap(([step, all]) => (all ? step : []));
  };
  const reset = () => {
    for (const unit of units) {
      unit.dx = 0;
      unit.dy = 0;
      unit.placed = false;
      unit.shown = !unit.behavior?.hidden;
    }
  };
  const act = ({ do: kind, ids, dx, dy }: Action) => {
    if (kind === "reset") {
      reset();
      return;
    }
    for (const unit of new Set(ids.flatMap((id) => find(id) ?? []))) {
      if (kind === "move") {
        if (!unit.placed) {
          unit.dx += dx;
          unit.dy += dy;
        }
      } else {
        unit.shown = kind === "show" || (kind === "toggle" && !unit.shown);
      }
    }
  };

  return {
    units,
    at: ([x, y], miss) => {
      for (let i = units.length - 1; i >= 0; i--) {
        const { box, dx, dy, shown, placed, behavior } = units[i];
        if (
          shown &&
          behavior &&
          ((behavior.drag && !placed) || behavior.click.length) &&
          x >= box.x1 + dx - miss &&
          x <= box.x2 + dx + miss &&
          y >= box.y1 + dy - miss &&
          y <= box.y2 + dy + miss
        ) {
          return units[i];
        }
      }
      return null;
    },
    move: (unit, dx, dy) => {
      if (unit.behavior?.drag && !unit.placed) {
        unit.dx = dx;
        unit.dy = dy;
      }
    },
    drop: (unit) => {
      const [x, y] = middleOf(unit);
      const isOver = (place: Unit) => {
        const [px, py] = middleOf(place);
        const { x1, x2, y1, y2 } = place.box;
        return (
          Math.abs(x - px) <= Math.max(NEAR, (x2 - x1) / 2) &&
          Math.abs(y - py) <= Math.max(NEAR, (y2 - y1) / 2)
        );
      };
      const place = placeOf(unit);
      if (place?.shown && isOver(place)) {
        const [px, py] = middleOf(place);
        unit.dx += px - x;
        unit.dy += py - y;
        unit.placed = true;
        const steps = done();
        for (const other of units) {
          const after = other.behavior?.after;
          if (after && steps.includes(after)) {
            other.shown = true;
          }
        }
        return "right";
      }
      const isWrong = units.some((other) => {
        const its = placeOf(other);
        return its && its !== place && its !== unit && its.shown && isOver(its);
      });
      if (isWrong) {
        unit.dx = 0;
        unit.dy = 0;
        return "wrong";
      }
      return "free";
    },
    tap: (unit) => unit.behavior?.click.forEach(act),
    done,
    reset,
    hold: () =>
      new Map(
        units.map(({ ids, dx, dy, shown, placed }) => [
          ids.join(),
          { dx, dy, shown, placed },
        ]),
      ),
    takeOver: (held, isSame) => {
      for (const unit of units) {
        if (unit.ids.every(isSame)) {
          Object.assign(unit, held.get(unit.ids.join()));
        }
      }
    },
  };
};
