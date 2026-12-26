/**
 * The drawn things of a scene that dissolve, and the liquids that take them.
 * Such a thing is a heap of grains: it goes into the liquid it lies in, or is
 * moved into, and is from then on what the liquid holds and what lies at its
 * bottom. Things that move in the liquid stir it.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { ownHeat } from "../heat/model";
import { DEPTH, ownRules } from "../physics/rules";

import { isInside } from "../eraser/area";
import { outlineOf } from "../eraser/outline";

import { densityWith, dissolves, exchange, holds, indexWith } from "./dissolve";
import { areaOf, readMatter } from "./model";

import type { Touch } from "../flow/touch";
import type { Matter } from "./model";

type XY = readonly [x: number, y: number];

/** what can be set while it goes on */
export const LIMITS = {
  /** of what dissolves: kg of it, all in all */
  dose: [0, 1_000_000],
  /** of what dissolves: mm across a grain */
  grain: [0.01, 50],
  /** of a liquid: m/s that it is stirred with, as if by a machine */
  stirring: [0, 5],
} as const;
export type Amount = keyof typeof LIMITS;
type Setting = Partial<Record<Amount, number>>;

/** K, where nothing says how warm it is */
const ROOM = 293.15;
/** s in which a liquid comes to rest again */
const CALMS = 0.4;
/** as if nothing else but these were in it */
const MOST = 400;

export type Solved = {
  /** g in each 100 g of the liquid, now and at the most */
  concentration: number;
  solubility: number;
  /** kg */
  dissolved: number;
  sediment: number;
};
export type SolutionView = {
  pool: string;
  /** what lies at its bottom, in units² of the drawing, and its color */
  heaps: { id: string; area: number; color: string }[];
  /** what is on its way down: 0 at the top, 1 at the bottom */
  falling: { id: string; from: XY; share: number; color: string }[];
  /** the color of the liquid by what is in it, and how strong, 0 to 1 */
  tints: { color: string; share: number }[];
  /** m/s */
  speed: number;
};
type Is = (id: string) => boolean;
type Part = {
  pool: string;
  dissolved: number;
  grains: number;
  /** kg that went in so far, and when the last of it did */
  given: number;
  since: number;
  from: XY;
};
export type HeldSolutions = {
  parts: ReadonlyMap<string, Part>;
  speeds: ReadonlyMap<string, number>;
  places: ReadonlyMap<string, XY>;
  time: number;
};
export type SolutionPlay = {
  reset(): void;
  hold(): HeldSolutions;
  takeOver(held: HeldSolutions, isSame: Is, steps: number): void;
  tick(seconds: number, steps: number): void;
  /** of a liquid, all it holds; of what dissolves, only that */
  read(id: string): Solved | null;
  /** 0 for a heap that went into a liquid */
  shareOf(id: string): number;
  /** by what is in it, of a liquid */
  changed(): { id: string; density: number; index: number }[];
  view(): SolutionView[];
  tell(): (Solved & { id: string; into: string })[];
};

/** Those that a liquid of the scene may take; nothing else is for them. */
export const solutesOf = (
  things: readonly ExcalidrawElement[],
): ExcalidrawElement[] => {
  if (!things.some(({ customData }) => customData?.matter)) {
    return [];
  }
  const isPool = (element: ExcalidrawElement) => {
    const matter = readMatter(element);
    return matter?.state === "liquid" && matter.polar >= 0.5;
  };
  return things.some(isPool)
    ? things.filter((element) => {
        const matter = element.customData?.matter && readMatter(element);
        return (
          !!matter &&
          dissolves(matter) &&
          // who says that it moves means a block, not a heap
          ownRules(element).behaves === undefined
        );
      })
    : [];
};

/** its edge where it was drawn, however it is turned */
const edgeOf = (element: ExcalidrawElement) =>
  (outlineOf(element)?.points ?? []).map(([x, y]): [number, number] => [x, y]);
const middleOf = (element: ExcalidrawElement): XY => {
  const edge = edgeOf(element);
  const { x, y, width, height } = element;
  return edge.length
    ? ([0, 1].map((axis) => {
        const all = edge.map((point) => point[axis]);
        return (Math.min(...all) + Math.max(...all)) / 2;
      }) as unknown as XY)
    : [x + width / 2, y + height / 2];
};

