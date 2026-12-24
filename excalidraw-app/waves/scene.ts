/**
 * The drawn things of a scene as tanks of water and what is in them. A tank
 * stays where it was drawn; all else may be moved while waves run.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { pointsOf, surfaceOf } from "../optics/surfaces";

import { amountOf, readWave } from "./model";
import { createTank, FASTEST } from "./tank";

import type { Matrix } from "../physics/engine";
import type { Amount, Wave } from "./model";
import type { Source, Tank, XY } from "./tank";

/** 1 m of a drawing, in units */
const METRE = 100;
const CELLS = 200;
const FEWEST = 40;
/** steps of the grid in one of the scene, at most */
const MOST_STEPS = 2;
const MOST_TANKS = 2;
/** a wave shorter than so many cells isn't shown as it should be */
const SHORTEST = 7;
const SAME: Matrix = [1, 0, 0, 1, 0, 0];

type Box = { x: number; y: number; width: number; height: number };
type Part = { element: ExcalidrawElement; wave: Wave };
type Held = { id: string; box: Box; tank: Tank; most: number; cells: number };

export type Told = {
  tank: string;
  /** cm between two places it is reckoned at */
  cell: number;
  sources: { id: string; wavelength: number; tooShort: boolean }[];
  probes: { id: string; now: number; height: number }[];
};
export type Waves = {
  /** `seconds` later; begins anew when the scene did */
  tick(seconds: number, steps: number): void;
  tanks(): readonly {
    id: string;
    box: Box;
    paint(columns: number, rows: number): Float32Array;
  }[];
  read(id: string): { now: number; height: number } | null;
  /** cm */
  wavelengthOf(id: string): number;
  tell(): Told[];
};

const outlineOf = (element: ExcalidrawElement, matrix: Matrix): XY[] => {
  if (element.type !== "ellipse") {
    const points = pointsOf(element, matrix);
    return "points" in element ? points : [...points, points[0]];
  }
  const { x, y, width, height, angle } = element;
  const [a, b, c, d, e, f] = matrix;
  const round = Array.from({ length: 48 }, (_, i): XY => {
    const at = (i * Math.PI) / 24;
    const [dx, dy] = [(Math.cos(at) * width) / 2, (Math.sin(at) * height) / 2];
    const px = x + width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle);
    const py = y + height / 2 + dx * Math.sin(angle) + dy * Math.cos(angle);
    return [a * px + c * py + e, b * px + d * py + f];
  });
  return [...round, round[0]];
};
const middleOf = (points: readonly XY[]): XY => {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  return [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
};
const isIn = ({ x, y, width, height }: Box, [px, py]: XY) =>
  px >= x && py >= y && px <= x + width && py <= y + height;

/** The first place of a line that is in the box: its ends may be outside. */
const enters = (points: readonly XY[], box: Box): XY | undefined => {
  for (const [i, b] of points.entries()) {
    const a = points[Math.max(0, i - 1)];
    const count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5) || 1;
    for (let k = i ? 0 : count; k <= count; k++) {
      const share = k / count;
      const at: XY = [
        a[0] + (b[0] - a[0]) * share,
        a[1] + (b[1] - a[1]) * share,
      ];
      if (isIn(box, at)) {
        return at;
      }
    }
  }
  return undefined;
};

