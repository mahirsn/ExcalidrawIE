/** The vessels and pipes of a scene, by what was drawn and what is set. */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readMatter } from "../matter/model";
import { presetOf } from "../matter/presets";

import { flow, pressureOf, R, sum } from "./flow";
import { joinedIn, LIMITS, readVessel, volumeOf } from "./model";

import type { Link, Node } from "./flow";
import type { Amount, VesselPart } from "./model";

type XY = readonly [x: number, y: number];
type Setting = Partial<Record<Amount, number>>;

export type Reading = {
  /** kPa, l, mol, K */
  pressure: number;
  volume: number;
  moles: number;
  temperature: number;
};
export type VesselView = Reading & {
  id: string;
  outline: readonly XY[];
  /** what it holds, in shares of 1 */
  parts: { color: string; share: number }[];
};
export type PipeView = {
  id: string;
  path: readonly XY[];
  open: boolean;
  /** mol/s from its first end to its last */
  flow: number;
};
type Is = (id: string) => boolean;
export type HeldVessels = {
  /** the names of the gases */
  gases: readonly string[];
  /** of vessels and pipes */
  nodes: ReadonlyMap<string, { node: Node; filled: number }>;
  flows: ReadonlyMap<string, number>;
  flipped: ReadonlyMap<string, boolean>;
};
export type VesselPlay = {
  reset(): void;
  hold(): HeldVessels;
  takeOver(held: HeldVessels, isSame: Is, steps: number): void;
  tick(seconds: number, steps: number): void;
  read(id: string): Reading | null;
  isOpen(id: string): boolean;
  /** the valve that somebody taps */
  valveAt(at: XY, miss: number): string | null;
  flip(id: string): void;
  view(): { vessels: VesselView[]; pipes: PipeView[] };
  tell(): (Reading & { id: string; of: Record<string, number> })[];
};

/** more would be slow */
const MOST = 400;
const MOST_PIPES = 40;
/** gases mix this much slower than their pressures get even */
const MIXES = 4;
/** l that a gas needs at the least when it can't get away */
const LEAST = 0.001;
const AIR = "air";

export const middleOf = (path: readonly XY[]): { at: XY; way: XY } => {
  const parts = path
    .slice(1)
    .map(([x, y], i) => Math.hypot(x - path[i][0], y - path[i][1]));
  let left = parts.reduce((all, part) => all + part, 0) / 2;
  for (const [i, long] of parts.entries()) {
    if (left <= long && long) {
      const [[ax, ay], [bx, by]] = [path[i], path[i + 1]];
      const way: XY = [(bx - ax) / long, (by - ay) / long];
      return { at: [ax + way[0] * left, ay + way[1] * left], way };
    }
    left -= long;
  }
  return { at: path[0], way: [1, 0] };
};

