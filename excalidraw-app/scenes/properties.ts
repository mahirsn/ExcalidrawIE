/**
 * What of a scene can be set and read, in one place: controls, graphs and
 * agents find here what there is, in what unit, and within what limits. A
 * new kind of property is a new entry; nothing else has to know of it.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { imagesIn, leavesAt, receivedBy, turnedBy } from "../optics/measure";
import { areaOf, readMatter } from "../matter/model";
import { LIMITS as SOLUTE_LIMITS, solutesOf } from "../matter/solutions";
import {
  AMOUNTS,
  amountOf,
  LIMITS as LIGHT_LIMITS,
  readOptics,
} from "../optics/model";
import { DEPTH, LIMITS, ownRules, readRules } from "../physics/rules";
import {
  amountOf as circuitAmountOf,
  AMOUNTS as CIRCUIT_AMOUNTS,
  LIMITS as CIRCUIT_LIMITS,
  readCircuit,
} from "../circuits/model";
import {
  amountOf as gasAmountOf,
  AMOUNTS as GAS_AMOUNTS,
  LIMITS as GAS_LIMITS,
  readGas,
} from "../gas/model";
import {
  amountOf as heatAmountOf,
  AMOUNTS as HEAT_AMOUNTS,
  LIMITS as HEAT_LIMITS,
  readHeat,
} from "../heat/model";
import {
  AMOUNTS as VESSEL_AMOUNTS,
  LIMITS as VESSEL_LIMITS,
  readVessel,
  volumeOf,
} from "../vessels/model";
import {
  AMOUNTS as WAVE_AMOUNTS,
  LIMITS as WAVE_LIMITS,
  amountOf as waveAmountOf,
  readWave,
} from "../waves/model";

import { endsOf, placeOf, tiltOf } from "./start";

import type { Pose } from "../animation/timeline";
import type { Formed } from "../optics/measure";
import type { Amount, Role } from "../optics/model";
import type { Light, Thing } from "../optics/trace";
import type {
  Amount as CircuitAmount,
  PartKind as CircuitPart,
} from "../circuits/model";
import type { CircuitPlay, Reading as Flow } from "../circuits/scene";
import type { Amount as GasAmount, Role as GasRole } from "../gas/model";
import type { GasPlay, Reading as Warm } from "../gas/scene";
import type { State as Heated } from "../heat/heat";
import type { Amount as HeatAmount } from "../heat/model";
import type { HeatPlay } from "../heat/scene";
import type {
  Amount as SoluteAmount,
  SolutionPlay,
  Solved,
} from "../matter/solutions";
import type { Amount as VesselAmount } from "../vessels/model";
import type { Reading as Filled, VesselPlay } from "../vessels/scene";
import type { Amount as WaveAmount, Role as WaveRole } from "../waves/model";
import type { Waves } from "../waves/scene";
import type { LiveRule, Motion, Pinned, Reading } from "../physics/engine";
import type { Rules } from "../physics/rules";
import type { Scene } from "../physics/scene";
import type { Binding, Control, Kind, Value } from "./controls";
import type { Change } from "./start";

export const VECTORS = [
  "velocity",
  "acceleration",
  "weight",
  "components",
  "normal",
  "friction",
  "net",
] as const;
export type Vector = typeof VECTORS[number];
export type Action =
  | "play"
  | "pause"
  | "toggle"
  | "step"
  | "reset"
  | "defaults";

/** What a property is read from and written to, while a scene runs. */
export type Context = {
  readonly elements: ReadonlyMap<string, ExcalidrawElement>;
  readonly controls: ReadonlyMap<string, Control>;
  readonly physics: Scene | null;
  readonly motion: Motion | null;
  time(): number;
  /** J, m: of a body, against the lowest thing of the scene and its start */
  potentialOf(id: string): number;
  distanceOf(id: string): number;
  displacementOf(id: string): number;
  /** as it is when nothing sets it, in kg */
  massOf(id: string): number;
  /** the corner of the frame, on the canvas */
  readonly origin: readonly [number, number];
  /** where it is now, seen from that corner */
  placeOf(id: string): readonly [number, number];
  /** of what moves by steps of its own */
  poseOf(id: string): Pose | null;
  /** m from where it began: to the right and up */
  awayOf(id: string): readonly [number, number];
  /** false: it is only drawn, so it may be moved at any time */
  inPhysics(id: string): boolean;
  /** begins the scene anew, otherwise than it was drawn */
  begin(change: Change): void;
  /** what is set while it runs, by element: see `write` */
  set(id: string, rule: LiveRule, value: number | boolean): void;
  readonly frictionless: Set<string>;
  readonly vectors: Map<string, Set<Vector>>;
  readonly trails: Set<string>;
  readonly opacity: Map<string, number>;
  readonly settings: { speed: number; lean: number };
  /** what is set of a source, a glass or a lens, by element */
  readonly bent: Map<
    string,
    Partial<
      Record<
        | Amount
        | WaveAmount
        | CircuitAmount
        | GasAmount
        | HeatAmount
        | SoluteAmount
        | VesselAmount,
        number
      >
    >
  >;
  light(): { things: Thing[]; light: Light } | null;
  readonly waves: Waves | null;
  readonly circuit: CircuitPlay | null;
  readonly gases: GasPlay | null;
  readonly vessels: VesselPlay | null;
  readonly warmth: HeatPlay | null;
  readonly solutions: SolutionPlay | null;
  act(action: Action): void;
  controlValue(id: string, axis?: "x" | "y"): Value;
  setControl(id: string, value: Value): void;
};

export type Property = {
  id: string;
  name: { en: string; tr: string };
  group: "start" | "physics" | "look" | "measure" | "scene" | "control";
  type: "number" | "boolean" | "action" | "text";
  unit: string;
  min: number;
  max: number;
  step: number;
  /** what it applies to: an id, or "scene" */
  isOf(context: Context, id: string): boolean;
  /** as it was drawn, or as it is by itself */
  usual(context: Context, id: string): Value;
  read?(context: Context, id: string): Value;
  write?(context: Context, id: string, value: Value, binding: Binding): void;
  /** false: the scene goes back to its start when it is set */
  live: boolean;
  controls: readonly Kind[];
};

const DIALS: readonly Kind[] = [
  "slider",
  "number",
  "stepper",
  "knob",
  "xy",
  "dropdown",
  "radio",
  "button",
];
const SWITCHES: readonly Kind[] = ["toggle", "checkbox", "button"];
const SHOWS: readonly Kind[] = ["value", "gauge", "progress", "graph", "table"];

const isBody = ({ physics }: Context, id: string) =>
  !!physics?.bodies.some(({ ids }) => ids[0] === id);
const isSurface = (context: Context, id: string) =>
  isBody(context, id) ||
  !!context.physics?.grounds.some((one) => one.id === id);
const linkOf = ({ physics }: Context, id: string) =>
  physics?.links.find((one) => one.id === id);
const isThing = ({ elements }: Context, id: string) => elements.has(id);
const isLine = ({ elements }: Context, id: string) => {
  const element = elements.get(id);
  return !!element && !!endsOf(element);
};
const isFluid = ({ physics }: Context, id: string) =>
  !!physics?.fluids?.some((one) => one.id === id);
const isZone = ({ physics }: Context, id: string) =>
  !!physics?.fields?.some((one) => one.id === id);
/** What can feel a field, where there is one. */
const isInField = (context: Context, id: string) =>
  isSurface(context, id) &&
  (!!context.physics?.fields?.length ||
    [...context.elements.values()].some((one) => {
      const { charge, magnet, current } = readRules(one);
      return charge || magnet || current;
    }));
const isHinge = ({ physics }: Context, id: string) =>
  !!physics?.pins?.some((one) => one.id === id);
const isScene = (_: Context, id: string) => id === "scene";
const isControl = ({ controls }: Context, id: string) => controls.has(id);
const isKind =
  (...types: string[]) =>
  ({ elements }: Context, id: string) =>
    types.includes(elements.get(id)?.type ?? "");

type Name = readonly [tr: string, en: string];
type Base = Pick<Property, "id" | "group" | "unit" | "isOf"> & { name: Name };
const named = ({ name: [tr, en], ...rest }: Base) => ({
  ...rest,
  name: { tr, en },
});

const numberOf = (value: Value) => (value === true ? 1 : Number(value) || 0);

