/**
 * The drawn things of a scene as warm things: bodies, heaters that heat what
 * they touch, rods from one to another, and thermometers for what they are on.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createHeat, SUBSTANCES } from "./heat";
import { amountOf, inWarmth, readHeat } from "./model";

import type { Heat, Joint, State } from "./heat";
import type { Amount, HeatPart, Role } from "./model";

type Box = readonly [left: number, top: number, right: number, bottom: number];
type Setting = Partial<Record<Amount, number>>;
type Part = { id: string; heat: HeatPart; ends: readonly XY[] | null };
type XY = readonly [x: number, y: number];

/** K of the air */
export const AIR = 293.15;
/** units that two may be apart and still touch: hands draw it */
const NEAR = 6;
/** W/K for each metre along which two touch */
export const TOUCH = 100;
/** units in a metre */
const METRE = 100;
/** as many as are reckoned */
const MOST = 60;

export type HeatView = {
  is: "body" | "thermometer";
  box: Box;
  state: State;
  /** its ice is told from its water */
  fluid: boolean;
};
export type HeatPlay = {
  /** as at the start */
  reset(): void;
  view(): HeatView[];
  tick(seconds: number, steps: number): void;
  /** J that something else than a heater gives to a body */
  give(id: string, joules: number): void;
  /** of a body, or of the one a thermometer is on; null: there is none */
  read(id: string): State | null;
  tell(): (State & { id: string; is: Role })[];
};

const boxOf = ({ x, y, width, height }: ExcalidrawElement): Box => [
  x,
  y,
  x + width,
  y + height,
];
/** Units along which two boxes touch, 0 when they don't. */
export const touching = (a: Box, b: Box) => {
  const [wide, high] = [0, 1].map(
    (i) => Math.min(a[i + 2], b[i + 2]) - Math.max(a[i], b[i]),
  );
  return wide < -NEAR || high < -NEAR ? 0 : Math.max(0, wide, high);
};
const isOn = ([left, top, right, bottom]: Box, [x, y]: XY) =>
  x >= left - NEAR &&
  x <= right + NEAR &&
  y >= top - NEAR &&
  y <= bottom + NEAR;

/** What a heater touches, each with its share of the heat. */
export const heatedBy = (heater: Box, bodies: readonly Box[]): number[] => {
  const along = bodies.map((body) => touching(heater, body));
  const all = along.reduce((sum, one) => sum + one, 0);
  return along.map((one) => (all ? one / all : 0));
};
/** Of drawn things at rest: the bodies that a heater heats. */
export const targetsOf = (
  heater: ExcalidrawElement,
  things: readonly ExcalidrawElement[],
) => {
  const bodies = things
    .filter((element) => readHeat(element)?.is === "body")
    .slice(0, MOST);
  const shares = heatedBy(boxOf(heater), bodies.map(boxOf));
  return bodies.flatMap((element, i) =>
    shares[i] ? [{ element, share: shares[i] }] : [],
  );
};

