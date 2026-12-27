/**
 * A scene in use, without a screen: its player, its controls, and what they
 * are bound to. What the controls say is reckoned anew as a whole whenever
 * one of them changes, and put in place between two steps of the clock: so
 * nothing depends on the order in which things were touched, and what isn't
 * set any more is as it was drawn again. The document hears nothing of it.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createTimeline } from "../animation/timeline";
import { readBehavior } from "../behaviors/model";
import { createPlay } from "../behaviors/play";
import { tellLight } from "../optics/measure";
import { createSolutions, solutesOf } from "../matter/solutions";
import { inLight, ownOptics, readOptics } from "../optics/model";
import { thingsOf as thingsOfLight, trace } from "../optics/trace";
import { createCircuit } from "../circuits/scene";
import { createGases } from "../gas/scene";
import { createWarmth } from "../heat/scene";
import { createVessels } from "../vessels/scene";
import { readWave } from "../waves/model";
import { createWaves } from "../waves/scene";
import { METRE } from "../physics/scene";
import { readRules } from "../physics/rules";

import { DISPLAYS, isRecorder, NUMERIC, onStep, shareOf } from "./controls";
import { WALLS, withWalls } from "./bounds";
import { readFormula } from "./expression";
import { createPlayer, TICK } from "./player";
import { findProperty, isKnownProperty } from "./properties";
import { only, sameIn } from "./same";
import { changed, joined, moved, placeOf as drawnAt } from "./start";
import { controlsOf, physicsOfThings, thingsOf } from "./things";
import { endsOfTool, isTool, isToolValue, measureOf } from "./tools";

import type { Look, Timeline } from "../animation/timeline";
import type { HeldPlay, Play } from "../behaviors/play";
import type { Amount } from "../optics/model";
import type { Amount as CircuitAmount } from "../circuits/model";
import type { CircuitPlay, HeldCircuit } from "../circuits/scene";
import type { Amount as GasAmount } from "../gas/model";
import type { GasPlay, HeldGases } from "../gas/scene";
import type { Amount as HeatAmount } from "../heat/model";
import type { HeatPlay, HeldHeat } from "../heat/scene";
import type {
  Amount as SoluteAmount,
  HeldSolutions,
  SolutionPlay,
} from "../matter/solutions";
import type { Amount as VesselAmount } from "../vessels/model";
import type { HeldVessels, VesselPlay } from "../vessels/scene";
import type { Amount as WaveAmount } from "../waves/model";
import type { HeldWaves, Waves } from "../waves/scene";
import type { Light, Thing } from "../optics/trace";
import type { LiveRule, Matrix } from "../physics/engine";
import type { XY } from "../physics/scene";
import type { Area } from "./bounds";
import type { Binding, Control, Now, Place, Value } from "./controls";
import type { Formula, Many } from "./expression";
import type { HeldPlayer, Player, SceneState } from "./player";
import type { Action, Context, Property, Vector } from "./properties";
import type { Change } from "./start";
import type { Tool } from "./tools";

/** a graph takes a point at every so many steps */
const EVERY = 4;
/** and keeps so many of them */
const MOST_POINTS = 1800;
const SAME: Matrix = [1, 0, 0, 1, 0, 0];

export type Problem = {
  control: string;
  /** null: of the control itself */
  binding: string | null;
  what: /** what it was bound to is gone */
  | "missing"
    /** that has no such property */
    | "property"
    /** that can't be set, or can't be read */
    | "way"
    /** a kind of value that doesn't fit */
    | "type"
    | "formula"
    /** it depends on itself */
    | "cycle"
    /** it would begin the scene anew all the time */
    | "start";
  detail?: string;
};

export type HeldSession = {
  elements: readonly ExcalidrawElement[];
  values: Readonly<Record<string, readonly [Value, number]>>;
  pressed: ReadonlySet<string>;
  grown: ReadonlyMap<string, number>;
  ways: ReadonlyMap<string, number>;
  lastAt: ReadonlyMap<string, XY>;
  graphs: ReadonlyMap<string, XY[][]>;
  player: HeldPlayer;
  play: HeldPlay;
  waves?: HeldWaves;
  circuit?: HeldCircuit;
  gases?: HeldGases;
  vessels?: HeldVessels;
  warmth?: HeldHeat;
  solutions?: HeldSolutions;
};
export type Session = {
  readonly controls: ReadonlyMap<string, Control>;
  readonly context: Context;
  readonly problems: readonly Problem[];
  /** what controls may move or fade: each needs a picture of its own */
  readonly touchable: ReadonlySet<string>;
  /** the boxes of controls and the shapes in them */
  readonly drawnControls: readonly string[];
  player(): Player;
  /** Where things are, by element; what isn't in it is where it was drawn. */
  places(): Map<string, Matrix>;
  nowOf(id: string): Now;
  /** something that this control sets or shows was deleted */
  isOrphan(id: string): boolean;
  /** the body whose middle is nearest there, if one is that near */
  bodyNear(at: XY, reach: number): string | null;
  /** What a property is at this moment. */
  current(place: Place): Value | null;
  set(id: string, value: Value, axis?: "x" | "y"): void;
  /** what is dragged to its place, tapped, or comes step by step */
  readonly play: Play;
  /** what moves by steps of its own, if anything does */
  readonly timeline: Timeline | null;
  /** when all of it is over; never, if more than the animation goes on */
  readonly end: number;
  /** its light as it is now; null where nothing has to do with light */
  light(): { things: Thing[]; light: Light } | null;
  /** its tanks of water; null where there are none */
  readonly waves: Waves | null;
  readonly circuit: CircuitPlay | null;
  readonly gases: GasPlay | null;
  readonly vessels: VesselPlay | null;
  readonly warmth: HeatPlay | null;
  readonly solutions: SolutionPlay | null;
  opacityOf(id: string): number;
  lookOf(id: string): Look | null;
  /** Goes to a moment, forward or back. */
  seek(time: number): void;
  /** Something of that was moved or tapped. */
  played(): void;
  /**
   * What a field shows, in `columns` times `rows` spots from its left top
   * corner: -1 to 1, as far as it goes between its least and most.
   */
  paintField(
    id: string,
    box: { x: number; y: number; width: number; height: number },
    columns: number,
    rows: number,
  ): Float32Array;
  /** A button. Tells what is to be done with the scene, if anything. */
  press(id: string): Action[];
  tick(): void;
  advance(seconds: number): void;
  /** Whether it began anew since this was last asked. */
  restarted(): boolean;
  /** Back to the start; the controls stay as they were set. */
  reset(): void;
  /** All that has happened in it so far, */
  hold(): HeldSession;
  /** which one of a drawing goes on with that was changed meanwhile. */
  takeOver(
    held: HeldSession,
    /** where lines were drawn that hold what has moved since the start */
    drawn?: ReadonlyMap<string, readonly XY[]>,
  ): void;
  /** The controls as the document has them. */
  defaults(): void;
  /** Whether all that moves leaves a trail, when no control says so. */
  setTrails(shown: boolean): void;
  /** what was set, to go on with it later */
  values(): Record<string, readonly [Value, number]>;
  state(): SceneState;
};