/** A number that decides how the scene begins. */
const start = (
  base: Base & { min: number; max: number; step: number },
  change: (id: string, value: number, binding: Binding) => Change,
  usual: Property["usual"],
): Property => ({
  ...base,
  ...named(base),
  type: "number",
  live: false,
  controls: DIALS,
  usual,
  write: (context, id, value, binding) =>
    context.begin(change(id, numberOf(value), binding)),
});

/** A number that a thing keeps, and that may change while it moves. */
const rule = (
  id: LiveRule & keyof typeof LIMITS,
  name: Name,
  unit: string,
  usual: number | ((context: Context, id: string) => number),
  isOf: Property["isOf"],
  step = 0.01,
  most?: number,
): Property => ({
  ...named({ id, name, group: "physics", unit, isOf }),
  type: "number",
  min: LIMITS[id][0],
  max: most ?? LIMITS[id][1],
  step,
  live: true,
  controls: DIALS,
  usual: (context, own) =>
    // one thing of a group weighs as much as all of it: they move as one
    (id === "mass" && context.inPhysics(own)
      ? context.massOf(own)
      : readRules(context.elements.get(own)!)[id]) ??
    (typeof usual === "number" ? usual : usual(context, own)),
  write: (context, own, value) => {
    const [least, limit] = LIMITS[id];
    context.set(own, id, Math.min(limit, Math.max(least, numberOf(value))));
  },
});

const long = ([x, y]: readonly [number, number]) => Math.hypot(x, y);

/** What is measured of a body. */
const measured = (
  id: string,
  name: Name,
  unit: string,
  read: (reading: Reading, context: Context, id: string) => number,
  [min, max]: readonly [number, number] = [0, 10],
): Property => ({
  ...named({ id, name, group: "measure", unit, isOf: isBody }),
  type: "number",
  ...{ min, max, step: 0 },
  live: true,
  controls: SHOWS,
  usual: () => 0,
  read: (context, own) => {
    const reading = context.motion?.read(own);
    return reading ? read(reading, context, own) : 0;
  },
});

const roleOf = ({ elements }: Context, id: string): Role | null => {
  const element = elements.get(id);
  return (element && readOptics(element)?.is) ?? null;
};
/** What a source, a glass, a lens or a mirror is like. */
const optical = (
  id: string,
  name: Name,
  unit: string,
  key: Amount,
  step: number,
  [min, max]: readonly [number, number] = [
    LIGHT_LIMITS[key][0],
    LIGHT_LIMITS[key][1],
  ],
): Property => ({
  ...named({
    ...{ id, name, group: "physics", unit },
    isOf: (context, own) => {
      const role = roleOf(context, own);
      return !!role && AMOUNTS[role].includes(key);
    },
  }),
  type: "number",
  ...{ min, max, step, live: true, controls: DIALS },
  usual: ({ elements }, own) => amountOf(readOptics(elements.get(own)!)!, key),
  write: ({ bent }, own, value) => {
    const [least, most] = LIGHT_LIMITS[key];
    bent.set(own, {
      ...bent.get(own),
      [key]: Math.min(most, Math.max(least, numberOf(value))),
    });
  },
});
/** What is measured of light: at `roles`. */
const lightAt = (
  id: string,
  name: Name,
  unit: string,
  roles: readonly Role[],
  read: (
    shone: { things: Thing[]; light: Light },
    id: string,
  ) => number | undefined,
  [min, max]: readonly [number, number],
): Property => ({
  ...named({
    ...{ id, name, group: "measure", unit },
    isOf: (context, own) => {
      const role = roleOf(context, own);
      return !!role && roles.includes(role);
    },
  }),
  type: "number",
  ...{ min, max, step: 0, live: true, controls: SHOWS },
  usual: () => 0,
  // a lens may have no image: that is no number
  read: ({ light }, own) => {
    const shone = light();
    return (shone && read(shone, own)) ?? NaN;
  },
});
const imageBy =
  (read: (formed: Formed) => number) =>
  (shone: { things: Thing[]; light: Light }, own: string) => {
    const formed = imagesIn(shone.things, shone.light).find(
      ({ through }) => through === own,
    );
    return formed && read(formed);
  };
const FORMING = ["lens", "mirror"] as const;

const waveOf = (element?: ExcalidrawElement) =>
  element ? readWave(element) : null;
/** What a tank, a source or another water is like. */
const watery = (
  id: string,
  name: Name,
  unit: string,
  key: WaveAmount,
  step: number,
): Property => {
  const [min, max] = WAVE_LIMITS[key];
  return {
    ...named({
      ...{ id, name, group: "physics", unit },
      isOf: ({ elements }, own) => {
        const wave = waveOf(elements.get(own));
        return !!wave && WAVE_AMOUNTS[wave.is].includes(key);
      },
    }),
    type: "number",
    ...{ min, max, step, live: true, controls: DIALS },
    usual: ({ elements }, own) => waveAmountOf(waveOf(elements.get(own))!, key),
    write: ({ bent }, own, value) => {
      bent.set(own, {
        ...bent.get(own),
        [key]: Math.min(max, Math.max(min, numberOf(value))),
      });
    },
  };
};
const waveAt = (
  id: string,
  name: Name,
  unit: string,
  roles: readonly WaveRole[],
  read: (waves: Waves, id: string) => number | undefined,
  [min, max]: readonly [number, number],
): Property => ({
  ...named({
    ...{ id, name, group: "measure", unit },
    isOf: ({ elements, waves }, own) =>
      !!waves && roles.includes(waveOf(elements.get(own))?.is as WaveRole),
  }),
  type: "number",
  ...{ min, max, step: 0, live: true, controls: SHOWS },
  usual: () => 0,
  read: ({ waves }, own) => (waves && read(waves, own)) ?? NaN,
});

/** What is where a thing is, by all others: its own charge doesn't count. */
const felt = (
  id: string,
  name: Name,
  unit: string,
  of: (there: ReturnType<Motion["fieldOver"]>) => number,
  [min, max]: readonly [number, number],
): Property => ({
  ...named({ ...{ id, name, group: "measure", unit }, isOf: isInField }),
  type: "number",
  ...{ min, max, step: 0, live: true, controls: SHOWS },
  usual: () => 0,
  read: ({ motion, physics }, own) => {
    const body = motion?.read(own);
    const ground = physics?.grounds.find((one) => one.id === own);
    if (!motion || (!body && !ground)) {
      return NaN;
    }
    const [xs, ys] = [0, 1].map((i) =>
      (ground?.points ?? []).map((point) => point[i]),
    );
    const at = body?.at ?? [
      (Math.min(...xs) + Math.max(...xs)) / 200,
      (Math.min(...ys) + Math.max(...ys)) / 200,
    ];
    return of(motion.fieldOver(at as [number, number], own));
  },
});

const partOf = ({ elements }: Context, id: string) => {
  const element = elements.get(id);
  return element ? readCircuit(element) : null;
};
/** What a part of a circuit is like. */
const electric = (
  id: string,
  name: Name,
  unit: string,
  key: Exclude<CircuitAmount, "closed">,
  [min, max, step]: readonly [number, number, number],
): Property => ({
  ...named({
    ...{ id, name, group: "physics", unit },
    isOf: (context, own) => {
      const part = partOf(context, own);
      return !!part && CIRCUIT_AMOUNTS[part.is].includes(key);
    },
  }),
  type: "number",
  ...{ min, max, step, live: true, controls: DIALS },
  usual: (context, own) => circuitAmountOf(partOf(context, own)!, key),
  write: ({ bent }, own, value) => {
    const [least, most] = CIRCUIT_LIMITS[key];
    bent.set(own, {
      ...bent.get(own),
      [key]: Math.min(most, Math.max(least, numberOf(value))),
    });
  },
});
const gasOf = ({ elements }: Context, id: string) => {
  const element = elements.get(id);
  return element ? readGas(element) : null;
};
/** What a part of a gas is like. */
const airy = (
  id: string,
  name: Name,
  unit: string,
  key: Exclude<GasAmount, "open">,
  step: number,
  [min, max]: readonly [number, number] = [
    GAS_LIMITS[key][0],
    GAS_LIMITS[key][1],
  ],
): Property => ({
  ...named({
    ...{ id, name, group: "physics", unit },
    isOf: (context, own) => {
      const part = gasOf(context, own);
      return !!part && GAS_AMOUNTS[part.is].includes(key);
    },
  }),
  type: "number",
  ...{ min, max, step, live: true, controls: DIALS },
  usual: (context, own) => gasAmountOf(gasOf(context, own)!, key),
  write: ({ bent }, own, value) => {
    const [least, most] = GAS_LIMITS[key];
    bent.set(own, {
      ...bent.get(own),
      [key]: Math.min(most, Math.max(least, numberOf(value))),
    });
  },
});
const warm = (
  id: string,
  key: keyof Warm,
  name: Name,
  unit: string,
  parts: readonly GasRole[],
  max: number,
): Property => ({
  ...named({
    ...{ id, name, group: "measure", unit },
    isOf: (context, own) => parts.includes(gasOf(context, own)?.is ?? "wall"),
  }),
  type: "number",
  ...{ min: 0, max, step: 0, live: true, controls: SHOWS },
  usual: () => 0,
  read: ({ gases }, own) => gases?.read(own)?.[key] ?? NaN,
});