export const createSolutions = (
  things: readonly ExcalidrawElement[],
  {
    setOf,
    movedBy,
    within,
    warmthOf,
    onHeat,
    flowing = () => null,
  }: {
    setOf: (id: string) => Setting | undefined;
    /** units, since the start */
    movedBy: (id: string) => XY;
    /** where a place of now was in a thing, before that moved and turned */
    within: (id: string, at: XY) => XY;
    /** K, and the share that is still liquid; null: nobody knows */
    warmthOf: (id: string) => { temperature: number; liquid: number } | null;
    /** J that dissolving gives to a liquid */
    onHeat: (id: string, joules: number) => void;
    /** where those are that flow */
    flowing?: () => Touch | null;
  },
): SolutionPlay | null => {
  const found = solutesOf(things).slice(0, MOST);
  if (!found.length) {
    return null;
  }
  const kilograms = (element: ExcalidrawElement, density: number) => {
    // in the order in which heat reads it: it is the same thing
    const { mass, depth = DEPTH, density: said } = ownRules(element);
    return (
      ownHeat(element)?.weight ??
      mass ??
      areaOf(element) * depth * (said ?? density)
    );
  };
  const solutes = found.map((element) => {
    const matter = readMatter(element)!;
    return { element, matter, mass: kilograms(element, matter.density) };
  });
  const own = new Set(found.map(({ id }) => id));
  const pools = things.flatMap((element) => {
    const matter = own.has(element.id) ? null : readMatter(element);
    return matter?.state === "liquid" && matter.polar >= 0.5
      ? [{ element, matter, mass: kilograms(element, matter.density) }]
      : [];
  });
  const poolIds = new Set(pools.map(({ element }) => element.id));
  const movers = things.filter(({ id }) => !own.has(id) && !poolIds.has(id));
  const edges = new Map(
    pools.map(({ element }) => [element.id, edgeOf(element)]),
  );
  const isIn = ({ id }: ExcalidrawElement, at: XY) => {
    const flow = flowing();
    if (flow?.has(id)) {
      return flow.isAt(id, at);
    }
    const edge = edges.get(id)!;
    return edge.length > 2 && isInside(at, edge);
  };
  const middles = new Map(
    [...movers, ...found].map((one) => [one.id, middleOf(one)]),
  );

  let parts = new Map<string, Part>();
  let speeds = new Map<string, number>();
  let places = new Map<string, XY>();
  let time = 0;
  let last = 0;

  const doseOf = ({ element, mass }: typeof solutes[number]) =>
    setOf(element.id)?.dose ?? mass;
  const solventOf = ({ element, mass }: typeof pools[number]) =>
    mass * (warmthOf(element.id)?.liquid ?? 1);
  const temperatureOf = (id: string) => warmthOf(id)?.temperature ?? ROOM;
  const whereNow = (element: ExcalidrawElement): XY => {
    const [x, y] = middles.get(element.id)!;
    const [dx, dy] = movedBy(element.id);
    return [x + dx, y + dy];
  };

  /** What lies in a liquid by now is given to it. */
  const pour = (isStart = false) => {
    for (const solute of solutes) {
      const { id } = solute.element;
      const part = parts.get(id);
      if (part) {
        // more of it was asked for, or less: what is dissolved stays
        const more = doseOf(solute) - part.given;
        if (more) {
          if (more > 0) {
            part.since = time;
          }
          part.grains = Math.max(0, part.grains + more);
          part.given = part.grains + part.dissolved;
        }
        continue;
      }
      const at = isStart ? middles.get(id)! : whereNow(solute.element);
      const pool = [...pools]
        .reverse()
        .find(({ element }) =>
          isIn(element, isStart ? at : within(element.id, at)),
        );
      if (pool) {
        const dose = doseOf(solute);
        parts.set(id, {
          ...{ pool: pool.element.id, dissolved: 0, grains: dose },
          ...{ given: dose, since: time },
          from: isStart ? at : within(pool.element.id, at),
        });
      }
    }
  };
  const stir = (seconds: number) => {
    const then = places;
    const now = new Map<string, XY>();
    for (const { element } of pools) {
      const fastest = movers.reduce((most, mover) => {
        // what goes along with the liquid doesn't stir it
        const key = `${element.id} ${mover.id}`;
        const at = within(element.id, whereNow(mover));
        const before = then.get(key);
        now.set(key, at);
        return before && isIn(element, at)
          ? Math.max(
              most,
              Math.hypot(at[0] - before[0], at[1] - before[1]) / 100 / seconds,
            )
          : most;
      }, 0);
      const old = speeds.get(element.id) ?? 0;
      speeds.set(
        element.id,
        Math.max(fastest, old * Math.exp(-seconds / CALMS)),
      );
    }
    places = now;
  };
  const speedOf = (id: string) => {
    const flow = flowing();
    return Math.max(
      ...[speeds.get(id) ?? 0, setOf(id)?.stirring ?? 0],
      flow?.has(id) ? flow.speed(id) : 0,
    );
  };
  const matterNow = ({ element, matter }: typeof solutes[number]): Matter => ({
    ...matter,
    grain: setOf(element.id)?.grain ?? matter.grain,
  });

  /** What of the same kind is in a liquid counts together. */
  const kindsIn = (pool: string) => {
    const kinds = new Map<string, typeof solutes>();
    for (const solute of solutes) {
      if (parts.get(solute.element.id)?.pool === pool) {
        const { of, name, density, cold, hot } = solute.matter;
        const key = JSON.stringify([of, name, density, cold, hot]);
        kinds.set(key, [...(kinds.get(key) ?? []), solute]);
      }
    }
    return [...kinds.values()];
  };
  const inPool = (pool: string) =>
    solutes.flatMap((solute) => {
      const part = parts.get(solute.element.id);
      return part?.pool === pool ? [{ ...solute, part }] : [];
    });
  const read = (id: string): Solved | null => {
    const pool = pools.find(({ element }) => element.id === id);
    const part = parts.get(id);
    const own = pool
      ? inPool(id)
      : part
      ? kindsIn(part.pool)
          .find((all) => all.some(({ element }) => element.id === id))!
          .map((solute) => ({ ...solute, part: parts.get(solute.element.id)! }))
      : [];
    const into = pool ?? pools.find(({ element }) => element.id === part?.pool);
    if (!into) {
      return null;
    }
    const solvent = solventOf(into);
    const warm = temperatureOf(into.element.id);
    const kinds = pool ? kindsIn(id).map(([first]) => first) : own.slice(0, 1);
    const [dissolved, sediment] = own.reduce(
      ([a, b], { part }) => [a + part.dissolved, b + part.grains],
      [0, 0],
    );
    return {
      concentration: solvent > 0 ? (100 * dissolved) / solvent : 0,
      solubility: kinds.reduce(
        (sum, { matter }) => sum + 100 * holds(matter, warm),
        0,
      ),
      ...{ dissolved, sediment },
    };
  };
  const reset = () => {
    parts = new Map();
    speeds = new Map();
    places = new Map();
    [time, last] = [0, 0];
    pour(true);
  };
  reset();

  return {
    reset,
    hold: () => ({
      parts: new Map([...parts].map(([id, part]) => [id, { ...part }])),
      ...{ speeds: new Map(speeds), places: new Map(places), time },
    }),
    takeOver: (held, isSame, steps) => {
      [time, last] = [held.time, steps];
      // what was put into it just now is found when it goes on
      parts = new Map(
        [...held.parts].flatMap(([id, part]) =>
          own.has(id) && poolIds.has(part.pool) && [id, part.pool].every(isSame)
            ? [[id, { ...part }] as const]
            : [],
        ),
      );
      speeds = new Map([...held.speeds].filter(([id]) => isSame(id)));
      places = new Map(held.places);
    },
    tick: (seconds, steps) => {
      if (steps !== last + 1) {
        reset();
      }
      last = steps;
      time += seconds;
      pour();
      stir(seconds);
      const now = parts;
      for (const pool of pools) {
        const { id } = pool.element;
        const solvent = solventOf(pool);
        for (const kind of kindsIn(id)) {
          const heaps = kind.map((solute) => {
            const part = now.get(solute.element.id)!;
            const { dissolved, grains, given: poured } = part;
            return {
              part,
              heap: { dissolved, grains, poured, matter: matterNow(solute) },
            };
          });
          const into = exchange(
            heaps.map(({ heap }) => heap),
            {
              ...{ seconds, solvent, density: pool.matter.density },
              ...{ temperature: temperatureOf(id), speed: speedOf(id) },
            },
          );
          let joules = 0;
          heaps.forEach(({ part, heap }, i) => {
            part.dissolved += into[i];
            part.grains -= into[i];
            joules -= into[i] * heap.matter.cools;
          });
          if (joules) {
            onHeat(id, joules);
          }
        }
      }
    },
    read,
    shareOf: (id) => (parts.has(id) ? 0 : 1),
    changed: () =>
      pools.map((pool) => {
        const solvent = solventOf(pool) || Infinity;
        const all = inPool(pool.element.id).map(({ matter, part }) => ({
          ...{ matter, share: part.dissolved / solvent },
        }));
        return {
          id: pool.element.id,
          density: densityWith(pool.matter.density, all),
          index: indexWith(pool.matter.index, all),
        };
      }),
    view: () =>
      pools.map((pool) => {
        const { id } = pool.element;
        const all = inPool(id);
        /** units² for each m³: a liquid may weigh other than it is drawn */
        const each =
          (areaOf(pool.element) * 10_000 * pool.matter.density) / pool.mass;
        const solvent = solventOf(pool);
        const colorOf = ({ backgroundColor, strokeColor }: ExcalidrawElement) =>
          backgroundColor === "transparent" ? strokeColor : backgroundColor;
        return {
          pool: id,
          heaps: all.map(({ element, matter, part }) => ({
            id: element.id,
            // round grains fill six tenths of the room they take
            area: (part.grains / (matter.density * 0.6)) * each,
            color: colorOf(element),
          })),
          falling: all.flatMap(({ element, part }) =>
            time - part.since < 1.2 && part.grains > 0
              ? [
                  {
                    ...{ id: element.id, from: part.from },
                    share: (time - part.since) / 1.2,
                    color: colorOf(element),
                  },
                ]
              : [],
          ),
          tints: all.flatMap(({ matter: { tint }, part }) =>
            tint && part.dissolved && solvent > 0
              ? [
                  {
                    color: tint[0],
                    share:
                      1 - Math.exp((-100 * part.dissolved) / solvent / tint[1]),
                  },
                ]
              : [],
          ),
          speed: speedOf(id),
        };
      }),
    tell: () =>
      solutes.flatMap(({ element: { id } }) => {
        const part = parts.get(id);
        const solved = part && read(id);
        return solved ? [{ id, into: part.pool, ...solved }] : [];
      }),
  };
};
