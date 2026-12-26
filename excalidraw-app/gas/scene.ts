/**
 * The drawn things of a scene as gases: a box, and in it where each gas is at
 * the start, upright walls that may be opened, and meters for a part of it.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createChambers } from "./chambers";
import { createGas, idealPressure } from "./gas";
import { amountOf, readGas, SPECIES } from "./model";

import type { Box, Gas, HeldGas, Told } from "./gas";
import type { Amount, GasPart, Role } from "./model";

/** discs in all boxes together */
const MOST = 600;

export type Reading = Told & {
  /** kPa by N·k·T/V, of a box */
  ideal: number;
  /** of a chamber: the mole fraction of what it was filled with */
  share?: number;
};
export type GasView = {
  box: Box;
  /** where its right side was drawn */
  drawn: number;
  discs: { x: number; y: number; radius: number; color: string }[];
};
type Is = (id: string) => boolean;
export type HeldGases = {
  /** by its box; that of all chambers has none */
  gases: ReadonlyMap<string, HeldGas>;
  /** walls that somebody opened or shut */
  flipped: ReadonlyMap<string, boolean>;
};
export type GasPlay = {
  /** as at the start: walls as they were drawn, too */
  reset(): void;
  hold(): HeldGases;
  takeOver(held: HeldGases, isSame: Is, steps: number): void;
  tick(seconds: number, steps: number): void;
  /** null: it is no part of a gas */
  read(id: string): Reading | null;
  isOpen(id: string): boolean;
  /** the wall at a place, or within `miss` of it */
  wallAt(point: readonly [number, number], miss: number): string | null;
  flip(id: string): void;
  view(): GasView[];
  /** how much is seen of what was drawn, or null if it is up to others */
  shareOf(id: string): number | null;
  tell(): (Reading & { id: string; is: Role })[];
};

type Setting = Partial<Record<Amount, number>>;
type Part = { element: ExcalidrawElement; gas: GasPart; bounds: Box };

/** They are taken as if nobody had turned them. */
const boundsOf = (element: ExcalidrawElement): Box => {
  const { x, y, width, height } = element;
  if (!("points" in element)) {
    return [x, y, x + width, y + height];
  }
  const [xs, ys] = [0, 1].map((i) => element.points.map((point) => point[i]));
  return [
    x + Math.min(...xs),
    y + Math.min(...ys),
    x + Math.max(...xs),
    y + Math.max(...ys),
  ];
};
const holds = ([left, top, right, bottom]: Box, { bounds }: Part) => {
  const x = (bounds[0] + bounds[2]) / 2;
  const y = (bounds[1] + bounds[3]) / 2;
  return x >= left && x <= right && y >= top && y <= bottom;
};
/** as a line is when nobody chose a color */
const PLAIN = "#1e1e1e";
const colorOf = (element: ExcalidrawElement) => {
  const { strokeColor, backgroundColor } = element;
  const gas = readGas(element);
  const named =
    gas && SPECIES.find(({ mass }) => mass === amountOf(gas, "mass"));
  return backgroundColor && backgroundColor !== "transparent"
    ? backgroundColor
    : strokeColor === PLAIN && named
    ? named.color
    : strokeColor;
};

export const createGases = (
  things: readonly ExcalidrawElement[],
  setOf: (id: string) => Setting | undefined,
): GasPlay | null => {
  const all = [
    createBoxes(things, setOf),
    createChambers(things, setOf, colorOf),
  ].filter((one): one is GasPlay => !!one);
  const first = <T>(of: (one: GasPlay) => T | null) =>
    all.reduce<T | null>((found, one) => found ?? of(one), null);
  return all.length < 2
    ? all[0] ?? null
    : {
        reset: () => all.forEach((one) => one.reset()),
        hold: () => {
          const held = all.map((one) => one.hold());
          return {
            gases: new Map(held.flatMap(({ gases }) => [...gases])),
            flipped: new Map(held.flatMap(({ flipped }) => [...flipped])),
          };
        },
        takeOver: (...given) => all.forEach((one) => one.takeOver(...given)),
        tick: (...given) => all.forEach((one) => one.tick(...given)),
        read: (id) => first((one) => one.read(id)),
        isOpen: (id) => all.some((one) => one.isOpen(id)),
        wallAt: (...given) => first((one) => one.wallAt(...given)),
        flip: (id) => all.forEach((one) => one.flip(id)),
        view: () => all.flatMap((one) => one.view()),
        shareOf: (id) => first((one) => one.shareOf(id)),
        tell: () => all.flatMap((one) => one.tell()),
      };
};