/** A vessel, whether somebody said so or a pipe ends at it, or a pipe. */
const vesselOf = ({ vessels, elements }: Context, id: string) => {
  const element = elements.get(id);
  const part = element && vessels ? readVessel(element) : null;
  return part ?? (vessels?.read(id) ? { is: "vessel" as const } : null);
};
const filling = (
  id: string,
  name: Name,
  unit: string,
  key: Exclude<VesselAmount, "open">,
  step: number,
  [min, max]: readonly [number, number],
): Property => ({
  ...named({
    ...{ id, name, group: "physics", unit },
    isOf: (context, own) => {
      const part = vesselOf(context, own);
      return !!part && VESSEL_AMOUNTS[part.is].includes(key);
    },
  }),
  type: "number",
  ...{ min, max, step, live: true, controls: DIALS },
  usual: (context, own) => {
    const part = vesselOf(context, own)!;
    const said = (part as Partial<Record<VesselAmount, number>>)[key];
    const element = context.elements.get(own)!;
    return (
      said ??
      (key === "volume" && part.is === "vessel"
        ? volumeOf(element)
        : VESSEL_LIMITS[key][2])
    );
  },
  write: ({ bent }, own, value) => {
    const [least, most] = VESSEL_LIMITS[key];
    bent.set(own, {
      ...bent.get(own),
      [key]: Math.min(most, Math.max(least, numberOf(value))),
    });
  },
});
const filled = (
  id: string,
  key: keyof Filled,
  name: Name,
  unit: string,
  max: number,
): Property => ({
  ...named({
    ...{ id, name, group: "measure", unit },
    isOf: (context, own) => vesselOf(context, own)?.is === "vessel",
  }),
  type: "number",
  ...{ min: 0, max, step: 0, live: true, controls: SHOWS },
  usual: () => 0,
  read: ({ vessels }, own) => vessels?.read(own)?.[key] ?? NaN,
});

const heatOf = ({ elements }: Context, id: string) => {
  const element = elements.get(id);
  return element ? readHeat(element) : null;
};
/** People say it in °C, and it is reckoned in K. */
const ZERO = 273.15;
/** What a warm thing is like. */
const heated = (
  id: string,
  name: Name,
  unit: string,
  key: HeatAmount,
  step: number,
  [min, max]: readonly [number, number],
  from = 0,
): Property => ({
  ...named({
    ...{ id, name, group: "physics", unit },
    isOf: (context, own) => {
      const part = heatOf(context, own);
      return !!part && HEAT_AMOUNTS[part.is].includes(key);
    },
  }),
  type: "number",
  ...{ min, max, step, live: true, controls: DIALS },
  usual: (context, own) => heatAmountOf(heatOf(context, own)!, key) - from,
  write: ({ bent }, own, value) => {
    const [least, most] = HEAT_LIMITS[key];
    bent.set(own, {
      ...bent.get(own),
      [key]: Math.min(most, Math.max(least, numberOf(value) + from)),
    });
  },
});
const warmthOf = (
  id: string,
  name: Name,
  unit: string,
  [min, max]: readonly [number, number],
  of: (state: Heated) => number,
): Property => ({
  ...named({
    ...{ id, name, group: "measure", unit },
    isOf: (context, own) =>
      ["body", "thermometer"].includes(heatOf(context, own)?.is ?? ""),
  }),
  type: "number",
  ...{ min, max, step: 0, live: true, controls: SHOWS },
  usual: () => 0,
  read: ({ warmth }, own) => {
    const state = warmth?.read(own);
    return state ? of(state) : NaN;
  },
});

const isLiquid = (context: Context, id: string) => {
  const element = context.elements.get(id);
  return (
    !!context.solutions && !!element && readMatter(element)?.state === "liquid"
  );
};
const isSolute = ({ solutions, elements }: Context, id: string) =>
  !!solutions && solutesOf([...elements.values()]).some((one) => one.id === id);
/** What dissolves, and the liquid it is in. */
const dissolving = (
  id: string,
  name: Name,
  unit: string,
  key: SoluteAmount,
  step: number,
  [min, max]: readonly [number, number],
  usual: (element: ExcalidrawElement) => number,
): Property => ({
  ...named({
    ...{ id, name, group: "physics", unit },
    isOf: key === "stirring" ? isLiquid : isSolute,
  }),
  type: "number",
  ...{ min, max, step, live: true, controls: DIALS },
  usual: ({ elements }, own) => usual(elements.get(own)!),
  write: ({ bent }, own, value) => {
    const [least, most] = SOLUTE_LIMITS[key];
    bent.set(own, {
      ...bent.get(own),
      [key]: Math.min(most, Math.max(least, numberOf(value))),
    });
  },
});
const solvedOf = (
  key: keyof Solved,
  name: Name,
  unit: string,
  max: number,
): Property => ({
  ...named({
    ...{ id: key, name, group: "measure", unit },
    isOf: (context, own) => isLiquid(context, own) || isSolute(context, own),
  }),
  type: "number",
  ...{ min: 0, max, step: 0, live: true, controls: SHOWS },
  usual: () => 0,
  read: ({ solutions }, own) => solutions?.read(own)?.[key] ?? 0,
});

const flowing = (
  key: keyof Flow,
  name: Name,
  unit: string,
  parts: readonly CircuitPart[] | null,
  [min, max]: readonly [number, number],
): Property => ({
  ...named({
    ...{ id: key, name, group: "measure", unit },
    isOf: (context, own) => {
      const part = partOf(context, own);
      return !!part && (!parts || parts.includes(part.is));
    },
  }),
  type: "number",
  ...{ min, max, step: 0, live: true, controls: SHOWS },
  usual: () => 0,
  read: ({ circuit }, own) => circuit?.read(own)?.[key] ?? NaN,
});

const vector = (id: Vector, name: Name): Property => ({
  ...named({
    id: `show-${id}`,
    name,
    group: "look",
    unit: "",
    isOf: isBody,
  }),
  type: "boolean",
  ...{ min: 0, max: 1, step: 1 },
  live: true,
  controls: SWITCHES,
  usual: () => false,
  read: ({ vectors }, own) => !!vectors.get(own)?.has(id),
  write: ({ vectors }, own, value) => {
    const all = vectors.get(own) ?? new Set();
    vectors.set(own, all);
    if (value) {
      all.add(id);
    } else {
      all.delete(id);
    }
  },
});

const action = (id: Action, name: Name): Property => ({
  ...named({ id, name, group: "scene", unit: "", isOf: isScene }),
  type: "action",
  ...{ min: 0, max: 1, step: 1 },
  live: true,
  controls: ["button"],
  usual: () => false,
  write: (context, _, value) => {
    if (value) {
      context.act(id);
    }
  },
});

const sum = (context: Context, of: (id: string) => number) =>
  (context.physics?.bodies ?? []).reduce((all, { ids }) => all + of(ids[0]), 0);
const kineticOf = ({ mass, inertia, speed, spin }: Reading) =>
  (mass * long(speed) ** 2 + inertia * spin ** 2) / 2;
const middle = (context: Context, id: string) => context.elements.get(id)!;