export const createVessels = (
  things: readonly ExcalidrawElement[],
  setOf: (id: string) => Setting | undefined,
): VesselPlay | null => {
  const joined = joinedIn(things);
  const vessels = joined.vessels.slice(0, MOST);
  if (!vessels.length) {
    return null;
  }
  const pipes = joined.pipes
    .filter(({ ends }) =>
      ends.every((end) => vessels.some(({ element }) => element.id === end)),
    )
    .slice(0, MOST_PIPES);
  const partOf = new Map<string, VesselPart>(
    [...vessels, ...pipes].map(({ element }) => [
      element.id,
      readVessel(element) ?? { is: "vessel" },
    ]),
  );
  const gases: { name: string; color: string }[] = [];
  /** of each vessel, or null: there is nothing in it */
  const holds = vessels.map(({ element }) => {
    const matter = readMatter(element);
    const isGas = matter?.state === "gas";
    if (!isGas && !readVessel(element)) {
      return null;
    }
    const name = isGas ? matter.of ?? (matter.name || "X") : AIR;
    if (!gases.some((gas) => gas.name === name)) {
      const { backgroundColor, strokeColor } = element;
      gases.push({
        name,
        color:
          backgroundColor !== "transparent"
            ? backgroundColor
            : presetOf(name)?.color ?? strokeColor,
      });
    }
    return gases.findIndex((gas) => gas.name === name);
  });
  // what is empty and is filled later is filled with air
  let air = gases.findIndex(({ name }) => name === AIR);
  if (air < 0 && holds.includes(null)) {
    air = gases.push({ name: AIR, color: presetOf(AIR)!.color }) - 1;
  }

  const now = (element: ExcalidrawElement, key: Amount): number =>
    setOf(element.id)?.[key] ??
    partOf.get(element.id)![key] ??
    (key === "volume" && partOf.get(element.id)!.is === "vessel"
      ? volumeOf(element)
      : LIMITS[key][2]);
  const indexOf = new Map(vessels.map(({ element }, i) => [element.id, i]));

  let nodes: Node[] = [];
  let flows = new Map<string, number>();
  /** as it was filled last: another number fills it anew */
  let filled: number[] = [];
  const flipped = new Map<string, boolean>();
  /** what a control says of a valve: when that changes, it counts again */
  const told = new Map<string, number>();
  let last = 0;

  const isOpen = (element: ExcalidrawElement) =>
    flipped.get(element.id) ?? now(element, "open") >= 0.5;
  /** no gas has a place in it, nor in what it is open to */
  const isShut = (id: string, seen = new Set<string>()): boolean => {
    seen.add(id);
    return pipes.every(({ element, ends }) => {
      if (!ends.includes(id) || (!isOpen(element) && ends[0] !== id)) {
        return true;
      }
      const other = ends[0] === id ? ends[1] : ends[0];
      return (
        now(element, "volume") <= 0 &&
        (!isOpen(element) ||
          seen.has(other) ||
          (now(vessels[indexOf.get(other)!].element, "volume") < LEAST &&
            isShut(other, seen)))
      );
    });
  };
  const settle = () => {
    for (const { element } of pipes) {
      const open = now(element, "open");
      if (told.get(element.id) !== open) {
        told.set(element.id, open);
        flipped.delete(element.id);
      }
    }
    vessels.forEach(({ element }, i) => {
      const node = nodes[i];
      node.volume = now(element, "volume");
      if (node.volume < LEAST && sum(node.moles) > 0 && isShut(element.id)) {
        // a gas can be pressed together, but not to nothing
        node.volume = LEAST;
      }
      node.temperature = now(element, "temperature");
      const wanted = now(element, "pressure");
      if (wanted !== filled[i]) {
        filled[i] = wanted;
        const moles = (wanted * node.volume) / (R * node.temperature);
        const all = sum(node.moles);
        node.moles = node.moles.map((own, k) =>
          all ? (own / all) * moles : k === (holds[i] ?? air) ? moles : 0,
        );
      }
    });
    pipes.forEach(({ element, ends }, i) => {
      const node = nodes[vessels.length + i];
      node.volume = now(element, "volume");
      node.temperature = nodes[indexOf.get(ends[0])!].temperature;
    });
  };
  const reset = () => {
    flipped.clear();
    flows = new Map();
    last = 0;
    const none = () => gases.map(() => 0);
    nodes = [...vessels, ...pipes].map(() => ({
      ...{ volume: 0, temperature: 1, moles: none() },
    }));
    filled = vessels.map(({ element }, i) =>
      holds[i] === null ? now(element, "pressure") : NaN,
    );
    settle();
    // a pipe is as full as what it begins at
    pipes.forEach(({ ends }, i) => {
      const from = nodes[indexOf.get(ends[0])!];
      const node = nodes[vessels.length + i];
      if (from.volume > 0) {
        node.moles = from.moles.map((own) => (own * node.volume) / from.volume);
      }
    });
  };
  reset();

  const readingOf = (i: number): Reading => ({
    pressure:
      nodes[i].volume > 0 ? pressureOf(nodes[i]) : nodes[i].pressure ?? 0,
    ...{ volume: nodes[i].volume, temperature: nodes[i].temperature },
    moles: sum(nodes[i].moles),
  });
  const read = (id: string) => {
    const pipe = pipes.findIndex(({ element }) => element.id === id);
    const i = indexOf.get(id) ?? (pipe < 0 ? -1 : vessels.length + pipe);
    return i < 0 ? null : readingOf(i);
  };

  const all = [...vessels, ...pipes];
  return {
    reset,
    hold: () => ({
      gases: gases.map(({ name }) => name),
      nodes: new Map(
        all.map(({ element }, i) => [
          element.id,
          {
            node: { ...nodes[i], moles: [...nodes[i].moles] },
            filled: filled[i],
          },
        ]),
      ),
      ...{ flows: new Map(flows), flipped: new Map(flipped) },
    }),
    takeOver: (held, isSame, steps) => {
      last = steps;
      all.forEach(({ element: { id } }, i) => {
        const was = held.nodes.get(id);
        if (was && isSame(id)) {
          nodes[i] = {
            ...was.node,
            moles: gases.map(
              ({ name }) => was.node.moles[held.gases.indexOf(name)] ?? 0,
            ),
          };
          if (i < vessels.length) {
            filled[i] = was.filled;
          }
          const [flow, open] = [held.flows.get(id), held.flipped.get(id)];
          flow !== undefined && flows.set(id, flow);
          open !== undefined && flipped.set(id, open);
        }
      });
      settle();
    },
    tick: (seconds, steps) => {
      if (steps !== last + 1) {
        const open = new Map(flipped);
        reset();
        // it was opened before it began
        if (steps === 1) {
          open.forEach((value, id) => flipped.set(id, value));
        }
      }
      last = steps;
      settle();
      const links: Link[] = [];
      const own: { id: string; at: number }[] = [];
      pipes.forEach(({ element, ends }, i) => {
        const [a, b] = ends.map((end) => indexOf.get(end)!);
        const middle = vessels.length + i;
        const [one, two] = [nodes[a], nodes[b]];
        /** what counts of two, that a small one fills up the sooner */
        const both = (x: number, y: number) =>
          x > 0 && y > 0 ? (x * y) / (x + y) : Math.max(x, y);
        const takes = now(element, "takes");
        const lets =
          both(one.volume, two.volume) /
          (R * ((one.temperature + two.temperature) / 2) * takes);
        const mixes = both(sum(one.moles), sum(two.moles)) / (MIXES * takes);
        // two halves, each lets twice as much
        const half = { lets: 2 * lets, mixes: 2 * mixes };
        if (isOpen(element)) {
          own.push({ id: element.id, at: links.length });
          links.push({ a, b: middle, ...half }, { a: middle, b, ...half });
        } else if (nodes[middle].volume > 0 || sum(nodes[middle].moles) > 0) {
          // the valve is at its far end
          links.push({ a, b: middle, ...half });
        }
      });
      // only those that something is open to
      const used = [...new Set(links.flatMap(({ a, b }) => [a, b]))];
      const at = new Map(used.map((node, i) => [node, i]));
      const found = flow(
        used.map((node) => nodes[node]),
        links.map((link) => ({
          ...link,
          a: at.get(link.a)!,
          b: at.get(link.b)!,
        })),
        seconds,
      );
      flows = new Map(own.map(({ id, at }) => [id, found[at]]));
    },
    read,
    isOpen: (id) => {
      const pipe = pipes.find(({ element }) => element.id === id);
      return !!pipe && isOpen(pipe.element);
    },
    valveAt: ([x, y], miss) =>
      pipes.find(({ path }) => {
        const { at } = middleOf(path);
        return Math.hypot(at[0] - x, at[1] - y) <= Math.max(24, miss);
      })?.element.id ?? null,
    flip: (id) => {
      const pipe = pipes.find(({ element }) => element.id === id);
      if (pipe) {
        flipped.set(id, !isOpen(pipe.element));
      }
    },
    view: () => ({
      vessels: vessels.map(({ element, outline }, i) => {
        const reading = readingOf(i);
        return {
          ...{ id: element.id, outline, ...reading },
          parts: gases.map(({ color }, k) => ({
            color,
            share: reading.moles ? nodes[i].moles[k] / reading.moles : 0,
          })),
        };
      }),
      pipes: pipes.map(({ element, path }) => ({
        ...{ id: element.id, path, open: isOpen(element) },
        flow: flows.get(element.id) ?? 0,
      })),
    }),
    tell: () =>
      vessels.map(({ element }, i) => {
        const reading = readingOf(i);
        return {
          ...{ id: element.id, ...reading },
          of: Object.fromEntries(
            gases.map(({ name }, k) => [
              name,
              reading.moles ? nodes[i].moles[k] / reading.moles : 0,
            ]),
          ),
        };
      }),
  };
};
