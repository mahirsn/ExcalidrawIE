/**
 * Gases in what is drawn, whatever its shape: each chamber is filled at the
 * start, and lines are walls just where they are. Where one was rubbed out,
 * or a wall is opened, the gas goes through.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { areaWithin, edgesOf, isWithin, lineOf } from "./edges";
import { createGas, idealPressure } from "./gas";
import { amountOf, readGas } from "./model";

import type { XY } from "./edges";
import type { Gas } from "./gas";
import type { Amount, GasPart } from "./model";
import type { GasPlay, Reading } from "./scene";

const MOST = 600;
/** units beyond the walls: what gets there is gone */
const BEYOND = 60;

type Part = {
  element: ExcalidrawElement;
  gas: GasPart | null;
  line: readonly XY[];
};
type Setting = Partial<Record<Amount, number>>;

/** Whether it can be a wall where nobody said what it is. */
const isLine = ({ type, customData }: ExcalidrawElement) =>
  ["line", "freedraw", "rectangle", "ellipse", "diamond"].includes(type) &&
  !customData?.control &&
  !customData?.controlShape;

export const createChambers = (
  things: readonly ExcalidrawElement[],
  setOf: (id: string) => Setting | undefined,
  colorOf: (element: ExcalidrawElement) => string,
): GasPlay | null => {
  if (!things.some((element) => readGas(element)?.is === "chamber")) {
    return null;
  }
  const boxes = things.filter((element) => readGas(element)?.is === "box");
  const isInBox = (points: readonly XY[]) =>
    boxes.some(({ x, y, width, height }) =>
      points.every(
        ([a, b]) => a >= x && a <= x + width && b >= y && b <= y + height,
      ),
    );
  const parts = things.flatMap((element): Part[] => {
    const gas = readGas(element);
    const line = isLine(element) && !element.isDeleted ? lineOf(element) : [];
    return line.length > 1 && gas?.is !== "box" && !isInBox(line)
      ? [{ element, gas, line }]
      : [];
  });
  const chambers = parts.filter(({ gas }) => gas?.is === "chamber");
  const meters = parts.filter(({ gas }) => gas?.is === "meter");
  const walls = parts.filter(({ gas }) => gas?.is === "wall");
  const still = parts.filter(({ gas }) => !gas || gas.is === "chamber");
  const now = ({ element, gas }: Part, key: Amount) =>
    setOf(element.id)?.[key] ?? amountOf(gas!, key);
  const flipped = new Map<string, boolean>();
  const isOpen = (wall: Part) =>
    flipped.get(wall.element.id) ?? now(wall, "open") >= 0.5;

  const points = parts.flatMap(({ line }) => line);
  const [xs, ys] = [0, 1].map((i) => points.map((point) => point[i]));
  const bounds = [
    ...[Math.min(...xs) - BEYOND, Math.min(...ys) - BEYOND],
    ...[Math.max(...xs) + BEYOND, Math.max(...ys) + BEYOND],
  ] as [number, number, number, number];
  const areas = new Map(chambers.map((one) => [one, areaWithin(one.line)]));

  let gas: Gas | null = null;
  let made = "";
  let shut = "";
  let warmed = new Map<string, number>();
  const settle = () => {
    let left = MOST;
    const kinds = chambers.map((part) => {
      const count = Math.min(left, Math.round(now(part, "count")));
      left -= count;
      return {
        ...{ id: part.element.id, region: bounds, outline: part.line, count },
        temperature: now(part, "temperature"),
        mass: now(part, "mass"),
        radius: now(part, "radius"),
      };
    });
    const key = JSON.stringify(
      kinds.map(({ count, mass, radius }) => [count, mass, radius]),
    );
    const isNew = !gas || key !== made;
    if (!gas || isNew) {
      made = key;
      shut = "";
      gas = createGas(bounds, kinds, [], 1, []);
      warmed = new Map(kinds.map(({ id, temperature }) => [id, temperature]));
    }
    for (const { id, temperature } of kinds) {
      if (warmed.get(id) !== temperature) {
        warmed.set(id, temperature);
        gas.warm(id, temperature);
      }
    }
    const closed = walls.filter((wall) => !isOpen(wall));
    const own = `${closed.map(({ element }) => element.id)} `;
    if (own !== shut) {
      shut = own;
      gas.setEdges([...still, ...closed].flatMap(({ line }) => edgesOf(line)));
    }
    return gas;
  };
  const readingOf = (part: Part): Reading => {
    const all = settle();
    const kind = chambers.indexOf(part);
    let own = 0;
    const told = all.readWhere((i) => {
      const isIn = isWithin(all.x[i], all.y[i], part.line);
      own += isIn && all.kindOf[i] === kind ? 1 : 0;
      return isIn;
    });
    const area = areas.get(part) ?? areaWithin(part.line);
    const pressure = told.count
      ? idealPressure(told.count, told.temperature, [0, 0, area, 1])
      : 0;
    return {
      ...told,
      ...{ pressure, ideal: pressure },
      share: kind < 0 || !told.count ? NaN : own / told.count,
    };
  };
  const isTold = [...chambers, ...meters];

  let last = 0;
  const reset = () => {
    flipped.clear();
    gas = null;
    last = 0;
  };
  return {
    reset,
    hold: () => ({
      gases: new Map([["", settle().hold()]]),
      flipped: new Map(flipped),
    }),
    takeOver: (held, isSame, steps) => {
      last = steps;
      held.flipped.forEach((open, id) => isSame(id) && flipped.set(id, open));
      const was = held.gases.get("");
      const all = settle();
      if (was) {
        all.takeOver(was, isSame);
      }
    },
    tick: (seconds, steps) => {
      if (steps !== last + 1) {
        reset();
      }
      last = steps;
      settle().tick(seconds);
    },
    read: (id) => {
      const part = isTold.find(({ element }) => element.id === id);
      return part ? readingOf(part) : null;
    },
    isOpen: (id) => {
      const wall = walls.find(({ element }) => element.id === id);
      return !!wall && isOpen(wall);
    },
    wallAt: ([x, y], miss) => {
      const near = Math.max(12, miss);
      return (
        walls.find(({ line }) => {
          const [a, b] = [0, 1].map((i) => line.map((point) => point[i]));
          return (
            x >= Math.min(...a) - near &&
            x <= Math.max(...a) + near &&
            y >= Math.min(...b) - near &&
            y <= Math.max(...b) + near
          );
        })?.element.id ?? null
      );
    },
    flip: (id) => {
      const wall = walls.find(({ element }) => element.id === id);
      if (wall) {
        flipped.set(id, !isOpen(wall));
      }
    },
    view: () => {
      const all = settle();
      const colors = chambers.map(({ element }) => colorOf(element));
      return [
        {
          ...{ box: all.box, drawn: all.box[2] },
          discs: Array.from({ length: all.total }, (_, i) => ({
            ...{ x: all.x[i], y: all.y[i] },
            radius: all.kinds[all.kindOf[i]].radius,
            color: colors[all.kindOf[i]],
          })).filter((_, i) => !all.gone[i]),
        },
      ];
    },
    shareOf: (id) => {
      const wall = walls.find(({ element }) => element.id === id);
      return wall ? (isOpen(wall) ? 0.15 : 1) : null;
    },
    tell: () =>
      isTold.map((part) => ({
        ...{ id: part.element.id, is: part.gas!.is },
        ...readingOf(part),
      })),
  };
};