export const PROPERTIES: Property[] = [
  // ---- how it begins ----
  start(
    {
      id: "tilt",
      name: ["Eğim açısı", "Inclination angle"],
      group: "start",
      unit: "°",
      isOf: isLine,
      ...{ min: -90, max: 90, step: 0.5 },
    },
    (id, value, { pivot, with: going }) => ({
      ...{ what: "tilt", id, value, pivot, with: going },
    }),
    ({ elements }, id) => tiltOf(elements.get(id)!),
  ),
  start(
    {
      id: "length",
      name: ["Uzunluk", "Length"],
      group: "start",
      unit: "m",
      isOf: isLine,
      ...{ min: 0.1, max: 50, step: 0.05 },
    },
    (id, value, { pivot }) => ({ what: "length", id, value, pivot }),
    ({ elements }, id) => {
      const [a, b] = endsOf(elements.get(id)!)!;
      return Math.hypot(b[0] - a[0], b[1] - a[1]) / 100;
    },
  ),
  start(
    {
      id: "angle",
      name: ["Dönme açısı", "Rotation angle"],
      group: "start",
      unit: "°",
      isOf: isKind("rectangle", "ellipse", "diamond", "text", "image"),
      ...{ min: -180, max: 180, step: 1 },
    },
    (id, value, { with: going }) => ({
      ...{ what: "angle", id, value, with: going },
    }),
    (context, id) => (middle(context, id).angle * 180) / Math.PI,
  ),
  start(
    {
      id: "radius",
      name: ["Yarıçap", "Radius"],
      group: "start",
      unit: "m",
      isOf: isKind("ellipse"),
      ...{ min: 0.03, max: 20, step: 0.01 },
    },
    (id, value) => ({ what: "size", id, value }),
    (context, id) => middle(context, id).width / 200,
  ),
  ...(["width", "height"] as const).map((what) =>
    start(
      {
        id: what,
        name:
          what === "width" ? ["Genişlik", "Width"] : ["Yükseklik", "Height"],
        group: "start",
        unit: "m",
        isOf: isKind("rectangle", "diamond", "ellipse"),
        ...{ min: 0.05, max: 50, step: 0.05 },
      },
      (id, value) => ({ what, id, value }),
      (context, id) => middle(context, id)[what] / 100,
    ),
  ),
  ...(["x", "y"] as const).map((what, axis) => ({
    ...start(
      {
        id: what,
        name:
          what === "x"
            ? ["Yatay konum", "Horizontal position"]
            : ["Düşey konum", "Vertical position"],
        group: "start",
        unit: "",
        isOf: isThing,
        ...{ min: 0, max: 1000, step: 1 },
      },
      // in units of the drawing, from the corner of the scene's frame
      (id, value) => ({ what, id, value }),
      (context, id) =>
        placeOf(context.elements.get(id)!)[axis] - context.origin[axis],
    ),
    read: (context: Context, id: string) => context.placeOf(id)[axis],
    write: (context: Context, id: string, value: Value) =>
      context.begin({
        what,
        id,
        value: numberOf(value) + context.origin[axis],
      }),
  })),
  start(
    {
      id: "direction",
      name: ["Yön", "Direction"],
      group: "start",
      unit: "°",
      isOf: isLine,
      ...{ min: 0, max: 360, step: 1 },
    },
    (id, value, { pivot, with: going }) => ({
      ...{ what: "direction", id, value, pivot, with: going },
    }),
    ({ elements }, id) => {
      const [a, b] = endsOf(elements.get(id)!)!;
      return (
        ((Math.atan2(a[1] - b[1], b[0] - a[0]) * 180) / Math.PI + 360) % 360
      );
    },
  ),
  start(
    {
      id: "startSpeed",
      name: ["İlk hız", "Initial speed"],
      group: "start",
      unit: "m/s",
      isOf: isBody,
      ...{ min: -20, max: 20, step: 0.1 },
    },
    (id, value) => ({ what: "push", id, value }),
    ({ elements }, id) => {
      const { speedX = 0, speedY = 0 } = readRules(elements.get(id)!);
      return Math.hypot(speedX, speedY);
    },
  ),
  start(
    {
      id: "startAngle",
      name: ["Atış açısı", "Launch angle"],
      group: "start",
      unit: "°",
      isOf: isBody,
      ...{ min: -180, max: 180, step: 1 },
    },
    (id, value) => ({ what: "aim", id, value }),
    ({ elements }, id) => {
      const element = elements.get(id)!;
      const { speedX = 0, speedY = 0 } = readRules(element);
      return speedX || speedY
        ? (Math.atan2(speedY, speedX) * 180) / Math.PI
        : (-element.angle * 180) / Math.PI;
    },
  ),
  ...(
    [
      [
        "startSpeedX",
        "speedX",
        ["İlk hız, yatay", "Initial velocity, horizontal"],
      ],
      [
        "startSpeedY",
        "speedY",
        ["İlk hız, düşey", "Initial velocity, vertical"],
      ],
      ["startSpin", "spin", ["İlk açısal hız", "Initial angular velocity"]],
    ] as [string, keyof Rules, Name][]
  ).map(([id, own, name]) =>
    start(
      {
        id,
        name,
        group: "start",
        unit: own === "spin" ? "rad/s" : "m/s",
        isOf: isBody,
        ...{ min: -100, max: 100, step: 0.1 },
      },
      (element, value) => ({ what: "rule", id: element, rule: own, value }),
      (context, element) =>
        (readRules(context.elements.get(element)!)[own] as number) ?? 0,
    ),
  ),

  // ---- how it behaves ----
  rule(
    "mass",
    ["Kütle", "Mass"],
    "kg",
    (context, id) => context.massOf(id),
    isBody,
    0.1,
    100,
  ),
  rule(
    "density",
    ["Yoğunluk", "Density"],
    "kg/m³",
    (context, id) =>
      isFluid(context, id) ? 1000 : context.motion?.read(id)?.density ?? 10,
    (context, id) => isBody(context, id) || isFluid(context, id),
    1,
    20_000,
  ),
  rule("depth", ["Kalınlık", "Depth into the page"], "m", 0.1, isBody, 0.01, 1),
  rule(
    "resistance",
    ["Sürüklenme katsayısı", "Drag coefficient"],
    "",
    1,
    isFluid,
    0.05,
  ),
  rule("calming", ["Dalga sönümü", "Loss to waves"], "1/s", 1, isFluid, 0.1),
  rule(
    "friction",
    ["Kinetik sürtünme katsayısı", "Coefficient of kinetic friction"],
    "",
    0.5,
    isSurface,
    0.01,
    1,
  ),
  rule(
    "staticFriction",
    ["Statik sürtünme katsayısı", "Coefficient of static friction"],
    "",
    (context, id) => readRules(context.elements.get(id)!).friction ?? 0.5,
    isSurface,
    0.01,
    1,
  ),
  {
    ...named({
      id: "hasFriction",
      name: ["Sürtünme var", "Has friction"],
      group: "physics",
      unit: "",
      isOf: isSurface,
    }),
    type: "boolean",
    ...{ min: 0, max: 1, step: 1 },
    live: true,
    controls: SWITCHES,
    usual: () => true,
    read: ({ frictionless }, id) => !frictionless.has(id),
    write: ({ frictionless }, id, value) => {
      if (value) {
        frictionless.delete(id);
      } else {
        frictionless.add(id);
      }
    },
  },
  rule(
    "bounce",
    ["Geri sıçrama katsayısı", "Coefficient of restitution"],
    "",
    0.4,
    isSurface,
  ),
  rule(
    "gravity",
    ["Yer çekimi ivmesi", "Gravitational acceleration"],
    "m/s²",
    9.81,
    isBody,
    0.01,
    30,
  ),
  rule(
    "drag",
    ["Doğrusal sürüklenme katsayısı", "Linear drag coefficient"],
    "N·s/m",
    0,
    isBody,
    0.01,
    20,
  ),
  rule(
    "dragSquared",
    ["Karesel sürüklenme katsayısı", "Quadratic drag coefficient"],
    "N·s²/m²",
    0,
    isBody,
    0.001,
    2,
  ),
  rule(
    "forceX",
    ["Kuvvet, yatay", "Force, horizontal"],
    "N",
    0,
    isBody,
    0.1,
    200,
  ),
  rule(
    "forceY",
    ["Kuvvet, düşey", "Force, vertical"],
    "N",
    0,
    isBody,
    0.1,
    200,
  ),
  rule(
    "pulls",
    ["Kütleçekim parametresi GM", "Gravitational parameter GM"],
    "m³/s²",
    0,
    isSurface,
    0.1,
    50,
  ),
  rule("charge", ["Yük", "Charge"], "µC", 0, isSurface, 0.1, 50),
  rule(
    "magnet",
    ["Manyetik moment", "Magnetic moment"],
    "A·m²",
    0,
    isSurface,
    100,
    10_000,
  ),
  rule(
    "current",
    ["Telin akımı (sayfadan dışarı)", "Current of a wire (out of the page)"],
    "A",
    0,
    isSurface,
    100,
    10_000,
  ),
  rule(
    "magneticX",
    ["Manyetik alan, yatay", "Magnetic field, horizontal"],
    "T",
    0,
    isZone,
    0.001,
    0.1,
  ),
  rule(
    "magneticY",
    ["Manyetik alan, düşey", "Magnetic field, vertical"],
    "T",
    0,
    isZone,
    0.001,
    0.1,
  ),
  rule(
    "magnetic",
    ["Manyetik alan (sayfadan dışarı)", "Magnetic field (out of the page)"],
    "T",
    0,
    isZone,
    1,
    100,
  ),
  rule(
    "electricX",
    ["Elektrik alan, yatay", "Electric field, horizontal"],
    "V/m",
    0,
    isZone,
    1,
    100,
  ),
  rule(
    "electricY",
    ["Elektrik alan, düşey", "Electric field, vertical"],
    "V/m",
    0,
    isZone,
    1,
    100,
  ),
  rule("torque", ["Tork", "Torque"], "N·m", 0, isBody, 0.1, 100),
  rule(
    "motorSpeed",
    ["Motor hızı", "Speed of the motor"],
    "rad/s",
    0,
    isHinge,
    0.1,
    20,
  ),
  rule(
    "motorTorque",
    ["Azami motor torku", "Maximum motor torque"],
    "N·m",
    100,
    isHinge,
    0.1,
    100,
  ),
  rule(
    "hingeFriction",
    ["Menteşe sürtünmesi", "Friction of the hinge"],
    "N·m",
    0,
    isHinge,
    0.01,
    10,
  ),
  rule(
    "hingeDamping",
    ["Menteşe sönümü", "Damping of the hinge"],
    "N·m·s",
    0,
    isHinge,
    0.01,
    10,
  ),
  rule(
    "stiffness",
    ["Yay sabiti", "Spring constant"],
    "N/m",
    20,
    (context, id) => linkOf(context, id)?.type === "spring",
    1,
    500,
  ),
  rule(
    "damping",
    ["Sönüm", "Damping"],
    "N·s/m",
    0,
    (context, id) => linkOf(context, id)?.type === "spring",
    0.05,
    50,
  ),
  {
    ...named({
      id: "collides",
      name: ["Çarpışır", "Collides"],
      group: "physics",
      unit: "",
      isOf: isSurface,
    }),
    type: "boolean",
    ...{ min: 0, max: 1, step: 1 },
    live: true,
    controls: SWITCHES,
    usual: (context, id) =>
      readRules(context.elements.get(id)!).collides !== false,
    write: (context, id, value) => context.set(id, "collides", !!value),
  },

  // ---- how it looks ----
  vector("velocity", ["Hız vektörü", "Velocity vector"]),
  vector("acceleration", ["İvme vektörü", "Acceleration vector"]),
  vector("weight", ["Ağırlık vektörü", "Weight vector"]),
  vector("components", ["Ağırlığın bileşenleri", "Components of weight"]),
  vector("normal", ["Normal kuvvet", "Normal force"]),
  vector("friction", ["Sürtünme kuvveti vektörü", "Friction vector"]),
  vector("net", ["Net kuvvet vektörü", "Net force vector"]),
  {
    ...named({
      id: "trail",
      name: ["Yörünge", "Trajectory"],
      group: "look",
      unit: "",
      isOf: isBody,
    }),
    type: "boolean",
    ...{ min: 0, max: 1, step: 1 },
    live: true,
    controls: SWITCHES,
    usual: () => false,
    read: ({ trails }, id) => trails.has(id),
    write: ({ trails }, id, value) => {
      if (value) {
        trails.add(id);
      } else {
        trails.delete(id);
      }
    },
  },
  {
    ...named({
      id: "visible",
      name: ["Görünür", "Visible"],
      group: "look",
      unit: "",
      isOf: isThing,
    }),
    type: "boolean",
    ...{ min: 0, max: 1, step: 1 },
    live: true,
    controls: SWITCHES,
    usual: () => true,
    read: ({ opacity }, id) => (opacity.get(id) ?? 1) > 0,
    write: ({ opacity }, id, value) => void opacity.set(id, value ? 1 : 0),
  },
  {
    ...named({
      id: "opacity",
      name: ["Opaklık", "Opacity"],
      group: "look",
      unit: "%",
      isOf: isThing,
    }),
    type: "number",
    ...{ min: 0, max: 100, step: 1 },
    live: true,
    controls: DIALS,
    usual: () => 100,
    read: ({ opacity, poseOf }, id) =>
      (opacity.get(id) ?? 1) * (poseOf(id)?.opacity ?? 1) * 100,
    write: ({ opacity }, id, value) =>
      void opacity.set(id, Math.min(1, Math.max(0, numberOf(value) / 100))),
  },

  // ---- what it does ----
  ...(
    [
      ["poseAngle", ["Açısal konum", "Angular position"], "°", "angle", 0],
      ["poseScale", ["Büyüklük", "Size"], "×", "scale", 1],
    ] as [string, Name, string, "angle" | "scale", number][]
  ).map(
    ([id, name, unit, what, usual]): Property => ({
      ...named({
        ...{ id, name, unit, group: "measure" as const },
        isOf: ({ poseOf }, own) => poseOf(own) !== null,
      }),
      type: "number",
      ...{ min: what === "angle" ? -180 : 0, max: what === "angle" ? 180 : 4 },
      ...{ step: 0.01, live: true, controls: SHOWS },
      usual: () => usual,
      read: ({ poseOf }, own) => poseOf(own)?.[what] ?? usual,
    }),
  ),
  measured("speed", ["Hız", "Speed"], "m/s", ({ speed }) => long(speed)),
  measured(
    "vx",
    ["Hız, yatay", "Velocity, horizontal"],
    "m/s",
    ({ speed }) => speed[0],
    [-10, 10],
  ),
  measured(
    "vy",
    ["Hız, düşey", "Velocity, vertical"],
    "m/s",
    ({ speed }) => -speed[1],
    [-10, 10],
  ),
  measured(
    "acceleration",
    ["İvme", "Acceleration"],
    "m/s²",
    (r) => long(r.acceleration),
    [0, 20],
  ),
  measured(
    "spinNow",
    ["Açısal hız", "Angular velocity"],
    "rad/s",
    ({ spin }) => spin,
    [-20, 20],
  ),
  measured(
    "angleNow",
    ["Açı", "Angle"],
    "°",
    ({ angle }) => (angle * 180) / Math.PI,
    [-180, 180],
  ),
  measured(
    "kinetic",
    ["Kinetik enerji", "Kinetic energy"],
    "J",
    kineticOf,
    [0, 100],
  ),
  measured(
    "potential",
    ["Potansiyel enerji", "Potential energy"],
    "J",
    (_, context, id) => context.potentialOf(id),
    [0, 100],
  ),
  measured(
    "energy",
    ["Mekanik enerji", "Mechanical energy"],
    "J",
    (reading, context, id) => kineticOf(reading) + context.potentialOf(id),
    [0, 100],
  ),
  measured(
    "momentum",
    ["Momentum", "Momentum"],
    "kg·m/s",
    ({ mass, speed }) => mass * long(speed),
    [0, 100],
  ),
  measured(
    "netForce",
    ["Net kuvvet", "Net force"],
    "N",
    ({ mass, acceleration }) => mass * long(acceleration),
    [0, 100],
  ),
  measured(
    "weightForce",
    ["Ağırlık", "Weight"],
    "N",
    ({ weight }) => long(weight),
    [0, 100],
  ),
  measured(
    "normalForce",
    ["Normal kuvvet", "Normal force"],
    "N",
    ({ normal }) => long(normal),
    [0, 100],
  ),
  measured(
    "frictionForce",
    ["Sürtünme kuvveti", "Friction force"],
    "N",
    ({ friction }) => long(friction),
    [0, 100],
  ),
  measured(
    "buoyancy",
    ["Kaldırma kuvveti", "Buoyancy"],
    "N",
    ({ buoyancy }) => long(buoyancy),
    [0, 100],
  ),
  measured(
    "under",
    ["Batma oranı", "Submerged fraction"],
    "",
    ({ under }) => under,
    [0, 1],
  ),
  measured(
    "densityNow",
    ["Yoğunluğu", "Density it has"],
    "kg/m³",
    ({ density }) => density,
    [0, 2000],
  ),
  measured(
    "pullForce",
    ["Alan kuvveti", "Field force"],
    "N",
    ({ pulled }) => long(pulled),
    [0, 100],
  ),
  felt(
    "fieldNow",
    ["Konumdaki elektrik alan E", "Electric field E at its position"],
    "V/m",
    ({ electric }) => long(electric),
    [0, 100_000],
  ),
  felt(
    "voltNow",
    ["Konumdaki elektrik potansiyeli", "Electric potential at its position"],
    "V",
    ({ potential }) => potential,
    [-100_000, 100_000],
  ),
  felt(
    "magneticNow",
    ["Konumdaki manyetik alan B", "Magnetic field B at its position"],
    "T",
    ({ magnetic }) => magnetic,
    [-100, 100],
  ),
  felt(
    "magnetNow",
    ["Konumdaki B, sayfa düzleminde", "B at its position, in the plane"],
    "mT",
    ({ inPage }) => 1000 * long(inPage),
    [0, 10],
  ),
  measured(
    "distance",
    ["Alınan yol", "Distance travelled"],
    "m",
    (_, context, id) => context.distanceOf(id),
  ),
  measured(
    "awayX",
    ["Konum, yatay", "Position, horizontal"],
    "m",
    (_, context, id) => context.awayOf(id)[0],
    [-10, 10],
  ),
  measured(
    "awayY",
    ["Konum, düşey", "Position, vertical"],
    "m",
    (_, context, id) => context.awayOf(id)[1],
    [-10, 10],
  ),
  measured(
    "displacement",
    ["Yer değiştirme", "Displacement"],
    "m",
    (_, context, id) => context.displacementOf(id),
  ),
  ...(
    [
      ["linkLength", ["Anlık uzunluk", "Current length"], "m"],
      ["tension", ["Gerilme kuvveti", "Tension"], "N"],
    ] as [string, Name, string][]
  ).map(
    ([id, name, unit]): Property => ({
      ...named({
        id,
        name,
        group: "measure",
        unit,
        isOf: (context, own) => !!linkOf(context, own),
      }),
      type: "number",
      ...{ min: 0, max: 10, step: 0 },
      live: true,
      controls: SHOWS,
      usual: () => 0,
      read: ({ motion }, own) => {
        const link = motion?.readLink(own);
        return !link ? 0 : id === "tension" ? link.force : link.length;
      },
    }),
  ),

  ...(
    [
      ["hingeAngle", ["Menteşe açısı", "Angle of the hinge"], "°", "angle"],
      ["hingeSpeed", ["Menteşe hızı", "Speed of the hinge"], "rad/s", "speed"],
      [
        "hingeTorque",
        ["Menteşe torku", "Torque of the hinge"],
        "N·m",
        "torque",
      ],
    ] as [string, Name, string, keyof Pinned][]
  ).map(
    ([id, name, unit, what]): Property => ({
      ...named({ ...{ id, name, unit, group: "measure" }, isOf: isHinge }),
      type: "number",
      ...(what === "angle" ? { min: -180, max: 180 } : { min: -10, max: 10 }),
      ...{ step: 0, live: true, controls: SHOWS },
      usual: () => 0,
      read: ({ motion }, own) => {
        const pinned = motion?.readPin(own);
        return !pinned
          ? 0
          : what === "angle"
          ? (pinned.angle * 180) / Math.PI
          : pinned[what];
      },
    }),
  ),

  // ---- light: a unit of the canvas is a centimetre ----
  optical("rays", ["Işın sayısı", "Number of rays"], "", "rays", 1, [1, 60]),
  optical("spread", ["Iraksama açısı", "Divergence angle"], "°", "spread", 1),
  optical(
    "aim",
    ["Işık yönü, çizgiye göre", "Light direction, from the line"],
    "°",
    "aim",
    1,
  ),
  optical(
    "beam",
    ["Demet genişliği", "Width of the beam"],
    "cm",
    "beam",
    1,
    [0, 500],
  ),
  optical(
    "wavelength",
    ["Dalga boyu (0: beyaz)", "Wavelength (0: white)"],
    "nm",
    "wavelength",
    1,
    [400, 700],
  ),
  optical(
    "lightIntensity",
    ["Işık şiddeti", "Intensity"],
    "",
    "intensity",
    0.01,
  ),
  optical(
    "refractiveIndex",
    ["Kırılma indisi", "Refractive index"],
    "",
    "index",
    0.01,
    [1, 2.5],
  ),
  optical(
    "abbe",
    ["Abbe sayısı (0: ayrılmaz)", "Abbe number (0: none)"],
    "",
    "abbe",
    1,
  ),
  optical(
    "absorbs",
    ["Metre başına soğurma", "Absorption per metre"],
    "",
    "absorbs",
    0.01,
  ),
  optical(
    "focal",
    ["Odak uzaklığı", "Focal length"],
    "cm",
    "focal",
    1,
    [-400, 400],
  ),
  optical("reflects", ["Yansıtıcılık", "Reflectance"], "", "reflects", 0.01),
  optical("passes", ["Geçirgenlik", "Transmittance"], "", "passes", 0.01),
  {
    ...named({
      ...{ id: "shining", name: ["Işık açık", "Light on"] },
      ...{ group: "physics", unit: "" },
      isOf: (context, own) => roleOf(context, own) === "source",
    }),
    type: "boolean",
    ...{ min: 0, max: 1, step: 1, live: true, controls: SWITCHES },
    usual: ({ elements }, own) =>
      amountOf(readOptics(elements.get(own)!)!, "on") >= 0.5,
    write: ({ bent }, own, value) => {
      bent.set(own, { ...bent.get(own), on: numberOf(value) ? 1 : 0 });
    },
  },
  lightAt(
    "objectDistance",
    ["Cisim uzaklığı", "Object distance"],
    "cm",
    FORMING,
    imageBy(({ object }) => object),
    [0, 500],
  ),
  lightAt(
    "imageDistance",
    ["Görüntü uzaklığı", "Image distance"],
    "cm",
    FORMING,
    imageBy(({ image }) => image),
    [-500, 500],
  ),
  lightAt(
    "magnification",
    ["Büyütme", "Magnification"],
    "×",
    FORMING,
    imageBy(({ times }) => times),
    [-5, 5],
  ),
  lightAt(
    "imageBlur",
    ["Görüntü bulanıklığı", "Image blur"],
    "cm",
    FORMING,
    imageBy(({ blur }) => blur),
    [0, 10],
  ),
  lightAt(
    "leavesAt",
    ["Çıkış açısı", "Exit angle"],
    "°",
    ["source"],
    ({ light }, id) => leavesAt(light, id),
    [-180, 180],
  ),
  lightAt(
    "turnedBy",
    ["Sapma açısı", "Deviation angle"],
    "°",
    ["source"],
    ({ light }, id) => turnedBy(light, id),
    [0, 180],
  ),
  lightAt(
    "received",
    ["Gelen ışık şiddeti", "Incident intensity"],
    "",
    ["screen"],
    ({ light }, id) => receivedBy(light, id),
    [0, 1],
  ),

  // ---- waves on water, in a tank seen from above ----
  watery("waveSpeed", ["Dalga hızı", "Speed of waves"], "m/s", "speed", 0.05),
  watery(
    "waveDamping",
    ["Sönüm katsayısı", "Damping coefficient"],
    "1/s",
    "damping",
    0.05,
  ),
  watery("waveFrequency", ["Frekans", "Frequency"], "Hz", "frequency", 0.1),
  watery("waveAmplitude", ["Genlik", "Amplitude"], "", "amplitude", 0.1),
  watery("waveSwing", ["Salınım", "Swing"], "cm", "swing", 1),
  watery("wavePhase", ["Faz", "Phase"], "°", "phase", 5),
  waveAt(
    "waterWavelength",
    ["Dalga boyu", "Wavelength"],
    "cm",
    ["source", "string"],
    (waves, id) => waves.wavelengthOf(id),
    [0, 500],
  ),
  waveAt(
    "waveNow",
    ["Yükseklik", "Height now"],
    "",
    ["probe"],
    (waves, id) => waves.read(id)?.now,
    [-2, 2],
  ),
  waveAt(
    "waveHeight",
    ["Dalga genliği", "Wave amplitude"],
    "",
    ["probe"],
    (waves, id) => waves.read(id)?.height,
    [0, 2],
  ),

  // ---- circuits ----
  electric(
    "volts",
    ["Pil gerilimi", "Battery voltage"],
    "V",
    "volts",
    [0, 24, 0.5],
  ),
  electric(
    "innerOhms",
    ["İç direnç", "Internal resistance"],
    "Ω",
    "inner",
    [0, 10, 0.1],
  ),
  electric(
    "hertz",
    ["Frekans (0: doğru akım)", "Frequency (0: direct current)"],
    "Hz",
    "hertz",
    [0, 5, 0.1],
  ),
  electric("ohms", ["Direnç", "Resistance"], "Ω", "ohms", [1, 100, 1]),
  electric("turns", ["Sarım sayısı", "Turns"], "", "turns", [10, 2000, 10]),
  electric(
    "henries",
    ["Öz indüktans (0: sarımdan)", "Inductance (0: by its turns)"],
    "H",
    "henries",
    [0, 5, 0.01],
  ),
  electric("farads", ["Sığa", "Capacitance"], "F", "farads", [0.01, 1, 0.01]),
  {
    ...named({
      ...{ id: "closed", name: ["Anahtar kapalı", "Switch closed"] },
      ...{ group: "physics", unit: "" },
      isOf: (context, id) => partOf(context, id)?.is === "switch",
    }),
    type: "boolean",
    ...{ min: 0, max: 1, step: 1, live: true, controls: SWITCHES },
    usual: (context, id) =>
      circuitAmountOf(partOf(context, id)!, "closed") >= 0.5,
    read: ({ circuit }, id) => !!circuit?.isClosed(id),
    write: ({ bent }, id, value) => {
      bent.set(id, { ...bent.get(id), closed: numberOf(value) ? 1 : 0 });
    },
  },
  flowing(
    "amperes",
    ["Akım", "Current"],
    "A",
    [
      ...(["battery", "resistor", "lamp", "switch"] as const),
      ...(["capacitor", "ammeter", "coil"] as const),
    ],
    [0, 5],
  ),
  flowing(
    "voltage",
    ["Uçlar arası gerilim", "Terminal voltage"],
    "V",
    null,
    [0, 24],
  ),
  flowing(
    "watts",
    ["Güç", "Power"],
    "W",
    ["battery", "resistor", "lamp", "capacitor", "coil"],
    [0, 50],
  ),
  flowing(
    "flux",
    ["Sarım başına manyetik akı", "Magnetic flux per turn"],
    "Wb",
    ["coil"],
    [-0.01, 0.01],
  ),

  // ---- gases ----
  airy("room", ["Kap genişliği", "Vessel width"], "", "room", 0.01),
  airy(
    "sides",
    ["Çeper sıcaklığı", "Wall temperature"],
    "K",
    "sides",
    10,
    [0, 1000],
  ),
  airy("count", ["Tanecik sayısı", "Particles"], "", "count", 1),
  airy(
    "temperature",
    ["Ayarlanan sıcaklık", "Set temperature"],
    "K",
    "temperature",
    10,
    [10, 1000],
  ),
  airy("molecule", ["Tanecik kütlesi", "Mass of a particle"], "u", "mass", 1),
  airy("size", ["Tanecik yarıçapı", "Radius of a particle"], "", "radius", 1),
  {
    ...named({
      ...{ id: "open", name: ["Bölme açık", "Wall open"] },
      ...{ group: "physics", unit: "" },
      isOf: (context, id) => gasOf(context, id)?.is === "wall",
    }),
    type: "boolean",
    ...{ min: 0, max: 1, step: 1, live: true, controls: SWITCHES },
    usual: (context, id) => gasAmountOf(gasOf(context, id)!, "open") >= 0.5,
    read: ({ gases }, id) => !!gases?.isOpen(id),
    write: ({ bent }, id, value) => {
      bent.set(id, { ...bent.get(id), open: numberOf(value) ? 1 : 0 });
    },
  },
  warm(
    ...(["warmth", "temperature"] as const),
    ["Sıcaklığı", "Temperature it has"],
    "K",
    ["box", "gas", "meter", "chamber"],
    1000,
  ),
  warm(
    ...(["pressure", "pressure"] as const),
    ["Basınç", "Pressure"],
    "kPa",
    ["box", "chamber"],
    200,
  ),
  {
    ...warm(
      ...(["moleFraction", "share"] as const),
      ["Mol kesri", "Mole fraction"],
      "%",
      ["chamber"],
      100,
    ),
    read: ({ gases }, own) => 100 * (gases?.read(own)?.share ?? NaN),
  },
  warm(
    ...(["idealPressure", "ideal"] as const),
    ["N·k·T/V", "N·k·T/V"],
    "kPa",
    ["box"],
    200,
  ),
  warm(
    ...(["inside", "count"] as const),
    ["İçindeki tanecik", "Particles in it"],
    "",
    ["box", "meter", "chamber"],
    300,
  ),

  // ---- heat ----
  heated("weight", ["Kütlesi", "Its mass"], "kg", "weight", 0.01, [0.01, 10]),
  heated(
    ...(["startCelsius", ["İlk sıcaklık", "Initial temperature"]] as const),
    ...(["°C", "warmth", 1, [-100, 1000], ZERO] as const),
  ),
  heated(
    ...(["loses", ["Isı kaybı katsayısı", "Heat loss coefficient"]] as const),
    ...(["W/K", "loses", 0.1, [0, 100]] as const),
  ),
  heated(
    ...(["heatPower", ["Isıtıcı gücü", "Power of the heater"]] as const),
    ...(["W", "watts", 10, [-2000, 5000]] as const),
  ),
  {
    ...named({
      ...{ id: "heating", name: ["Isıtıcı açık", "Heater on"] },
      ...{ group: "physics", unit: "" },
      isOf: (context, own) => heatOf(context, own)?.is === "heater",
    }),
    type: "boolean",
    ...{ min: 0, max: 1, step: 1, live: true, controls: SWITCHES },
    usual: (context, own) => heatAmountOf(heatOf(context, own)!, "on") >= 0.5,
    write: ({ bent }, own, value) => {
      bent.set(own, { ...bent.get(own), on: numberOf(value) ? 1 : 0 });
    },
  },
  heated(
    ...(["conducts", ["Isıl iletkenlik", "Thermal conductance"]] as const),
    ...(["W/K", "conducts", 1, [0, 1000]] as const),
  ),
  warmthOf(
    ...(["celsius", ["Sıcaklığı", "Temperature"], "°C"] as const),
    [-100, 200],
    ({ temperature }) => temperature - ZERO,
  ),
  warmthOf(
    ...(["molten", ["Erime oranı", "Molten fraction"], "%"] as const),
    [0, 100],
    ({ molten, steam }) => 100 * (molten + steam),
  ),
  warmthOf(
    ...(["steam", ["Buhar oranı", "Vapor fraction"], "%"] as const),
    [0, 100],
    ({ steam }) => 100 * steam,
  ),
  warmthOf(
    ...(["heatEnergy", ["Entalpi", "Enthalpy"], "kJ"] as const),
    [0, 1000],
    ({ energy }) => energy / 1000,
  ),

  ...(
    [
      ["remains", ["Kalan kütle", "Remaining mass"], "mass", "body"],
      ["gaveOff", ["Buharlaşan kütle", "Evaporated mass"], "gave", "body"],
      ["condensed", ["Yoğuşan kütle", "Condensed mass"], "wet", "body"],
      ["steamWithin", ["Buhar kütlesi", "Vapor mass"], "within", "room"],
    ] as const
  ).map(
    ([id, name, key, is]): Property => ({
      ...named({
        ...{ id, name, group: "measure", unit: "g" },
        isOf: (context, own) => heatOf(context, own)?.is === is,
      }),
      type: "number",
      ...{ min: 0, max: 1000, step: 0, live: true, controls: SHOWS },
      usual: () => 0,
      read: ({ warmth }, own) => {
        const amounts = warmth?.amounts(own);
        return amounts ? 1000 * amounts[key] : NaN;
      },
    }),
  ),
  heated(
    ...([
      "dries",
      ["Kütle aktarım katsayısı", "Mass transfer coefficient"],
    ] as const),
    ...(["m/s", "dries", 0.001, [0, 0.05]] as const),
  ),

  // ---- vessels and pipes ----
  filling("volume", ["Hacim", "Volume"], "l", "volume", 0.1, [0, 1000]),
  filling(
    ...(["fill", ["Ayarlanan basınç", "Set pressure"], "kPa"] as const),
    ...(["pressure", 1, [0, 1000]] as const),
  ),
  filling(
    ...(["vesselTemperature", ["Sıcaklığı", "Kept at"], "K"] as const),
    ...(["temperature", 1, [100, 1000]] as const),
  ),
  filling(
    ...(["takes", ["Eşitlenme süresi", "Evens out in"], "s"] as const),
    ...(["takes", 0.1, [0.1, 20]] as const),
  ),
  {
    ...named({
      ...{ id: "valve", name: ["Vana açık", "Valve open"] },
      ...{ group: "physics", unit: "" },
      isOf: (context, id) => vesselOf(context, id)?.is === "pipe",
    }),
    type: "boolean",
    ...{ min: 0, max: 1, step: 1, live: true, controls: SWITCHES },
    usual: ({ elements }, id) =>
      (readVessel(elements.get(id)!)?.open ?? 0) >= 0.5,
    read: ({ vessels }, id) => !!vessels?.isOpen(id),
    write: ({ bent }, id, value) => {
      bent.set(id, { ...bent.get(id), open: numberOf(value) ? 1 : 0 });
    },
  },
  filled("vesselPressure", "pressure", ["Basınç", "Pressure"], "kPa", 200),
  filled("moles", "moles", ["Madde miktarı", "Amount"], "mol", 10),

  // ---- what dissolves ----
  dissolving(
    ...(["dose", ["Eklenen kütle", "Added mass"], "kg", "dose"] as const),
    ...([0.01, [0, 100]] as const),
    (element) => {
      const { mass, depth = DEPTH } = ownRules(element);
      return mass ?? areaOf(element) * depth * readMatter(element)!.density;
    },
  ),
  dissolving(
    ...(["grain", ["Tane çapı", "Grain diameter"], "mm", "grain"] as const),
    ...([0.05, [0.05, 5]] as const),
    (element) => readMatter(element)!.grain,
  ),
  dissolving(
    ...([
      "stirring",
      ["Karıştırma hızı", "Stirring speed"],
      "m/s",
      "stirring",
    ] as const),
    ...([0.05, [0, 1]] as const),
    () => 0,
  ),
  ...(
    [
      ["liquidMass", ["Sıvının kütlesi", "Mass of the liquid"], "mass"],
      ["liquidLeft", ["Dışarı taşan kütle", "Mass spilled out"], "left"],
    ] as const
  ).map(
    ([id, name, key]): Property => ({
      ...named({
        ...{ id, name, group: "measure", unit: "kg" },
        isOf: ({ elements }, own) => {
          // the scene itself is none of them
          const element = elements.get(own);
          return !!element && !!readRules(element).flows;
        },
      }),
      type: "number",
      ...{ min: 0, max: 1000, step: 0, live: true, controls: SHOWS },
      usual: () => 0,
      read: ({ motion }, own) =>
        motion?.flow?.masses().find((one) => one.id === own)?.[key] ?? 0,
    }),
  ),
  solvedOf("concentration", ["Derişim", "Concentration"], "g/100 g", 100),
  solvedOf("solubility", ["Çözünürlük", "Solubility"], "g/100 g", 100),
  solvedOf("dissolved", ["Çözünen kütle", "Dissolved mass"], "kg", 100),
  solvedOf("sediment", ["Çökelti kütlesi", "Precipitate mass"], "kg", 100),

  // ---- the whole scene ----
  {
    ...named({
      id: "simulationSpeed",
      name: ["Simülasyon hızı", "Speed of time"],
      group: "scene",
      unit: "×",
      isOf: isScene,
    }),
    type: "number",
    ...{ min: 0.1, max: 4, step: 0.1 },
    live: true,
    controls: DIALS,
    usual: () => 1,
    read: ({ settings }) => settings.speed,
    write: ({ settings }, _, value) => {
      settings.speed = Math.min(4, Math.max(0, numberOf(value)));
    },
  },
  {
    ...named({
      id: "gravity",
      name: ["Yer çekimi ivmesi", "Gravitational acceleration"],
      group: "scene",
      unit: "m/s²",
      isOf: isScene,
    }),
    type: "number",
    ...{ min: 0, max: 30, step: 0.01 },
    live: true,
    controls: DIALS,
    usual: ({ physics }) => physics?.bodies[0]?.rules.gravity ?? 9.81,
    write: (context, _, value) =>
      context.physics?.bodies.forEach(({ ids: [id] }) =>
        context.set(id, "gravity", Math.min(50, Math.max(0, numberOf(value)))),
      ),
  },
  {
    ...named({
      id: "gravityAngle",
      name: ["Yerçekimi yönü", "Direction of gravity"],
      group: "scene",
      unit: "°",
      isOf: isScene,
    }),
    type: "number",
    ...{ min: -180, max: 180, step: 1 },
    live: true,
    controls: DIALS,
    usual: () => 0,
    read: ({ settings }) => settings.lean,
    write: (context, _, value) => {
      context.settings.lean = numberOf(value);
      context.motion?.lean((numberOf(value) * Math.PI) / 180);
    },
  },
  ...(
    [
      ["time", ["Geçen süre", "Time"], "s", (context) => context.time()],
      [
        "kinetic",
        ["Toplam kinetik enerji", "Total kinetic energy"],
        "J",
        (context) => sum(context, (id) => kineticOf(context.motion!.read(id)!)),
      ],
      [
        "potential",
        ["Toplam potansiyel enerji", "Total potential energy"],
        "J",
        (context) => sum(context, context.potentialOf),
      ],
      [
        "energy",
        ["Toplam enerji", "Total energy"],
        "J",
        (context) =>
          sum(
            context,
            (id) =>
              kineticOf(context.motion!.read(id)!) + context.potentialOf(id),
          ),
      ],
    ] as [string, Name, string, (context: Context) => number][]
  ).map(
    ([id, name, unit, read]): Property => ({
      ...named({ id, name, group: "scene", unit, isOf: isScene }),
      type: "number",
      ...{ min: 0, max: id === "time" ? 60 : 100, step: 0 },
      live: true,
      controls: [...SHOWS, "stopwatch"],
      usual: () => 0,
      read,
    }),
  ),
  action("play", ["Oynat", "Play"]),
  action("pause", ["Duraklat", "Pause"]),
  action("toggle", ["Oynat / duraklat", "Play or pause"]),
  action("step", ["Bir adım", "One step"]),
  action("reset", ["Başa dön", "Back to the start"]),
  action("defaults", [
    "Kontrolleri varsayılana döndür",
    "Controls as they were",
  ]),

  // ---- other controls ----
  {
    ...named({
      id: "value",
      name: ["Değer", "Value"],
      group: "control",
      unit: "",
      isOf: isControl,
    }),
    type: "number",
    ...{ min: -1e9, max: 1e9, step: 0 },
    live: true,
    controls: [...DIALS, ...SWITCHES, ...SHOWS],
    usual: (context, id) => context.controls.get(id)!.value,
    read: (context, id) => context.controlValue(id),
    write: (context, id, value) => context.setControl(id, value),
  },
];

/** What of a thing can be bound; other modules may add to the list. */
export const propertiesOf = (context: Context, id: string) =>
  PROPERTIES.filter((property) => property.isOf(context, id));
export const findProperty = (context: Context, id: string, property: string) =>
  PROPERTIES.find(
    (candidate) => candidate.id === property && candidate.isOf(context, id),
  ) ?? null;
/** Known at all, whether or not this thing has it. */
export const isKnownProperty = (property: string) =>
  PROPERTIES.some(({ id }) => id === property);
