/**
 * The drawn things of a scene as warm things: bodies, heaters that heat what
 * they touch, rods from one to another, and thermometers for what they are on.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { DEPTH } from "../physics/rules";

import { createHeat, SUBSTANCES } from "./heat";
import { amountOf, inWarmth, readHeat } from "./model";
import { createVapor } from "./vapor";

import type { Touch } from "../flow/touch";
import type { Heat, Joint, State } from "./heat";
import type { Amount, HeatPart, Role } from "./model";
import type { Vapor, Ways } from "./vapor";

type Box = readonly [left: number, top: number, right: number, bottom: number];
type Setting = Partial<Record<Amount, number>>;
type Is = (id: string) => boolean;
type Part = { id: string; heat: HeatPart; ends: readonly XY[] | null };
type XY = readonly [x: number, y: number];

/** K of the air */
export const AIR = 293.15;
/** units that two may be apart and still touch: hands draw it */
const NEAR = 6;
/** W/K for each metre along which two touch */
export const TOUCH = 100;
/** W/K that steam gives to each metre of a cold thing: it is at once about as
 * warm as the steam */
const STEAMS_ON = 1000;
/** units in a metre */
const METRE = 100;
/** as many as are reckoned */
const MOST = 60;
/** steps for which what flows is taken to touch the same */
const LASTS = 6;

export type HeatView = {
  is: "body" | "thermometer";
  box: Box;
  state: State;
  /** its ice is told from its water */
  fluid: boolean;
  /** of what there was at the start; the rest is steam elsewhere */
  left: number;
  /** kg/s of steam that rise from it, and how far, up to what is above it */
  flow: number;
  rises: number;
  /** kg of water that lie on it */
  wet: number;
  /** it is painted where it flows: its box is only around that */
  flows: boolean;
};
/** kg: what there is of a body, what it gave off as steam, what became water
 * again on it, and the steam within it */