export const createWarmth = (
  things: readonly ExcalidrawElement[],
  setOf: (id: string) => Setting | undefined,
  /** how far it has moved since the start, of what moves */
  movedBy: (id: string) => XY = () => [0, 0],
): HeatPlay | null => {
  const byId = new Map(things.map((element) => [element.id, element]));
  const parts = inWarmth(things)
    .flatMap((element): Part[] => {
      const heat = readHeat(element);
      if (!heat) {
        return [];
      }
      const { id, x, y } = element;
      const points = "points" in element ? element.points : null;
      const ends = points && [points[0], points[points.length - 1]];
      return [
        { id, heat, ends: ends && ends.map(([a, b]) => [x + a, y + b] as XY) },
      ];
    })
    .slice(0, MOST);
  // the uppermost first: that is what a thermometer or a rod is on
  const bodies = parts.filter(({ heat }) => heat.is === "body").reverse();
  if (!bodies.length) {
    return null;
  }
  const now = ({ id, heat }: Part, key: Amount) =>
    setOf(id)?.[key] ?? amountOf(heat, key);
  const boxNow = (id: string): Box => {
    const [left, top, right, bottom] = boxOf(byId.get(id)!);
    const [x, y] = movedBy(id);
    return [left + x, top + y, right + x, bottom + y];
  };
  const bodyAt = (point: XY) =>
    bodies.find(({ id }) => isOn(boxNow(id), point)) ?? null;

  let heat: Heat | null = null;
  let made = "";
  /** As it is set: another weight or start, and it begins anew. */
  const settle = () => {
    const warm = bodies.map((part) => ({
      id: part.id,
      substance: part.heat.matter ?? SUBSTANCES[part.heat.substance ?? "water"],
      mass: now(part, "weight"),
      temperature: now(part, "warmth"),
    }));
    const key = JSON.stringify(
      warm.map(({ mass, temperature }) => [mass, temperature]),
    );
    if (!heat || key !== made) {
      [heat, made] = [createHeat(warm), key];
    }
    return heat;
  };

  const jointsNow = () => {
    const boxes = bodies.map(({ id }) => boxNow(id));
    const joints: Joint[] = [];
    bodies.forEach((body, i) => {
      const loses = now(body, "loses");
      if (loses) {
        joints.push({ from: body.id, to: null, conducts: loses });
      }
      for (let k = 0; k < i; k++) {
        const along = touching(boxes[i], boxes[k]);
        if (along) {
          joints.push({
            ...{ from: body.id, to: bodies[k].id },
            conducts: (TOUCH * along) / METRE,
          });
        }
      }
    });
    for (const rod of parts) {
      if (rod.heat.is === "rod" && rod.ends) {
        const [from, to] = rod.ends.map(bodyAt);
        if (from && to && from !== to) {
          joints.push({
            ...{ from: from.id, to: to.id },
            conducts: now(rod, "conducts"),
          });
        }
      }
    }
    return joints;
  };
  /** A heater shares what it gives among those it touches. */
  const wattsNow = () => {
    const watts = new Map<string, number>();
    for (const heater of parts) {
      if (heater.heat.is !== "heater" || now(heater, "on") < 0.5) {
        continue;
      }
      const box = boxNow(heater.id);
      const shares = heatedBy(
        box,
        bodies.map(({ id }) => boxNow(id)),
      );
      shares.forEach((share, i) => {
        if (share) {
          const { id } = bodies[i];
          const own = now(heater, "watts") * share;
          watts.set(id, (watts.get(id) ?? 0) + own);
        }
      });
    }
    return watts;
  };

  const read = (id: string): State | null => {
    const part = parts.find((one) => one.id === id);
    if (part?.heat.is === "body") {
      return settle().read(id);
    }
    if (part?.heat.is !== "thermometer") {
      return null;
    }
    // its bulb is at its lower end
    const [left, , right, bottom] = boxNow(id);
    const body = bodyAt([(left + right) / 2, bottom]);
    return body && settle().read(body.id);
  };

  let last = 0;
  return {
    reset: () => {
      heat = null;
      last = 0;
    },
    view: () =>
      parts.flatMap(({ id, heat: { is, matter, substance = "water" } }) => {
        // through what lets light in one sees its ice
        const fluid = matter
          ? matter.clear > 0.5 && matter.fusion > 0
          : substance === "water";
        const state = is === "body" || is === "thermometer" ? read(id) : null;
        return state && (is === "body" || is === "thermometer")
          ? [{ is, box: boxNow(id), state, fluid }]
          : [];
      }),
    tick: (seconds, steps) => {
      if (steps !== last + 1) {
        heat = null;
      }
      last = steps;
      settle().tick(seconds, jointsNow(), wattsNow(), AIR);
    },
    give: (id, joules) => settle().give(id, joules),
    read,
    tell: () =>
      parts.flatMap(({ id, heat: { is } }) => {
        const state = read(id);
        return state ? [{ id, is, ...state }] : [];
      }),
  };
};