export const createWaves = (
  things: readonly ExcalidrawElement[],
  now: {
    placeOf(id: string): Matrix | undefined;
    /** what was set of it since it was drawn */
    setOf(id: string): Partial<Record<Amount, number>> | undefined;
    isSeen(id: string): boolean;
  },
  /** over 1 for a finer grid; it has steps of its own, never coarser ones */
  fine = 1,
): Waves | null => {
  const parts = things.flatMap((element): Part[] => {
    const wave = readWave(element);
    return wave ? [{ element, wave }] : [];
  });
  const basins = parts
    .filter(({ wave }) => wave.is === "tank")
    .slice(0, MOST_TANKS);
  if (!basins.length) {
    return null;
  }
  const waveOf = ({ element, wave }: Part): Wave => ({
    ...wave,
    ...now.setOf(element.id),
  });
  const partOf = (id: string) => parts.find(({ element }) => element.id === id);
  const outline = ({ element }: Part) =>
    outlineOf(element, now.placeOf(element.id) ?? SAME);
  const all = (is: Wave["is"]) =>
    parts.filter(
      ({ element, wave }) => wave.is === is && now.isSeen(element.id),
    );
  const speedAt = (basin: Part, at: XY) => {
    const medium = all("medium")
      .filter(({ element }) =>
        surfaceOf(element, now.placeOf(element.id) ?? SAME).holds?.(at),
      )
      .pop();
    return amountOf(waveOf(medium ?? basin), "speed") * METRE;
  };
  /** A line sends waves along all of it, another shape from its middle. */
  const pointsOfSource = (part: Part) => {
    const points = outline(part);
    return "points" in part.element ? points : [middleOf(points)];
  };

  const held = new Map<string, Held>();
  let known = "";
  let last = 0;

  const fill = (basin: Part) => {
    const { element } = basin;
    const { id, x, y, width, height } = element;
    const box = {
      x,
      y,
      width: Math.max(20, width),
      height: Math.max(20, height),
    };
    const speed = amountOf(waveOf(basin), "speed") * METRE;
    const media = all("medium").flatMap((part) => {
      const { holds } = surfaceOf(
        part.element,
        now.placeOf(part.element.id) ?? SAME,
      );
      return holds
        ? [{ holds, speed: amountOf(waveOf(part), "speed") * METRE }]
        : [];
    });
    const quickest = Math.max(speed, ...media.map((one) => one.speed));
    const side = Math.max(box.width, box.height);
    const cells = Math.round(
      Math.min(
        CELLS * Math.max(1, fine) ** 0.35,
        Math.max(FEWEST, (side * FASTEST * MOST_STEPS * 120) / quickest),
      ),
    );
    const was = held.get(id);
    const tank =
      was?.cells === cells
        ? was.tank
        : createTank([box.x, box.y, box.width, box.height], cells);
    const sources = all("source").flatMap((part): Source[] => {
      const wave = waveOf(part);
      const points = pointsOfSource(part);
      return enters(points, box)
        ? [
            {
              points,
              frequency: amountOf(wave, "frequency"),
              amplitude: amountOf(wave, "amplitude"),
              phase: (amountOf(wave, "phase") * Math.PI) / 180,
            },
          ]
        : [];
    });
    tank.set({
      ...{ speed, media, sources },
      damping: amountOf(waveOf(basin), "damping"),
      barriers: all("barrier").map(outline),
    });
    const most = Math.max(0, ...sources.map(({ amplitude }) => amplitude));
    // what still runs after a source was silenced is seen as it was
    held.set(id, { id, box, tank, cells, most: most || was?.most || 1 });
  };
  const settle = () => {
    const key = JSON.stringify(
      parts.map(({ element: { id } }) => [
        ...[id, now.placeOf(id), now.setOf(id), now.isSeen(id)],
      ]),
    );
    if (key !== known) {
      known = key;
      basins.forEach(fill);
    }
  };
  const read = (id: string) => {
    settle();
    const part = partOf(id);
    if (!part) {
      return null;
    }
    const at = middleOf(outline(part));
    const own = [...held.values()].find(({ box }) => isIn(box, at));
    return own
      ? { now: own.tank.at(at), height: own.tank.watch(id, at) }
      : null;
  };
  const wavelengthOf = (id: string) => {
    const part = partOf(id);
    const points = part ? pointsOfSource(part) : [];
    const basin = basins.find(({ element }) => enters(points, element));
    const at = basin && enters(points, basin.element);
    const frequency = part ? amountOf(waveOf(part), "frequency") : 0;
    return basin && at && frequency ? speedAt(basin, at) / frequency : NaN;
  };

  return {
    tick: (seconds, steps) => {
      if (steps !== last + 1) {
        held.forEach(({ tank }) => tank.reset());
      }
      last = steps;
      settle();
      held.forEach(({ tank, box }) => {
        for (const part of all("probe")) {
          const at = middleOf(outline(part));
          if (isIn(box, at)) {
            tank.watch(part.element.id, at);
          }
        }
        tank.tick(seconds);
      });
    },
    tanks: () => {
      settle();
      return [...held.values()].map(({ id, box, tank, most }) => ({
        ...{ id, box },
        paint: (columns, rows) => tank.paint(columns, rows, most),
      }));
    },
    read,
    wavelengthOf,
    tell: () => {
      settle();
      return [...held.values()].map(({ id, box, tank }) => ({
        ...{ tank: id, cell: tank.cell },
        sources: all("source")
          .filter((part) => enters(pointsOfSource(part), box))
          .map(({ element }) => {
            const wavelength = wavelengthOf(element.id);
            return {
              ...{ id: element.id, wavelength },
              tooShort: wavelength < SHORTEST * tank.cell,
            };
          }),
        probes: all("probe")
          .filter((part) => isIn(box, middleOf(outline(part))))
          .map(({ element }) => ({ id: element.id, ...read(element.id)! })),
      }));
    },
  };
};