export type Amounts = Record<"mass" | "gave" | "wet" | "within", number>;
export type HeldHeat = {
  heat: ReturnType<Heat["hold"]>;
  vapor: ReturnType<Vapor["hold"]> | null;
};
export type HeatPlay = {
  /** as at the start */
  reset(): void;
  hold(): HeldHeat;
  takeOver(held: HeldHeat, isSame: Is, steps: number): void;
  view(): HeatView[];
  tick(seconds: number, steps: number): void;
  /** J that something else than a heater gives to a body */
  give(id: string, joules: number): void;
  /** of a body, or of the one a thermometer is on; null: there is none */
  read(id: string): State | null;
  amounts(id: string): Amounts | null;
  tell(): (Partial<State> & Partial<Amounts> & { id: string; is: Role })[];
  /** kg and J of everything, for tests */
  totals(): { kg: number; joules: number; given: number; lost: number };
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

const sharesOf = (along: readonly number[]) => {
  const all = along.reduce((sum, one) => sum + one, 0);
  return along.map((one) => (all ? one / all : 0));
};
/** What a heater touches, each with its share of the heat. */
export const heatedBy = (heater: Box, bodies: readonly Box[]): number[] => {
  return sharesOf(bodies.map((body) => touching(heater, body)));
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
  /** where those are that flow */
  flowing: () => Touch | null = () => null,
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
  const flows = (id: string) => !!flowing()?.has(id);
  /** looking at all that flows takes long: it is done now and then */
  let looked = { at: -1, told: new Map<string, unknown>() };
  let last = 0;
  const lookAt = <T>(key: string, look: (touch: Touch) => T): T => {
    const at = Math.floor(last / LASTS);
    if (looked.at !== at) {
      looked = { at, told: new Map() };
    }
    if (!looked.told.has(key)) {
      looked.told.set(key, look(flowing()!));
    }
    return looked.told.get(key) as T;
  };
  const boxNow = (id: string): Box => {
    const spread = flows(id) && lookAt(id, (touch) => touch.bounds(id));
    if (spread) {
      return spread;
    }
    const [left, top, right, bottom] = boxOf(byId.get(id)!);
    const [x, y] = movedBy(id);
    return [left + x, top + y, right + x, bottom + y];
  };
  const bodyAt = (point: XY) =>
    bodies.find(({ id }) =>
      flows(id)
        ? lookAt(`${id} ${point}`, (touch) => touch.isAt(id, point))
        : isOn(boxNow(id), point),
    ) ?? null;
  /** Units along which two of them touch just now. */
  const alongNow = (a: string, b: string) =>
    flows(a) || flows(b)
      ? lookAt(`${a} ${b}`, (touch) =>
          !flows(b)
            ? touch.along(a, boxNow(b))
            : !flows(a)
            ? touch.along(b, boxNow(a))
            : touch.between(a, b),
        )
      : touching(boxNow(a), boxNow(b));

  let heat: Heat | null = null;
  let vapor: Vapor | null = null;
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
      warm.map(({ mass, temperature }, i) => [
        ...[mass, temperature, now(bodies[i], "steams")],
        now(bodies[i], "dries"),
      ]),
    );
    if (!heat || key !== made) {
      [heat, made] = [createHeat(warm), key];
      const pools = bodies.flatMap((part) => {
        const { width, customData } = byId.get(part.id)!;
        const { substance } = warm.find(({ id }) => id === part.id)!;
        const depth = Number(customData?.physics?.depth) || DEPTH;
        return now(part, "steams") >= 0.5
          ? [
              {
                ...{ id: part.id, substance, dries: now(part, "dries") },
                molar: part.heat.matter?.molar ?? 18.015,
                area: (width / METRE) * depth,
              },
            ]
          : [];
      });
      vapor = pools.length ? createVapor(heat, pools) : null;
    }
    return heat;
  };

  const jointsNow = () => {
    const joints: Joint[] = [];
    bodies.forEach((body, i) => {
      const loses = now(body, "loses");
      if (loses) {
        joints.push({ from: body.id, to: null, conducts: loses });
      }
      for (let k = 0; k < i; k++) {
        const along = alongNow(body.id, bodies[k].id);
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
      const shares = sharesOf(bodies.map(({ id }) => alongNow(heater.id, id)));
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

  const rooms = parts.filter(({ heat: { is } }) => is === "room");
  const isSolid = ({ heat: { matter, substance } }: Part) =>
    matter ? matter.state === "solid" : (substance ?? "water") !== "water";
  /** The smallest room around it. */
  const roomOf = (id: string) => {
    const [left, top, right, bottom] = boxNow(id);
    return rooms
      .map((room) => ({ id: room.id, box: boxNow(room.id) }))
      .filter(
        ({ box }) =>
          box[0] - NEAR <= left &&
          box[1] - NEAR <= top &&
          box[2] + NEAR >= right &&
          box[3] + NEAR >= bottom,
      )
      .sort((a, b) => a.box[2] - a.box[0] - (b.box[2] - b.box[0]))[0];
  };
  /** Where its steam goes, and what is cold there or above it. */
  const waysOf = (id: string): Ways & { rises: number } => {
    const [left, top, right] = boxNow(id);
    const around = roomOf(id);
    let rises = around ? top - around.box[1] : 120;
    const cold = bodies.flatMap((body) => {
      if (body.id === id) {
        // in a room it takes its own steam back once it is colder
        const wide = (right - left) / METRE;
        return around ? [{ id, conducts: STEAMS_ON * wide }] : [];
      }
      const box = boxNow(body.id);
      const wide = around
        ? Math.min(box[2], around.box[2]) - Math.max(box[0], around.box[0])
        : Math.min(box[2], right) - Math.max(box[0], left);
      const isThere = around
        ? box[3] >= around.box[1] - NEAR && box[1] <= around.box[3] + NEAR
        : box[3] <= top + NEAR;
      if (
        !isSolid(body) ||
        !isThere ||
        wide <= 0 ||
        // what is in a room of its own is shut off
        (roomOf(body.id)?.id ?? around?.id) !== around?.id
      ) {
        return [];
      }
      if (box[3] <= top + NEAR) {
        rises = Math.min(rises, Math.max(0, top - box[3]));
      }
      return [{ id: body.id, conducts: (STEAMS_ON * wide) / METRE }];
    });
    return { room: around?.id ?? null, cold, rises };
  };

  const amounts = (id: string): Amounts | null => {
    const part = parts.find((one) => one.id === id);
    if (!part || (part.heat.is !== "body" && part.heat.is !== "room")) {
      return null;
    }
    const mass = settle().massOf(id);
    return {
      mass,
      gave: vapor?.gave(id) ?? 0,
      wet: vapor?.wet(id) ?? 0,
      within: part.heat.is === "room" ? vapor?.within(id) ?? 0 : 0,
    };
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

  return {
    hold: () => ({ heat: settle().hold(), vapor: vapor?.hold() ?? null }),
    takeOver: (held, isSame, steps) => {
      looked = { at: -1, told: new Map() };
      last = steps;
      settle().takeOver(held.heat, isSame);
      if (held.vapor) {
        vapor?.takeOver(held.vapor, isSame);
      }
    },
    reset: () => {
      looked = { at: -1, told: new Map() };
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
        if (!state || (is !== "body" && is !== "thermometer")) {
          return [];
        }
        const part = bodies.find((one) => one.id === id);
        const steams = !!part && now(part, "steams") >= 0.5;
        return [
          {
            ...{ is, box: boxNow(id), state, fluid },
            left: steams
              ? Math.min(1, settle().massOf(id) / now(part, "weight"))
              : 1,
            flow: vapor?.flow(id) ?? 0,
            rises: steams ? waysOf(id).rises : 0,
            wet: vapor?.wet(id) ?? 0,
            flows: flows(id),
          },
        ];
      }),
    tick: (seconds, steps) => {
      if (steps !== last + 1) {
        heat = null;
      }
      last = steps;
      settle().tick(seconds, jointsNow(), wattsNow(), AIR);
      vapor?.tick(seconds, waysOf);
    },
    give: (id, joules) => settle().give(id, joules),
    read,
    amounts,
    totals: () => {
      const { held, kg: there, given, lost } = settle().totals();
      const others = Object.values(vapor?.totals() ?? {});
      return {
        kg: there + others.reduce((sum, { kg }) => sum + kg, 0),
        joules: held + others.reduce((sum, { joules }) => sum + joules, 0),
        ...{ given, lost },
      };
    },
    tell: () =>
      parts.flatMap(({ id, heat: { is } }) => {
        const state = read(id);
        const kg = vapor && amounts(id);
        return state || is === "room" ? [{ id, is, ...state, ...kg }] : [];
      }),
  };
};