const createBoxes = (
  things: readonly ExcalidrawElement[],
  setOf: (id: string) => Setting | undefined,
): GasPlay | null => {
  const parts = things.flatMap((element): Part[] => {
    const gas = readGas(element);
    if (!gas) {
      return [];
    }
    return [{ element, gas, bounds: boundsOf(element) }];
  });
  if (!parts.some(({ gas }) => gas.is === "box")) {
    return null;
  }
  const now = ({ element, gas }: Part, key: Amount) =>
    setOf(element.id)?.[key] ?? amountOf(gas, key);
  const flipped = new Map<string, boolean>();
  const isOpen = (wall: Part) =>
    flipped.get(wall.element.id) ?? now(wall, "open") >= 0.5;

  let left = MOST;
  const taken = new Set<Part>();
  const boxes = parts
    .filter(({ gas }) => gas.is === "box")
    .map((box) => {
      const inside = parts.filter(
        (part) =>
          part.gas.is !== "box" && !taken.has(part) && holds(box.bounds, part),
      );
      inside.forEach((part) => taken.add(part));
      const of = (role: Role) => inside.filter(({ gas }) => gas.is === role);
      return {
        ...{ box, gases: of("gas"), walls: of("wall"), meters: of("meter") },
        key: "",
        gas: null as Gas | null,
        warm: new Map<string, number>(),
      };
    });
  type Filled = typeof boxes[number];

  /** As it is set: another number of discs, and it begins anew. */
  const settle = (one: Filled) => {
    const kinds = one.gases.map((part) => ({
      id: part.element.id,
      region: part.bounds,
      count: Math.round(now(part, "count")),
      temperature: now(part, "temperature"),
      mass: now(part, "mass"),
      radius: now(part, "radius"),
    }));
    const key = JSON.stringify(
      kinds.map(({ count, mass, radius }) => [count, mass, radius]),
    );
    if (!one.gas || key !== one.key) {
      one.key = key;
      left = MOST;
      for (const kind of kinds) {
        kind.count = Math.min(kind.count, left);
        left -= kind.count;
      }
      one.gas = createGas(
        one.box.bounds,
        kinds,
        one.walls.map((wall) => ({
          id: wall.element.id,
          at: (wall.bounds[0] + wall.bounds[2]) / 2,
          open: isOpen(wall),
        })),
      );
      one.warm = new Map(kinds.map((kind) => [kind.id, kind.temperature]));
    }
    for (const { id, temperature } of kinds) {
      if (one.warm.get(id) !== temperature) {
        one.warm.set(id, temperature);
        one.gas.warm(id, temperature);
      }
    }
    const [from, , to] = one.box.bounds;
    one.gas.resize(from + (to - from) * now(one.box, "room"));
    one.gas.setSides(now(one.box, "sides") || null);
    for (const wall of one.walls) {
      one.gas.open(wall.element.id, isOpen(wall));
    }
    return one.gas;
  };
  const readingOf = (one: Filled, part: Part): Reading | null => {
    const gas = settle(one);
    if (part === one.box) {
      const told = gas.read();
      return {
        ...told,
        ideal: idealPressure(told.count, told.temperature || 0, gas.box),
      };
    }
    const none = { pressure: NaN, ideal: NaN };
    return part.gas.is === "gas"
      ? { ...gas.readKind(part.element.id), ...none }
      : part.gas.is === "meter"
      ? { ...gas.readRegion(part.bounds), ...none }
      : null;
  };
  const partsOf = (one: Filled) => [one.box, ...one.gases, ...one.meters];

  let last = 0;
  const reset = () => {
    flipped.clear();
    for (const one of boxes) {
      one.gas = null;
    }
    last = 0;
  };
  return {
    reset,
    hold: () => ({
      gases: new Map(
        boxes.map((one) => [one.box.element.id, settle(one).hold()]),
      ),
      flipped: new Map(flipped),
    }),
    takeOver: (held, isSame, steps) => {
      last = steps;
      held.flipped.forEach((open, id) => isSame(id) && flipped.set(id, open));
      for (const one of boxes) {
        const { id } = one.box.element;
        const was = held.gases.get(id);
        const gas = settle(one);
        if (was && isSame(id)) {
          gas.takeOver(was, isSame);
        }
      }
    },
    tick: (seconds, steps) => {
      if (steps !== last + 1) {
        reset();
      }
      last = steps;
      boxes.forEach((one) => settle(one).tick(seconds));
    },
    read: (id) => {
      for (const one of boxes) {
        const part = partsOf(one).find(({ element }) => element.id === id);
        if (part) {
          return readingOf(one, part);
        }
      }
      return null;
    },
    isOpen: (id) => {
      const wall = parts.find(({ element }) => element.id === id);
      return wall?.gas.is === "wall" && isOpen(wall);
    },
    wallAt: ([x, y], miss) => {
      const near = Math.max(12, miss);
      return (
        boxes
          .flatMap(({ walls }) => walls)
          .find(
            ({ bounds: [x1, y1, x2, y2] }) =>
              x >= x1 - near && x <= x2 + near && y >= y1 && y <= y2,
          )?.element.id ?? null
      );
    },
    flip: (id) => {
      const wall = parts.find(({ element }) => element.id === id);
      if (wall) {
        flipped.set(id, !isOpen(wall));
      }
    },
    view: () =>
      boxes.map((one) => {
        const gas = settle(one);
        const colors = one.gases.map(({ element }) => colorOf(element));
        return {
          box: gas.box,
          drawn: one.box.bounds[2],
          discs: Array.from({ length: gas.total }, (_, i) => ({
            ...{ x: gas.x[i], y: gas.y[i] },
            radius: gas.kinds[gas.kindOf[i]].radius,
            color: colors[gas.kindOf[i]],
          })),
        };
      }),
    shareOf: (id) => {
      const part = parts.find(({ element }) => element.id === id);
      return part?.gas.is === "gas"
        ? 0
        : part?.gas.is === "wall"
        ? isOpen(part)
          ? 0.15
          : 1
        : null;
    },
    tell: () =>
      boxes.flatMap((one) =>
        partsOf(one).map((part) => ({
          ...{ id: part.element.id, is: part.gas.is },
          ...readingOf(one, part)!,
        })),
      ),
  };
};