const numberOf = (value: Value | null) =>
  value === true ? 1 : value === false || value === null ? 0 : Number(value);

export const createSession = (
  elements: readonly ExcalidrawElement[],
  {
    speed = 1,
    trails: allTrails = false,
    values: given = {},
    origin = [0, 0],
    fine = 1,
    walls,
  }: {
    /** the edges of the frame, if they stop things */
    walls?: Area | null;
    /** how much finer the steps of the engine are, to test how they matter */
    fine?: number;
    /** the corner of the frame: places are told from there */
    origin?: readonly [number, number];
    speed?: number;
    trails?: boolean;
    values?: Readonly<Record<string, readonly [Value, number]>>;
  } = {},
): Session => {
  const controls = controlsOf(elements);
  const things = thingsOf(elements);
  const byId = new Map(things.map((element) => [element.id, element]));
  const boxes = new Map(
    elements
      .filter(({ id }) => controls.has(id))
      .map((element) => [element.id, element]),
  );
  const drawn = withWalls(physicsOfThings(things), walls);
  const physical = new Set([
    ...(drawn?.bodies ?? []).flatMap(({ ids }) => ids),
    ...(drawn?.links ?? []).map(({ id }) => id),
    ...(drawn?.grounds ?? []).map(({ id }) => id),
    ...(drawn?.fluids ?? []).map(({ id }) => id),
    ...(drawn?.fields ?? []).map(({ id }) => id),
    ...(drawn?.pins ?? []).map(({ id }) => id),
  ]);
  const timeline = createTimeline(things);
  const animated = new Set(timeline?.moving.flatMap(({ ids }) => ids));
  const optical = inLight(things);
  const grains = new Set(solutesOf(things));
  const isLoose = (element: ExcalidrawElement) =>
    (!!ownOptics(element) ||
      grains.has(element) ||
      ![undefined, "tank", "medium", "string"].includes(
        readWave(element)?.is,
      )) &&
    !physical.has(element.id) &&
    !animated.has(element.id);
  const play = createPlay(things, (element) => {
    const own = readBehavior(element);
    // on a bench for light, all can be moved by hand
    return own || !isLoose(element)
      ? own
      : {
          ...{ drag: true, target: null, step: 1, click: [] },
          ...{ hidden: false, after: null },
        };
  });
  const units = play.units.filter(
    ({ behavior, id }) =>
      behavior ||
      // what others show, hide or move
      play.units.some((other) =>
        other.behavior?.click.some(({ ids }) => ids.includes(id)),
      ),
  );
  const unitOf = new Map(
    units.flatMap((unit) => unit.ids.map((id) => [id, unit] as const)),
  );
  const names = new Map<string, string>();
  for (const [id, { name }] of controls) {
    if (name && !names.has(name)) {
      names.set(name, id);
    }
  }

  let trails = allTrails;

  // ---- what was set ----

  const values = new Map<string, Value>();
  const valuesY = new Map<string, number>();
  /** the higher, the later: the last of two controls has its way */
  const touched = new Map<string, number>();
  const pressed = new Set<string>();
  let touches = 0;
  const toUsual = () => {
    values.clear();
    valuesY.clear();
    touched.clear();
    pressed.clear();
    for (const [id, { value, valueY }] of controls) {
      values.set(id, value);
      valuesY.set(id, valueY);
    }
  };
  toUsual();
  /** those that grow by themselves begin anew where they were set */
  const grown = new Map<string, number>();

  const fit = (id: string, value: Value, axis: "x" | "y" = "x"): Value => {
    const control = controls.get(id)!;
    const { kind, min, max, minY, maxY, step, options } = control;
    if (NUMERIC.includes(kind)) {
      const number = numberOf(value);
      const [least, most] = axis === "y" ? [minY, maxY] : [min, max];
      return Number.isFinite(number)
        ? onStep(number, least, most, step)
        : values.get(id)!;
    }
    if (kind === "radio" || kind === "dropdown") {
      return options.some((option) => option.value === value)
        ? value
        : values.get(id)!;
    }
    if (isTool(kind)) {
      return axis === "x" && isToolValue(kind, value) ? value : values.get(id)!;
    }
    return kind === "value" ? numberOf(value) || 0 : numberOf(value) !== 0;
  };

  // ---- the state that controls decide ----

  let player: Player = createPlayer(null);
  let geometry = "";
  let begun: ReturnType<typeof changed> = {
    elements: things,
    matrices: new Map(),
  };
  let free: ReadonlyMap<string, Matrix> = new Map();
  let changes: Change[] = [];
  let live = new Map<string, readonly [string, LiveRule, number | boolean]>();
  let applied = new Map<
    string,
    readonly [string, LiveRule, number | boolean]
  >();
  const frictionless = new Set<string>();
  const vectors = new Map<string, Set<Vector>>();
  const trailing = new Set<string>();
  const opacity = new Map<string, number>();
  const settings = { speed, lean: 0 };
  const bent = new Map<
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
  >();
  /** known once all that moves things is there */
  let placesOnce: (() => Map<string, Matrix>) | null = null;
  const circuit = createCircuit(
    things,
    (id) => bent.get(id),
    () => {
      const now = player?.motion?.fields();
      return now ? { poles: now.magnets.poles, zoneAt: now.zoneAt } : null;
    },
    (id) => placesOnce?.().get(id),
  );
  const gases = createGases(things, (id) => bent.get(id));
  const vessels = createVessels(things, (id) => bent.get(id));
  /** where things are, for heat: found once in a step */
  let stand: { at: number; places: Map<string, Matrix> } | null = null;
  let isLooking = false;
  placesOnce = () => {
    // what is bound to a current asks for it while places are looked for
    if (stand?.at !== player.steps() && !isLooking) {
      isLooking = true;
      const places = placesNow();
      isLooking = false;
      stand = { at: player.steps(), places };
    }
    return stand?.places ?? (begun.matrices as Map<string, Matrix>);
  };
  const movedBy = (id: string): XY => {
    if (!player) {
      return [0, 0];
    }
    const place = placesOnce!().get(id);
    const own = context.elements.get(id);
    if (!place || !own) {
      return [0, 0];
    }
    const [x, y] = [own.x + own.width / 2, own.y + own.height / 2];
    const [toX, toY] = moved(place, [x, y]);
    return [toX - x, toY - y];
  };
  const warmth = createWarmth(
    things,
    (id) => bent.get(id),
    movedBy,
    () => player?.motion?.flow?.touch ?? null,
  );
  const solutions = createSolutions(things, {
    setOf: (id) => bent.get(id),
    movedBy: (id) => (player ? movedBy(id) : [0, 0]),
    within: (id, at) => {
      if (!player) {
        return at;
      }
      movedBy(id);
      const place = stand?.places.get(id);
      if (!place) {
        return at;
      }
      const [a, b, c, d, e, f] = place;
      const all = a * d - b * c;
      const [x, y] = [at[0] - e, at[1] - f];
      return all ? [(d * x - c * y) / all, (a * y - b * x) / all] : at;
    },
    warmthOf: (id) => {
      const state = warmth?.read(id);
      return state
        ? { temperature: state.temperature, liquid: state.molten }
        : null;
    },
    onHeat: (id, joules) => warmth?.give(id, joules),
    flowing: () => player?.motion?.flow?.touch ?? null,
  });
  let isDirty = true;
  let isRestarted = false;

  const masses = new Map<string, number>();
  const starts = new Map<string, XY>();
  const ways = new Map<string, number>();
  const lastAt = new Map<string, XY>();
  let lowest = 0;
  const graphs = new Map<string, XY[][]>();

  const bodyOf = (id: string) =>
    player.physics?.bodies.find(({ ids }) => ids.includes(id))?.ids[0] ?? id;
  const awayOf = (id: string): XY => {
    const from = starts.get(bodyOf(id));
    const now = player.motion?.read(id)?.at;
    return from && now ? [now[0] - from[0], from[1] - now[1]] : [0, 0];
  };
  const context: Context = {
    elements: byId,
    controls,
    get physics() {
      return player.physics;
    },
    get motion() {
      return player.motion;
    },
    time: () => player.time(),
    potentialOf: (id) => {
      const body = player.motion?.read(id);
      return body
        ? Math.hypot(...body.weight) * (lowest - body.at[1]) + body.stored
        : 0;
    },
    distanceOf: (id) => ways.get(bodyOf(id)) ?? 0,
    displacementOf: (id) => Math.hypot(...awayOf(id)),
    awayOf,
    origin,
    placeOf: (id) => {
      const body = player.motion?.read(id);
      if (body) {
        return [body.at[0] * 100 - origin[0], body.at[1] * 100 - origin[1]];
      }
      const pose = timeline?.pose(id, player.time());
      if (pose) {
        return [pose.middle[0] - origin[0], pose.middle[1] - origin[1]];
      }
      const element = byId.get(id);
      const [x, y] = element ? drawnAt(element) : [0, 0];
      const set = (what: "x" | "y") =>
        changes
          .filter((change) => change.id === id && change.what === what)
          .pop()?.value;
      const unit = unitOf.get(id);
      return [
        (set("x") ?? x + (unit?.dx ?? 0)) - origin[0],
        (set("y") ?? y + (unit?.dy ?? 0)) - origin[1],
      ];
    },
    poseOf: (id) => timeline?.pose(id, player.time()) ?? null,
    massOf: (id) => masses.get(bodyOf(id)) ?? 1,
    inPhysics: (id) => physical.has(id),
    begin: (change) => void changes.push(change),
    set: (id, rule, value) => void live.set(`${id} ${rule}`, [id, rule, value]),
    frictionless,
    vectors,
    trails: trailing,
    opacity,
    settings,
    bent,
    light: () => lightNow(),
    circuit,
    gases,
    vessels,
    warmth,
    solutions,
    get waves() {
      return waves;
    },
    act: () => {},
    controlValue: (id) => valueOf(id) ?? 0,
    // what is bound to another control is asked for by that one
    setControl: () => {},
  };

  // ---- where things are, and light ----

  const opacityOf = (id: string) =>
    // what flies about isn't where it was drawn any more
    (gases?.shareOf(id) ?? 1) *
    (solutions?.shareOf(id) ?? 1) *
    (opacity.get(id) ?? 1) *
    (timeline?.pose(id, player.time())?.opacity ?? 1);
  const placesNow = () => {
    settle();
    const places = new Map<string, Matrix>(begun.matrices);
    const now = player.places();
    player.parts.forEach(({ ids }, i) =>
      ids.forEach((id) =>
        places.set(id, joined(now[i], begun.matrices.get(id) ?? SAME)),
      ),
    );
    for (const { ids, dx, dy } of units) {
      if (dx || dy) {
        ids.forEach((id) =>
          places.set(id, joined([1, 0, 0, 1, dx, dy], places.get(id) ?? SAME)),
        );
      }
    }
    for (const { id: own, ids } of timeline?.moving ?? []) {
      const { matrix } = timeline!.pose(own, player.time())!;
      ids.forEach((id) =>
        places.set(id, joined(matrix, places.get(id) ?? SAME)),
      );
    }
    free.forEach((matrix, id) =>
      places.set(id, joined(matrix, places.get(id) ?? SAME)),
    );
    return places;
  };

  let shone: { key: string; things: Thing[]; light: Light } | null = null;
  /** Liquids that flow bend light at the surface they have now. */
  const asItFlows = (seen: readonly ExcalidrawElement[]) => {
    const flow = player.motion?.flow;
    if (!flow || !seen.some(({ id }) => flow.ids.includes(id))) {
      return { elements: seen, key: null };
    }
    const now = flow.surfaces();
    const elements = seen.flatMap((element) => {
      const of = flow.ids.indexOf(element.id);
      return of < 0
        ? [element]
        : (now.find((one) => one.of === of)?.outlines ?? []).map(
            (points, i) =>
              ({
                ...element,
                ...{ id: i ? `${element.id}~${i}` : element.id },
                ...{ type: "line", x: 0, y: 0, angle: 0, roundness: null },
                points: [...points, points[0]].map(([x, y]) => [
                  Math.round(x * METRE * 10) / 10,
                  Math.round(y * METRE * 10) / 10,
                ]),
              } as unknown as ExcalidrawElement),
          );
    });
    return { elements, key: player.steps() };
  };
  /** Reckoned anew only when something it meets isn't where it was. */
  const lightNow = () => {
    if (!optical.length) {
      return null;
    }
    const places = placesNow();
    const { elements: seen, key: flowed } = asItFlows(
      optical.filter(({ id }) => opacityOf(id) > 0),
    );
    // what is dissolved bends light, too; finer than this nobody sees it
    const strong = new Map(
      solutions
        ?.changed()
        .map(({ id, index }) => [
          id,
          { index: Math.round(index * 10_000) / 10_000 },
        ]),
    );
    const key = JSON.stringify([
      flowed,
      seen.map(({ id }) => [
        ...[id, places.get(id), bent.get(id), strong.get(id)],
      ]),
    ]);
    if (shone?.key !== key) {
      const all = thingsOfLight(
        seen,
        (id) => places.get(id),
        (element) => ({
          ...readOptics(element)!,
          ...(!ownOptics(element) && strong.get(element.id)),
          ...bent.get(element.id),
        }),
      );
      shone = { key, things: all, light: trace(all) };
    }
    return shone;
  };

  /** where things are, for all that asks one after the other */
  let placed: ReturnType<typeof placesNow> = new Map();
  const tanks = createWaves(
    things,
    {
      placeOf: (id) => placed.get(id),
      setOf: (id) => bent.get(id),
      isSeen: (id) => opacityOf(id) > 0,
    },
    fine,
  );
  const anew =
    <T extends unknown[], R>(of: (...given: T) => R) =>
    (...given: T) => {
      placed = placesNow();
      return of(...given);
    };
  const waves: Waves | null = tanks && {
    hold: anew(tanks.hold),
    takeOver: anew(tanks.takeOver),
    tick: anew(tanks.tick),
    tanks: anew(tanks.tanks),
    strings: anew(tanks.strings),
    read: anew(tanks.read),
    wavelengthOf: anew(tanks.wavelengthOf),
    tell: anew(tanks.tell),
  };

  // ---- formulas ----

  const formulas = new Map<string, Formula | null>();
  const formulaOf = (text: string) => {
    let formula = formulas.get(text);
    if (formula === undefined) {
      const read = readFormula(text);
      formula = "formula" in read ? read.formula : null;
      formulas.set(text, formula);
    }
    return formula;
  };
  const isTime = (name: string) => name === "t" || name === "time";
  const reckon = (text: string, value?: Value | null) =>
    formulaOf(text)?.value((name) =>
      name === "value"
        ? numberOf(value ?? 0)
        : isTime(name)
        ? player.time()
        : names.has(name)
        ? numberOf(valueOf(names.get(name)!))
        : NaN,
    ) ?? NaN;

  // ---- what depends on what ----

  type Wire = { from: string; control: Control; binding: Binding };
  const wires: Wire[] = [...controls].flatMap(([from, control]) =>
    control.bindings.map((binding) => ({ from, control, binding })),
  );
  /** who sets the value of a control */
  const settersOf = new Map<string, Wire[]>();
  for (const wire of wires) {
    if (wire.binding.way !== "read") {
      for (const { of, property } of wire.binding.to) {
        if (property === "value") {
          settersOf.set(of, [...(settersOf.get(of) ?? []), wire]);
        }
      }
    }
  }
  const textsOf = ({ formula, rate }: Control) =>
    [formula, rate].filter((text) => !!text);
  const askedBy = (texts: (string | undefined)[]) =>
    texts.flatMap((text) => (text && formulaOf(text)?.names) || []);
  /** the controls whose values one needs for its own */
  const needsOf = (id: string): string[] => {
    const control = controls.get(id)!;
    return [
      ...askedBy(textsOf(control)),
      ...(settersOf.get(id) ?? []).flatMap(({ binding }) =>
        askedBy([binding.formula, binding.when]),
      ),
    ]
      .flatMap((name) => names.get(name) ?? [])
      .concat((settersOf.get(id) ?? []).map(({ from }) => from))
      .concat(
        control.bindings.flatMap(({ way, to }) =>
          way === "read" && to[0].property === "value" ? to[0].of : [],
        ),
      )
      .filter((other) => controls.has(other));
  };
  const cyclic = new Set<string>();
  for (const id of controls.keys()) {
    const seen = new Set<string>();
    const queue = needsOf(id);
    while (queue.length) {
      const next = queue.pop()!;
      if (next === id) {
        cyclic.add(id);
        break;
      }
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(...needsOf(next));
      }
    }
  }
  /** Whether it changes by itself while time goes by. */
  const moving = new Map<string, boolean>();
  const isMoving = (id: string): boolean => {
    const known = moving.get(id);
    if (known !== undefined) {
      return known;
    }
    moving.set(id, false);
    const control = controls.get(id)!;
    const is =
      !!control.rate ||
      askedBy(textsOf(control)).some(isTime) ||
      control.bindings.some(
        ({ way, to }) => way !== "write" && to[0].property !== "value",
      ) ||
      needsOf(id).some(isMoving);
    moving.set(id, is);
    return is;
  };
  const isMovingWire = ({ from, binding }: Wire) => {
    const asked = askedBy([binding.formula, binding.when]);
    return (
      (binding.way === "write" && isMoving(from)) ||
      asked.some(
        (name) =>
          isTime(name) || (names.has(name) && isMoving(names.get(name)!)),
      )
    );
  };

  // ---- what is wrong ----

  const isLive = (property: Property, id: string) =>
    property.live || !physical.has(id);
  const problems: Problem[] = [];
  const broken = new Set<Binding>();

  const wrongWith = (
    wire: Wire,
  ): Omit<Problem, "control" | "binding"> | null => {
    const { from, control, binding } = wire;
    for (const text of [binding.formula, binding.when]) {
      if (!text) {
        continue;
      }
      const read = readFormula(text);
      if ("wrong" in read) {
        return { what: "formula", detail: read.wrong };
      }
      const unknown = read.formula.names.find(
        (name) => name !== "value" && !isTime(name) && !names.has(name),
      );
      if (unknown) {
        return { what: "formula", detail: unknown };
      }
    }
    for (const { of, property: name } of binding.to) {
      if (of !== "scene" && !byId.has(of) && !controls.has(of)) {
        return { what: "missing", detail: of };
      }
      const property = findProperty(context, of, name);
      if (!property) {
        return {
          what: "property",
          detail: isKnownProperty(name) ? name : `${name}?`,
        };
      }
      const writes = binding.way !== "read";
      if (
        (writes && !property.write) ||
        (!writes && property.type === "action")
      ) {
        return { what: "way", detail: name };
      }
      if (
        (property.type === "action") !== (control.kind === "button") &&
        (property.type === "action" ||
          (control.kind === "button" &&
            property.type === "number" &&
            !binding.formula &&
            !binding.range))
      ) {
        return { what: "type", detail: name };
      }
      if (
        writes &&
        DISPLAYS.includes(control.kind) &&
        !control.rate &&
        !control.formula &&
        control.kind !== "value"
      ) {
        return { what: "way", detail: control.kind };
      }
      if (writes && !isLive(property, of) && isMovingWire(wire)) {
        return { what: "start", detail: name };
      }
    }
    return cyclic.has(from) ? { what: "cycle" } : null;
  };

  // ---- values ----

  const mapped = ({ control, binding }: Wire, raw: Value | null): Value => {
    const { min, max, log } = control;
    const { invert, range, formula } = binding;
    let value: Value = raw ?? 0;
    if (typeof value === "boolean") {
      value = invert ? !value : value;
      if (range) {
        value = range[value ? 1 : 0];
      }
    } else if (typeof value === "number") {
      const share = shareOf(value, min, max, log);
      if (range) {
        value = range[0] + (range[1] - range[0]) * (invert ? 1 - share : share);
      } else if (invert) {
        value = max + min - value;
      }
    }
    return formula ? reckon(formula, value) : value;
  };
  /** The way back: what a control shows of what it is bound to. */
  const shown = ({ control, binding }: Wire, value: Value | null) => {
    const { min, max } = control;
    if (typeof value === "boolean") {
      return binding.invert ? !value : value;
    }
    if (typeof value !== "number") {
      return value;
    }
    if (binding.formula && binding.way === "read") {
      return reckon(binding.formula, value);
    }
    if (binding.range && binding.way !== "read") {
      const [from, to] = binding.range;
      const share = to === from ? 0 : (value - from) / (to - from);
      return min + (max - min) * (binding.invert ? 1 - share : share);
    }
    return binding.invert ? max + min - value : value;
  };
  const isOn = ({ binding }: Wire) =>
    !binding.when || numberOf(reckon(binding.when)) !== 0;
  const axisValue = (from: string, { axis }: Binding) =>
    axis === "y" ? valuesY.get(from)! : valueOf(from);

  const current = ({ of, property: name }: Place): Value | null => {
    const property = findProperty(context, of, name);
    if (!property || property.type === "action") {
      return null;
    }
    if (property.read) {
      return property.read(context, of);
    }
    const start = changes.filter(({ id }) => id === of);
    const set = live.get(`${of} ${name}`);
    if (set) {
      return set[2];
    }
    for (const change of start.reverse()) {
      if (
        change.what === name ||
        (change.what === "size" && name === "radius") ||
        (change.what === "push" && name === "startSpeed") ||
        (change.what === "aim" && name === "startAngle") ||
        (change.what === "rule" && isRuleOf(name, change.rule!))
      ) {
        return change.value;
      }
    }
    return property.usual(context, of);
  };
  const isRuleOf = (name: string, rule: string) =>
    name ===
    { speedX: "startSpeedX", speedY: "startSpeedY", spin: "startSpin" }[
      rule as "spin"
    ];

  const asked = new Set<string>();
  const middleOf = (id: string): XY | null => {
    const body = player.motion?.read(id);
    const element = byId.get(id);
    return body
      ? [body.at[0] * 100, body.at[1] * 100]
      : timeline?.pose(id, player.time())?.middle ??
          (element
            ? [element.x + element.width / 2, element.y + element.height / 2]
            : null);
  };
  const endsNow = (id: string, kind: Tool) =>
    endsOfTool(kind, values.get(id), boxes.get(id)!, middleOf);
  const valueOf = (id: string): Value | null => {
    const control = controls.get(id);
    if (!control) {
      return null;
    }
    const own = values.get(id)!;
    if (isTool(control.kind)) {
      return measureOf(control.kind, endsNow(id, control.kind));
    }
    if (asked.has(id) || cyclic.has(id)) {
      return own;
    }
    asked.add(id);
    try {
      const setter = (settersOf.get(id) ?? [])
        .filter(
          (wire) =>
            !broken.has(wire.binding) &&
            isOn(wire) &&
            (wire.control.kind !== "button" || pressed.has(wire.from)),
        )
        .sort((a, b) => (touched.get(a.from) ?? 0) - (touched.get(b.from) ?? 0))
        .pop();
      if (setter && (touched.get(id) ?? 0) <= (touched.get(setter.from) ?? 0)) {
        return fit(id, mapped(setter, axisValue(setter.from, setter.binding)));
      }
      if (control.formula) {
        return reckon(control.formula);
      }
      if (control.rate) {
        return numberOf(own) + (grown.get(id) ?? 0);
      }
      const reading = control.bindings.find(({ way }) => way === "read");
      if (reading) {
        return broken.has(reading)
          ? null
          : shown(
              { from: id, control, binding: reading },
              current(reading.to[0]),
            );
      }
      return own;
    } finally {
      asked.delete(id);
    }
  };

  // ---- putting it in place ----

  const remember = () => {
    masses.clear();
    starts.clear();
    ways.clear();
    lastAt.clear();
    grown.clear();
    const { physics, motion } = player;
    const heights: number[] = [];
    for (const {
      ids: [id],
    } of physics?.bodies ?? []) {
      const { mass, at } = motion!.read(id)!;
      masses.set(id, mass);
      starts.set(id, at);
      lastAt.set(id, at);
      ways.set(id, 0);
      heights.push(at[1]);
    }
    const grounds = physics?.grounds ?? [];
    for (const { points } of grounds.filter(
      // heights are told from what was drawn, if anything was
      ({ id }) => id !== WALLS || grounds.length === 1,
    )) {
      heights.push(...points.map(([, y]) => y / 100));
    }
    lowest = heights.reduce((a, b) => Math.max(a, b), -Infinity);
    applied = new Map();
  };

  const usualOf = (id: string, rule: LiveRule): number | boolean | null => {
    const own = readRules(byId.get(id)!);
    if (rule === "mass") {
      return context.massOf(id);
    }
    return (
      own[rule] ??
      (rule === "collides"
        ? true
        : {
            friction: null,
            staticFriction: null,
            bounce: 0.4,
            gravity: 9.81,
            ...{ pulls: 0, charge: 0 },
            ...{ magnetic: 0, electricX: 0, electricY: 0 },
            ...{ magneticX: 0, magneticY: 0, magnet: 0, current: 0 },
            hingeDamping: 0,
            stiffness: 20,
            weight: 1,
            depth: 0.1,
            resistance: 1,
            calming: 1,
            density: begun.elements.find(
              (one) => one.id === id && readRules(one).behaves === "fluid",
            )
              ? 1000
              : player.motion?.read(id)?.density ?? 10,
          }[rule as "weight"] ??
          (rule === "friction" || rule === "staticFriction" ? null : 0))
    );
  };

  const settle = () => {
    if (!isDirty) {
      return;
    }
    isDirty = false;
    changes = [];
    live = new Map();
    frictionless.clear();
    vectors.clear();
    trailing.clear();
    opacity.clear();
    bent.clear();
    Object.assign(settings, { speed, lean: 0 });
    if (trails) {
      drawn?.bodies.forEach(({ ids: [id] }) => trailing.add(id));
    }
    const writing = wires
      .filter(
        ({ from, control, binding }) =>
          !broken.has(binding) &&
          (binding.way === "write" ||
            (binding.way === "both" && touched.has(from))) &&
          (control.kind !== "button" || pressed.has(from)),
      )
      .sort((a, b) => (touched.get(a.from) ?? 0) - (touched.get(b.from) ?? 0));
    for (const wire of writing) {
      if (!isOn(wire)) {
        continue;
      }
      const value = mapped(wire, axisValue(wire.from, wire.binding));
      if (typeof value === "number" && !Number.isFinite(value)) {
        continue;
      }
      for (const { of, property: name } of wire.binding.to) {
        const property = findProperty(context, of, name);
        if (property && property.type !== "action" && name !== "value") {
          property.write?.(context, of, value, wire.binding);
        }
      }
    }
    for (const { ids, shown } of units) {
      if (!shown) {
        ids.forEach((id) => opacity.set(id, 0));
      }
    }
    for (const id of frictionless) {
      context.set(id, "friction", 0);
      context.set(id, "staticFriction", 0);
    }

    // pushes go along with how a thing lies by then, and what has no speed
    // can't be aimed
    const LAST = ["rule", "push", "aim"];
    const inOrder = [...changes].sort(
      (a, b) => LAST.indexOf(a.what) - LAST.indexOf(b.what),
    );
    const starting = inOrder.filter(({ id }) => physical.has(id));
    const key = JSON.stringify(starting);
    if (key !== geometry || !player.motion) {
      if (key !== geometry || (drawn && !player.motion)) {
        isRestarted ||= player.steps() > 0;
        geometry = key;
        begun = changed(things, starting);
        player = createPlayer(
          withWalls(physicsOfThings(begun.elements), walls),
          fine,
        );
        remember();
        graphs.clear();
        takePoints();
      }
    }
    const loose = inOrder.filter(({ id }) => !physical.has(id));
    free = loose.length ? changed(begun.elements, loose).matrices : new Map();

    const { motion } = player;
    if (motion) {
      motion.lean((settings.lean * Math.PI) / 180);
      for (const [own, [id, rule]] of applied) {
        if (!live.has(own)) {
          motion.change(id, rule, usualOf(id, rule));
        }
      }
      for (const [own, [id, rule, value]] of live) {
        if (applied.get(own)?.[2] !== value) {
          motion.change(id, rule, value);
        }
      }
      applied = new Map(live);
    }
  };

  // ---- as time goes by ----

  const takePoints = (wanted: (id: string) => boolean = () => true) => {
    for (const [id, { kind, series, across }] of controls) {
      if (!isRecorder(kind) || !wanted(id)) {
        continue;
      }
      const lines = graphs.get(id) ?? series.map(() => []);
      graphs.set(id, lines);
      // what isn't there has no number
      const numberAt = (place: Place) => {
        const value = current(place);
        // but what is there and stands has none, which is zero
        return value === null && !byId.has(place.of) ? NaN : numberOf(value);
      };
      const x = across && kind === "graph" ? numberAt(across) : player.time();
      series.forEach((place, i) => {
        const y = numberAt(place);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          lines[i].push([x, y]);
          if (lines[i].length > MOST_POINTS) {
            lines[i].shift();
          }
        }
      });
    }
  };
  const rates = [...controls].filter(([, { rate }]) => rate);
  let movesByItself = false;
  const after = () => {
    for (const body of player.motion?.bodies ?? []) {
      const [id] = body.ids;
      const [x, y] = body.at();
      const at: XY = [x / 100, y / 100];
      const before = lastAt.get(id) ?? at;
      ways.set(
        id,
        (ways.get(id) ?? 0) + Math.hypot(at[0] - before[0], at[1] - before[1]),
      );
      lastAt.set(id, at);
    }
    for (const [id, { rate }] of rates) {
      const by = reckon(rate) * TICK;
      grown.set(id, (grown.get(id) ?? 0) + (Number.isFinite(by) ? by : 0));
    }
    if (movesByItself) {
      isDirty = true;
      settle();
    }
    waves?.tick(TICK, player.steps());
    circuit?.tick(TICK, player.steps());
    if (circuit) {
      player.motion?.setCoils(circuit.coils());
    }
    gases?.tick(TICK, player.steps());
    vessels?.tick(TICK, player.steps());
    warmth?.tick(TICK, player.steps());
    solutions?.tick(TICK, player.steps());
    if (solutions && player.motion && player.steps() % EVERY === 0) {
      for (const { id, density } of solutions.changed()) {
        // what somebody set has the last word
        if (physical.has(id) && !live.has(`${id} density`)) {
          player.motion.change(id, "density", density);
        }
      }
    }
    if (player.steps() % EVERY === 0) {
      takePoints();
    }
  };

  // it has to be there before one can tell what is wrong
  player = createPlayer(drawn, fine);
  remember();
  for (const wire of wires) {
    const wrong = wrongWith(wire);
    if (wrong) {
      broken.add(wire.binding);
      problems.push({ control: wire.from, binding: wire.binding.id, ...wrong });
    }
  }
  for (const [id, control] of controls) {
    for (const text of textsOf(control)) {
      const read = readFormula(text);
      const detail =
        "wrong" in read
          ? read.wrong
          : read.formula.names.find(
              (name) =>
                !isTime(name) &&
                !names.has(name) &&
                // a field reckons with the place of each spot
                !(control.kind === "field" && (name === "x" || name === "y")),
            );
      if (detail) {
        problems.push({ control: id, binding: null, what: "formula", detail });
      }
    }
    if (cyclic.has(id) && !control.bindings.length) {
      problems.push({ control: id, binding: null, what: "cycle" });
    }
    for (const place of [
      ...control.series,
      ...(control.across ? [control.across] : []),
    ]) {
      if (!findProperty(context, place.of, place.property)) {
        problems.push({
          control: id,
          binding: null,
          what:
            byId.has(place.of) || controls.has(place.of) || place.of === "scene"
              ? "property"
              : "missing",
          detail: `${place.of} ${place.property}`,
        });
      }
    }
  }
  movesByItself = wires.some(
    (wire) =>
      wire.binding.way !== "read" &&
      !broken.has(wire.binding) &&
      isMovingWire(wire),
  );
  const setAll = (all: HeldSession["values"]) => {
    for (const [id, [value, valueY]] of Object.entries(all)) {
      if (controls.has(id)) {
        values.set(id, fit(id, value));
        valuesY.set(id, numberOf(fit(id, valueY, "y")));
        touched.set(id, ++touches);
      }
    }
  };
  setAll(given);
  settle();
  if (!graphs.size) {
    takePoints();
  }

  const bound = new Set(
    wires.flatMap(({ binding }) =>
      binding.way === "read"
        ? []
        : [...binding.to.map(({ of }) => of), ...(binding.with ?? [])],
    ),
  );
  const step = () => {
    settle();
    player.tick();
    after();
  };
  const backToStart = () => {
    settle();
    player.reset();
    player.motion?.setCoils([]);
    stand = null;
    gases?.reset();
    vessels?.reset();
    warmth?.reset();
    solutions?.reset();
    play.reset();
    remember();
    graphs.clear();
    isDirty = true;
    settle();
    takePoints();
  };
  const session: Session = {
    light: () => {
      settle();
      return lightNow();
    },
    waves,
    circuit,
    gases,
    vessels,
    warmth,
    solutions,
    timeline,
    end:
      timeline && !timeline.endless && !drawn?.bodies.length && !controls.size
        ? timeline.end
        : Infinity,
    opacityOf,
    lookOf: (id) => timeline?.pose(id, player.time())?.look ?? null,
    seek: (time) => {
      const wanted = Math.max(0, Math.round(time / TICK));
      if (wanted < player.steps()) {
        backToStart();
      }
      while (player.steps() < wanted) {
        step();
      }
    },
    controls,
    context,
    problems,
    touchable: new Set(
      things
        .filter(
          (element) =>
            // water is painted anew each moment, and all in it above that
            !!waves ||
            !!player.motion?.flow ||
            typeof gases?.shareOf(element.id) === "number" ||
            bound.has(element.id) ||
            animated.has(element.id) ||
            unitOf.has(element.id) ||
            (element.type === "text" &&
              !!element.containerId &&
              bound.has(element.containerId)),
        )
        .map(({ id }) => id),
    ),
    play,
    played: () => {
      isDirty = true;
    },
    paintField: (id, box, columns, rows) => {
      settle();
      const spots = new Float32Array(columns * rows);
      const control = controls.get(id);
      const formula = control && formulaOf(control.formula);
      if (!formula) {
        return spots;
      }
      // all but the place is the same for every spot
      const known = new Map<string, Many>(
        formula.names.map((name) => [
          name,
          isTime(name)
            ? player.time()
            : names.has(name)
            ? numberOf(valueOf(names.get(name)!))
            : NaN,
        ]),
      );
      const across = Float64Array.from(
        { length: columns },
        (_, column) =>
          box.x + ((column + 0.5) * box.width) / columns - origin[0],
      );
      known.set("x", across);
      const look = (name: string) => known.get(name)!;
      const { min, max } = control;
      const [middle, half] = [(min + max) / 2, (max - min) / 2];
      for (let row = 0; row < rows; row++) {
        known.set("y", box.y + ((row + 0.5) * box.height) / rows - origin[1]);
        const found = formula.values(look, columns);
        for (let column = 0; column < columns; column++) {
          const here = typeof found === "number" ? found : found[column];
          const value = (here - middle) / half;
          spots[row * columns + column] = Number.isFinite(value)
            ? Math.max(-1, Math.min(1, value))
            : 0;
        }
      }
      return spots;
    },
    drawnControls: elements
      .filter((element) => !byId.has(element.id))
      .map(({ id }) => id),
    player: () => {
      settle();
      return player;
    },
    places: placesNow,
    isOrphan: (id) => {
      const { bindings, series, across } = controls.get(id)!;
      return [
        ...bindings.flatMap(({ to }) => to),
        ...series,
        ...(across ? [across] : []),
      ].some(({ of }) => of !== "scene" && !controls.has(of) && !byId.has(of));
    },
    nowOf: (id) => {
      settle();
      const control = controls.get(id)!;
      if (isRecorder(control.kind)) {
        return { value: null, points: graphs.get(id) ?? [] };
      }
      const both = control.bindings.find(({ way }) => way === "both");
      const broke = control.bindings.some((binding) => broken.has(binding));
      if (control.kind === "stopwatch" && !control.bindings.length) {
        return { value: player.time() };
      }
      return {
        value:
          both && !broken.has(both) && !both.formula
            ? shown({ from: id, control, binding: both }, current(both.to[0]))
            : valueOf(id),
        valueY: valuesY.get(id),
        ...(isTool(control.kind) && { ends: endsNow(id, control.kind) }),
        ...(broke && DISPLAYS.includes(control.kind) && { broken: true }),
      };
    },
    bodyNear: (at, reach) => {
      settle();
      const [nearest] = (player.physics?.bodies ?? [])
        .flatMap(({ ids: [id] }) => {
          const middle = middleOf(id);
          return middle
            ? { id, far: Math.hypot(middle[0] - at[0], middle[1] - at[1]) }
            : [];
        })
        .sort((a, b) => a.far - b.far);
      return nearest?.far <= reach ? nearest.id : null;
    },
    current: (place) => {
      settle();
      return current(place);
    },
    set: (id, value, axis) => {
      if (!controls.has(id)) {
        return;
      }
      if (axis === "y") {
        valuesY.set(id, numberOf(fit(id, value, "y")));
      } else {
        values.set(id, fit(id, value));
        grown.delete(id);
      }
      touched.set(id, ++touches);
      isDirty = true;
    },
    press: (id) => {
      const control = controls.get(id);
      if (control?.kind !== "button") {
        return [];
      }
      values.set(id, !values.get(id));
      pressed.add(id);
      touched.set(id, ++touches);
      isDirty = true;
      return control.bindings.flatMap((binding) =>
        broken.has(binding) || !isOn({ from: id, control, binding })
          ? []
          : binding.to.flatMap(({ of, property: name }) => {
              const property = findProperty(context, of, name);
              return property?.type === "action" ? [property.id as Action] : [];
            }),
      );
    },
    tick: step,
    advance: (seconds) => {
      settle();
      player.advance(seconds * settings.speed, after);
    },
    restarted: () => {
      settle();
      const was = isRestarted;
      isRestarted = false;
      return was;
    },
    reset: backToStart,
    hold: () => {
      settle();
      return {
        elements,
        values: session.values(),
        pressed: new Set(pressed),
        ...{ grown: new Map(grown), ways: new Map(ways) },
        lastAt: new Map(lastAt),
        graphs: new Map(
          [...graphs].map(([id, lines]) => [id, lines.map((one) => [...one])]),
        ),
        ...{ player: player.hold(), play: play.hold() },
        waves: waves?.hold(),
        circuit: circuit?.hold(),
        gases: gases?.hold(),
        vessels: vessels?.hold(),
        warmth: warmth?.hold(),
        solutions: solutions?.hold(),
      };
    },
    takeOver: (held, drawn = new Map()) => {
      const same = sameIn(held.elements, elements);
      const { placed, whole } = same;
      setAll(held.values);
      held.pressed.forEach((id) => controls.has(id) && pressed.add(id));
      only(held.grown, whole).forEach((by, id) => grown.set(id, by));
      isDirty = true;
      // the numbers at the controls come first: they decide how it began
      settle();
      play.takeOver(held.play, placed);
      player.takeOver(held.player, same, drawn);
      // what controls set is set once more
      applied = new Map();
      const { steps } = held.player;
      only(held.ways, placed).forEach((way, id) => ways.set(id, way));
      only(held.lastAt, placed).forEach((at, id) => lastAt.set(id, at));
      only(held.grown, whole).forEach((by, id) => grown.set(id, by));
      graphs.clear();
      only(held.graphs, whole).forEach((lines, id) =>
        graphs.set(
          id,
          lines.map((one) => [...one]),
        ),
      );
      stand = null;
      isDirty = true;
      settle();
      // all that asks where things are comes after they are there
      if (held.waves) {
        waves?.takeOver(held.waves, whole, steps);
      }
      if (held.circuit) {
        circuit?.takeOver(held.circuit, whole, steps);
      }
      if (held.gases) {
        gases?.takeOver(held.gases, whole, steps);
      }
      if (held.vessels) {
        vessels?.takeOver(held.vessels, whole, steps);
      }
      if (held.warmth) {
        warmth?.takeOver(held.warmth, whole, steps);
      }
      if (held.solutions) {
        solutions?.takeOver(held.solutions, whole, steps);
      }
      isRestarted = false;
      isDirty = true;
      settle();
      // a new one begins with what is measured now
      takePoints((id) => !graphs.has(id));
    },
    defaults: () => {
      toUsual();
      grown.clear();
      isDirty = true;
    },
    setTrails: (shown) => {
      trails = shown;
      isDirty = true;
    },
    values: () =>
      Object.fromEntries(
        [...touched.keys()].map((id) => [
          id,
          [values.get(id)!, valuesY.get(id)!] as const,
        ]),
      ),
    state: () => {
      settle();
      const shines = lightNow();
      return {
        ...player.state(),
        ...(shines && { light: tellLight(shines.things, shines.light) }),
        ...(waves && { waves: waves.tell() }),
        ...(circuit && { circuit: circuit.tell() }),
        ...(gases && { gas: gases.tell() }),
        ...(vessels && { vessels: vessels.tell() }),
        ...(warmth && { heat: warmth.tell() }),
        ...(solutions && { solutions: solutions.tell() }),
        ...(timeline && {
          animated: timeline.moving.map(({ id }) => {
            const pose = timeline.pose(id, player.time())!;
            const { middle, angle, scale } = pose;
            const [x, y] = middle;
            return { id, x, y, angle, scale, opacity: pose.opacity };
          }),
        }),
      };
    },
  };
  return session;
};
