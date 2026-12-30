/**
 * The scenes of a drawing on the screen. A scene that was started is painted
 * on a canvas above the drawing, and its parts are hidden in the editor for
 * as long: the document, the history and other people never hear of a frame.
 * Back at the start, there is only the drawing again.
 */
import {
  applyDarkModeFilter,
  CaptureUpdateAction,
  newElementWith,
} from "@excalidraw/excalidraw";

import type {
  ExcalidrawElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { createTimeline } from "../animation/timeline";
import { say } from "../behaviors/mark";
import { hearPointersFirst, keepEvent } from "../firstPointer";
import { isErasingPress } from "../penButton";
import { tellMoving } from "../eraser/moving";
import { paintRope } from "../physics/pulley";
import { takePicture } from "../physics/stage";
import { setLit } from "../optics/lit";
import { drawCircuit } from "../circuits/draw";
import { createFieldDrawer } from "../fields/draw";
import { drawGas } from "../gas/draw";
import { drawVessels } from "../vessels/draw";
import { paintFlow } from "../flow/paint";
import { drawHeat, tintOf } from "../heat/draw";
import { drawSolutions } from "../matter/draw";
import { readMatter } from "../matter/model";
import { presetOf } from "../matter/presets";
import { AIR } from "../heat/scene";
import { paintLight } from "../optics/paint";
import { thingsOf as thingsOfLight, trace } from "../optics/trace";
import { overrideRender } from "../renderOverrides";
import { isInteractTool } from "../simulations/interactTool";

import {
  attached,
  cornersOf,
  drawnAlong,
  drawnAt,
  isAway,
  isOver,
  placed,
} from "./attach";
import { isLostFrom, reachOf } from "./bounds";
import { fieldOf, layOut } from "./controls";
import { joining } from "./convert";
import { createFieldPainter, WATER } from "./field";
import { handOf } from "./hands";
import { isHtml } from "./kind";
import { paintShapes } from "./look";
import {
  childrenOf,
  isPart,
  isScene,
  partsOf,
  readDefinition,
  setParts,
} from "./model";
import { HIGH, toolsHigh } from "./place";
import { toldToMove } from "./things";

import type { Unit } from "../behaviors/play";
import type { XY } from "../physics/scene";
import type { Picture } from "../physics/stage";
import type { Area } from "./bounds";
import type { Definition } from "./model";
import type { FieldPainter } from "./field";
import type { createMeter, Measured, Task } from "./measure";
import type { SceneState } from "./player";
import type { Value } from "./controls";
import type { Did, Hand } from "./hands";
import type { Action, Vector } from "./properties";
import type { Session } from "./session";
import type { Shape } from "./shapes";

/** a finger may miss a thing by this much, in screen pixels */
const MISS = 14;
/** a tap moves less than this, in screen pixels */
const STILL = 6;
/** the pictures are taken anew when enlarged by more than this */
const BLURRED = 1.4;
/** how many moments of a trail are kept */
const TRAIL = 600;
/** an arrow is as long as the way of this time, in seconds */
const AHEAD = 0.25;
const ARROW = "#1971c2";
/** an arrow of a force is as long as this for the weight at the start */
const WEIGHT = 90;
/** and one of an acceleration for each m/s² */
const PER_G = 10;
const VECTOR: Record<Vector, readonly [string, string]> = {
  velocity: ["v", ARROW],
  acceleration: ["a", "#e03131"],
  weight: ["G", "#495057"],
  components: ["", "#868e96"],
  normal: ["N", "#2f9e44"],
  friction: ["Fs", "#e8590c"],
  net: ["Fnet", "#9c36b5"],
};
/** ms that a test may take of a frame */
const LONGEST_TURN = 12;
/** with these one writes on a scene, also while it plays */
const WRITING = ["freedraw", "laser", "text", "eraser", "image"];
/** and with these one adds something to it */
const ADDING = [
  ...["rectangle", "diamond", "ellipse", "line", "arrow"],
  ...["frame", "magicframe", "embeddable"],
];
const CHOOSING = ["selection", "lasso"];

/**
 * `ready`: as it was drawn, nothing has happened yet. `asleep` it plays, but
 * nobody sees it: it goes on when it is in view again.
 */
export type Status = "ready" | "playing" | "paused";
export type SceneInfo = {
  id: string;
  name: string;
  status: Status;
  asleep: boolean;
  /** how many bodies have left it */
  lost: number;
  time: number;
  parts: number;
  /** its controls are not as the document has them */
  changed: boolean;
  /** what is tested in it just now, and how much of that is done: 0 to 1 */
  trial: { title: string; share: number } | null;
  definition: Definition;
  /** how long its animation takes, in seconds; 0 if it has none */
  length: number;
};

type Taken = {
  theme: string;
  scale: number;
  pictures: Picture[];
  /** the other looks of what changes its color, by element */
  looks: Map<string, Picture[]>;
};
type Running = {
  id: string;
  session: Session;
  playing: boolean;
  asleep: boolean;
  /** somebody touched it: it is not at the start any more */
  begun: boolean;
  definition: Definition;
  /** where they were when it began, without the `offset` */
  elements: readonly ExcalidrawElement[];
  version: string;
  /** the ids of what is painted instead of the editor, back to front */
  order: readonly (readonly string[])[];
  boxes: ReadonlyMap<string, ExcalidrawElement>;
  taken: Taken;
  taking: boolean;
  /** its frame was moved by so much since the pictures were taken */
  offset: XY;
  trails: Map<string, XY[]>;
  /** the frame, where the scene was when it was opened */
  area: Area;
  reaches: ReadonlyMap<string, number>;
  lost: number;
  drawField: ReturnType<typeof createFieldDrawer>;
  /** a control is held that made it begin anew: it waits for that */
  waits: boolean;
  /** it is measured while it plays */
  trial: Trial | null;
  /** notes in its frame that were there before it began */
  known: ReadonlySet<string>;
  /** another drawing of it is made ready, to go on with */
  renewing: boolean;
  /** where lines were drawn to what has moved: for when it goes on */
  drawn: Map<string, XY[]>;
  /** whether the engine has walls: the definition may be ahead of it */
  walled: boolean;
  /** the version of its drawing that was looked through for `toldToMove` */
  told: ReturnType<typeof versionOf> | null;
};

/** `person` took it into their hands, `changed`: the drawing did. */
export type TrialEnd = "done" | "person" | "agent" | "changed";
type Trial = {
  title: string;
  meter: ReturnType<typeof createMeter>;
  steps: number;
  speed: number;
  /** seconds that no step was made for yet */
  carry: number;
  /** goes back to how it was, once it is over */
  back: boolean;
  before: ReturnType<Session["values"]> | undefined;
  /** how much of it the bar shows, in twentieths */
  shown: number;
  onEnd: (measured: Measured, end: TrialEnd) => void;
};
export type TrialOptions = Pick<Trial, "title" | "speed" | "back" | "onEnd"> & {
  task: Task;
};

export type Host = {
  list(): SceneInfo[];
  info(id: string): SceneInfo | null;
  play(id: string): Promise<boolean>;
  pause(id: string): void;
  /** by so many steps of its clock; it is paused then */
  step(id: string, count?: number): Promise<boolean>;
  reset(id: string): void;
  /** Where its things are by now is where it begins from now on. */
  beginHere(id: string): void;
  /** Goes to a moment of it and waits there, or plays on from it. */
  seek(id: string, time: number, plays?: boolean): Promise<void>;
  /** seconds since its start */
  timeOf(id: string): number;
  /** where everything is, or null when it is at the start */
  state(id: string): SceneState | null;
  /** what is known of it in use, opened if need be */
  open(id: string): Promise<Session | null>;
  setControl(
    id: string,
    control: string,
    value: Value,
    axis?: "x" | "y",
  ): Promise<boolean>;
  press(id: string, control: string): Promise<boolean>;
  /** Controls as the document has them. */
  defaults(id: string): void;
  /**
   * The frame as it is now, as a PNG in a data URL. Pages of HTML can't be
   * read from outside: `unseen` names them, a box with their title is drawn
   * where they are.
   */
  picture(
    id: string,
    size: number,
  ): Promise<{
    picture: string;
    coverage: "full" | "partial" | "placeholder";
    unseen: { id: string; title: string }[];
  }>;
  /**
   * Plays it from its start where it is, and measures every step. Whoever
   * takes something in it ends that. What was set at its controls before is
   * set again afterwards if it goes `back`.
   */
  test(id: string, options: TrialOptions): Promise<boolean>;
  /** so far, or null when nothing is tested there */
  tested(id: string): { steps: number; of: number; seconds: number } | null;
  stopTest(id: string, by: TrialEnd): void;
  /** how much of the screen it takes, 0 to 1 */
  seen(id: string): number;
  /** Brings it on the screen, unless somebody is drawing there. */
  focus(id: string): boolean;
  /** hears when what a bar shows has changed */
  watch(listener: () => void): () => void;
  close(): void;
};

const areaOf = ({ x, y, width, height }: ExcalidrawElement): Area => [
  x,
  y,
  width,
  height,
];
const versionOf = (elements: readonly ExcalidrawElement[]) =>
  elements.map(({ id, versionNonce }) => `${id}${versionNonce}`).join();

/** How far all of them were moved, or null if anything else has changed. */
const movedBy = (
  before: readonly ExcalidrawElement[],
  now: readonly ExcalidrawElement[],
): XY | null => {
  if (before.length !== now.length || !now.length) {
    return null;
  }
  const [dx, dy] = [now[0].x - before[0].x, now[0].y - before[0].y];
  const without = (element: ExcalidrawElement) =>
    JSON.stringify({
      ...element,
      x: 0,
      y: 0,
      version: 0,
      versionNonce: 0,
      updated: 0,
      index: null,
    });
  return now.every(
    (element, i) =>
      Math.abs(element.x - before[i].x - dx) < 1e-6 &&
      Math.abs(element.y - before[i].y - dy) < 1e-6 &&
      without(element) === without(before[i]),
  )
    ? [dx, dy]
    : null;
};

export const openHost = (
  api: ExcalidrawImperativeAPI,
  container: HTMLElement,
  onFail: (error: unknown) => void,
): Host => {
  const running = new Map<string, Running>();
  const opening = new Map<string, Promise<Running | null>>();
  const listeners = new Set<() => void>();
  /** these are opened to be played */
  const wanted = new Set<string>();
  let closed = false;
  let frame = 0;
  let before = 0;
  let held: {
    pointer: number;
    scene: Running;
    from: XY;
    moved: boolean;
    /** a control, */
    hand: Hand | null;
    /** a thing that is dragged to its place or tapped, or else a body */
    unit: { unit: Unit; dx: number; dy: number; at: XY } | null;
    body: number | null;
  } | null = null;
  /** what was set at the controls of a scene, for when it is opened again */
  const kept = new Map<string, ReturnType<Session["values"]>>();
  const fields = new Map<string, FieldPainter>();
  /** a list that is open */
  let list: { scene: string; control: string } | null = null;

  const canvas = document.createElement("canvas");
  canvas.className = "mms-scene-stage";
  const context = canvas.getContext("2d");

  const tell = () => listeners.forEach((listener) => listener());
  const frameOf = (id: string) => {
    const element = api
      .getSceneElements()
      .find((candidate) => candidate.id === id);
    return element && isScene(element) ? element : null;
  };

  const isSeen = ({ x, y, width, height }: ExcalidrawElement) => {
    const { scrollX, scrollY, zoom, ...state } = api.getAppState();
    const [left, top] = [
      (x + scrollX) * zoom.value,
      (y + scrollY) * zoom.value,
    ];
    return (
      left < state.width &&
      top < state.height &&
      left + width * zoom.value > 0 &&
      top + height * zoom.value > 0
    );
  };

  const hide = () => {
    const hidden = new Map<string, { opacity: number }>();
    for (const { order, session } of running.values()) {
      for (const id of [...order.flat(), ...session.drawnControls]) {
        hidden.set(id, { opacity: 0 });
      }
    }
    overrideRender(api, "scenes", hidden.size ? hidden : null);
    setLit(running.keys());
  };

  const wantedScale = () =>
    Math.max(1, api.getAppState().zoom.value) * window.devicePixelRatio;
  const takePictures = async (
    elements: readonly ExcalidrawElement[],
    order: Running["order"],
    session: Session,
  ): Promise<Taken> => {
    const { theme } = api.getAppState();
    const scale = wantedScale();
    const pictures = await Promise.all(
      order.map((ids) =>
        takePicture(
          api,
          elements.filter(({ id }) =>
            ids.includes(id),
          ) as NonDeletedExcalidrawElement[],
          theme,
          scale,
        ),
      ),
    );
    const looks = new Map<string, Picture[]>();
    for (const { ids, looks: all } of session.timeline?.moving ?? []) {
      for (const id of all.length > 1 ? ids : []) {
        const own = elements.find((element) => element.id === id)!;
        looks.set(
          id,
          await Promise.all(
            all.map(({ stroke, fill }) =>
              takePicture(
                api,
                [
                  {
                    ...own,
                    strokeColor: stroke ?? own.strokeColor,
                    backgroundColor:
                      // a text and a line have nothing to fill
                      fill && !["text", "arrow"].includes(own.type)
                        ? fill
                        : own.backgroundColor,
                  },
                ] as NonDeletedExcalidrawElement[],
                theme,
                scale,
              ),
            ),
          ),
        );
      }
    }
    return { theme, scale, pictures, looks };
  };

  /** `offset`: its frame was moved by so much since the scene began. */
  const build = async (
    id: string,
    [dx, dy]: XY = [0, 0],
  ): Promise<Running | null> => {
    const own = frameOf(id);
    if (!own) {
      return null;
    }
    const drawn = partsOf(api.getSceneElements(), id);
    // the editor changes its own in place; and it goes on where it began
    const elements = drawn.map((element) => ({
      ...structuredClone(element),
      ...{ x: element.x - dx, y: element.y - dy },
    }));
    const [left, top, ...size] = areaOf(own);
    const area: Area = [left - dx, top - dy, ...size];
    const { createSession } = await import("./session");
    const definition = readDefinition(own)!;
    const session = createSession(elements, {
      trails: definition.trails,
      values: kept.get(id),
      origin: [area[0], area[1]],
      walls: definition.walls ? area : null,
    });
    const place = new Map(elements.map((element, i) => [element.id, i]));
    const { parts } = session.player();
    const moving = new Set(parts.flatMap(({ ids }) => ids));
    const order = [
      // a control may move each of them alone
      ...parts.flatMap(({ ids }) =>
        ids.some((part) => session.touchable.has(part))
          ? ids.map((part) => [part])
          : [ids],
      ),
      ...[...session.touchable]
        .filter((part) => !moving.has(part))
        .map((part) => [part]),
    ].sort((a, b) => place.get(a[0])! - place.get(b[0])!);
    const taken = await takePictures(elements, order, session);
    return {
      id,
      session,
      playing: false,
      asleep: false,
      begun: false,
      definition,
      walled: definition.walls,
      elements,
      boxes: new Map(
        elements
          .filter((element) => session.controls.has(element.id))
          .map((element) => [element.id, element]),
      ),
      version: versionOf(drawn),
      order,
      taken,
      taking: false,
      offset: [dx, dy],
      trails: new Map(),
      waits: false,
      area,
      reaches: new Map(
        (session.player().physics?.bodies ?? []).map((body) => [
          body.ids[0],
          reachOf(body),
        ]),
      ),
      lost: 0,
      // not through what is read, nor behind controls
      drawField: createFieldDrawer(
        elements.filter(
          ({ id, type }) => type === "text" || session.controls.has(id),
        ),
      ),
      trial: null,
      known: new Set(
        childrenOf(api.getSceneElements(), id)
          .filter((element) => !isPart(element))
          .map((element) => element.id),
      ),
      renewing: false,
      drawn: new Map(),
      told: null,
    };
  };

  const wake = () => {
    if (!frame && running.size && !closed) {
      before = performance.now();
      frame = requestAnimationFrame(draw);
    }
  };

  /** Puts a scene on the canvas, at its start. */
  const open = async (id: string) => {
    const there = running.get(id);
    if (there) {
      return there;
    }
    const begun = opening.get(id) ?? build(id);
    opening.set(id, begun);
    try {
      const scene = await begun;
      if (!scene || closed) {
        return null;
      }
      const other = running.get(id);
      if (other) {
        return other;
      }
      if (versionOf(partsOf(api.getSceneElements(), id)) !== scene.version) {
        // it was changed meanwhile
        opening.delete(id);
        return open(id);
      }
      running.set(id, scene);
      hide();
      wake();
      return scene;
    } catch (error) {
      onFail(error);
      return null;
    } finally {
      opening.delete(id);
    }
  };

  /** Somebody is in the middle of drawing or moving something. */
  const isBusy = () => {
    const state = api.getAppState();
    return !!(
      state.newElement ||
      state.multiElement ||
      state.editingTextElement ||
      state.selectedElementsAreBeingDragged ||
      state.resizingElement ||
      state.isResizing ||
      state.isRotating
    );
  };
  /**
   * Its drawing was changed: it goes on with the new one from the moment and
   * the places where it is by then. The old one plays until that is ready.
   */
  const renew = async (scene: Running) => {
    if (scene.renewing) {
      return;
    }
    scene.renewing = true;
    try {
      while (running.get(scene.id) === scene && !closed) {
        const next = await build(scene.id, scene.offset);
        if (running.get(scene.id) !== scene || closed) {
          return;
        }
        if (!next) {
          shut(scene.id);
          tell();
          return;
        }
        if (isBusy() || held?.scene === scene) {
          // asked for again as soon as the hand is off
          return;
        }
        if (
          next.version !==
            versionOf(partsOf(api.getSceneElements(), scene.id)) ||
          next.walled !== readDefinition(frameOf(scene.id)!)?.walls ||
          next.offset[0] !== scene.offset[0] ||
          next.offset[1] !== scene.offset[1]
        ) {
          continue;
        }
        next.session.takeOver(scene.session.hold(), scene.drawn);
        if (list?.scene === scene.id && !next.boxes.has(list.control)) {
          list = null;
        }
        const { playing, asleep, begun, trails, known } = scene;
        Object.assign(scene, next, {
          ...{ playing, asleep, begun, trails, known },
          renewing: true,
        });
        const there = new Set(scene.elements.map(({ id }) => id));
        for (const id of trails.keys()) {
          if (!there.has(id)) {
            trails.delete(id);
          }
        }
        keep(scene);
        hide();
        wake();
        tell();
        return;
      }
    } catch (error) {
      shut(scene.id);
      onFail(error);
    } finally {
      scene.renewing = false;
    }
  };

  /** So that its things can be taken, for as long as hands are the tool. */
  const openForHands = async (id: string) => {
    const scene = await open(id);
    if (
      scene &&
      !scene.begun &&
      !wanted.has(id) &&
      !isInteractTool(api.getAppState().activeTool)
    ) {
      // another tool was taken while it opened
      shut(id);
    }
  };
  /** For somebody who plays it, with whatever tool. */
  const openToPlay = async (id: string) => {
    wanted.add(id);
    try {
      return await open(id);
    } finally {
      wanted.delete(id);
    }
  };

  const shut = (id: string) => {
    if (held?.scene.id === id) {
      held = null;
    }
    if (list?.scene === id) {
      list = null;
    }
    const ending = running.get(id);
    if (ending?.trial) {
      endTrial(ending, "changed");
    }
    if (running.delete(id)) {
      hide();
      if (!running.size) {
        cancelAnimationFrame(frame);
        frame = 0;
        context?.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  };

  // ---- tests that are seen ----

  const endTrial = (scene: Running, end: TrialEnd) => {
    const { trial } = scene;
    if (!trial) {
      return;
    }
    scene.trial = null;
    scene.playing = false;
    trial.onEnd(trial.meter.result(), end);
    if (trial.back && (end === "done" || end === "agent")) {
      if (trial.before) {
        kept.set(scene.id, trial.before);
      } else {
        kept.delete(scene.id);
      }
      shut(scene.id);
      follow();
    } else {
      keep(scene);
    }
    tell();
  };
  const goOnWith = (scene: Running, trial: Trial, seconds: number) => {
    const until = performance.now() + LONGEST_TURN;
    trial.carry += Math.min(seconds, 0.1) * trial.speed;
    while (trial.carry >= trial.meter.tick) {
      trial.carry -= trial.meter.tick;
      const start = performance.now();
      scene.session.tick();
      const end = performance.now();
      if (!trial.meter.step(end - start)) {
        endTrial(scene, "done");
        return;
      }
      if (end > until) {
        // a slow device takes longer for it; no step is left out
        trial.carry = 0;
      }
    }
    const shown = Math.floor((20 * trial.meter.ticks()) / trial.steps);
    if (shown !== trial.shown) {
      trial.shown = shown;
      tell();
    }
  };

  // ---- painting ----

  const paintTrails = (scene: Running, unit: number, dark: boolean) => {
    const painter = context!;
    painter.lineWidth = 1.5 / unit;
    painter.globalAlpha = 0.5;
    for (const [id, points] of scene.trails) {
      const color =
        scene.session.context.elements.get(id)?.strokeColor ?? ARROW;
      painter.strokeStyle = dark ? applyDarkModeFilter(color) : color;
      painter.beginPath();
      points.forEach(([x, y]) => painter.lineTo(x, y));
      painter.stroke();
    }
    painter.globalAlpha = 1;
  };

  /** The arrows of a body, as shapes with a letter at the tip. */
  const vectorsOf = ({ session, definition }: Running, unit: number) => {
    const { vectors, motion, massOf, physics } = session.context;
    const shapes: Shape[] = [];
    for (const {
      ids: [id],
    } of physics?.bodies ?? []) {
      const wanted = new Set(vectors.get(id));
      if (definition.arrows) {
        wanted.add("velocity");
      }
      const body = wanted.size ? motion?.read(id) : null;
      if (!body) {
        continue;
      }
      const [x, y] = [body.at[0] * 100, body.at[1] * 100];
      const arrow = (
        what: Vector,
        [dx, dy]: XY,
        by: number,
        name = VECTOR[what][0],
      ) => {
        const [tx, ty] = [x + dx * by, y + dy * by];
        const long = Math.hypot(tx - x, ty - y);
        if (long < 4 / unit) {
          return;
        }
        const stroke = VECTOR[what][1];
        shapes.push({
          kind: "line",
          points: [
            [x, y],
            [tx, ty],
          ],
          stroke,
          thick: 2.5,
          arrow: true,
          dashed: what === "components",
        });
        if (name) {
          shapes.push({
            kind: "text",
            x: tx + ((tx - x) / long) * 12,
            y: ty + ((ty - y) / long) * 12,
            text: name,
            size: 14,
            align: "center",
            stroke,
          });
        }
      };
      const force = WEIGHT / (massOf(id) * 9.81);
      for (const what of wanted) {
        switch (what) {
          case "velocity":
            arrow(what, body.speed, 100 * AHEAD);
            break;
          case "acceleration":
            arrow(what, body.acceleration, PER_G);
            break;
          case "weight":
            arrow(what, body.weight, force);
            break;
          case "components": {
            // along the surface it lies on, and straight into it
            const { weight, normal } = body;
            const long = Math.hypot(...normal);
            const [nx, ny] = long
              ? [normal[0] / long, normal[1] / long]
              : [Math.sin(body.angle), -Math.cos(body.angle)];
            const into = weight[0] * nx + weight[1] * ny;
            arrow(what, [nx * into, ny * into], force);
            arrow(what, [weight[0] - nx * into, weight[1] - ny * into], force);
            break;
          }
          case "normal":
            arrow(what, body.normal, force);
            break;
          case "friction":
            arrow(what, body.friction, force);
            break;
          case "net":
            arrow(what, body.acceleration, force * body.mass);
            break;
        }
      }
    }
    return shapes;
  };

  /** The editor frames what is chosen where it began: this is where it is. */
  const paintChosen = (
    { session, elements, offset }: Running,
    zoom: number,
  ) => {
    const { selectedElementIds } = api.getAppState();
    const chosen = elements.filter(({ id }) => selectedElementIds[id]);
    if (!chosen.length) {
      return;
    }
    const painter = context!;
    const places = session.places();
    painter.save();
    painter.translate(...offset);
    painter.strokeStyle =
      getComputedStyle(container).getPropertyValue("--color-primary");
    painter.lineWidth = 1.5 / zoom;
    painter.setLineDash([5 / zoom, 4 / zoom]);
    for (const element of chosen) {
      const matrix = places.get(element.id);
      if (!matrix || !isAway(matrix, element)) {
        continue;
      }
      painter.beginPath();
      for (const corner of cornersOf(element, 5 / zoom)) {
        painter.lineTo(...placed(matrix, corner));
      }
      painter.closePath();
      painter.stroke();
    }
    painter.restore();
  };

  /** All of a scene that isn't as the document has it. */
  const paintOn = (
    painter: CanvasRenderingContext2D,
    scene: Running,
    unit: number,
    dark: boolean,
    toView: () => void,
  ) => {
    const { session, order, taken } = scene;
    const places = session.places();
    /** what it is filled with, or else what its matter looks like */
    const colorOf = (element: ExcalidrawElement) => {
      const { backgroundColor: own } = element;
      // the paper of a control is no color of what is shown on it
      const isPlain = own === "transparent" || /^#fff(fff)?$/i.test(own);
      const color = !isPlain
        ? own
        : presetOf(readMatter(element)?.of)?.color ?? WATER;
      return dark ? applyDarkModeFilter(color) : color;
    };
    toView();
    for (const [id, box] of scene.boxes) {
      const control = session.controls.get(id)!;
      if (control.kind === "field") {
        const place = fieldOf(control, box);
        paintShapes(painter, layOut(control, box, session.nowOf(id)), dark);
        const own = fields.get(id) ?? createFieldPainter();
        fields.set(id, own);
        own.paint(
          painter,
          place,
          (columns, rows) => session.paintField(id, place, columns, rows),
          colorOf(box),
          true,
        );
      }
    }
    const ropes =
      session.player().motion?.parts.filter(({ path }) => path) ?? [];
    // nothing to see before the first step
    const tanks = session.player().time() ? session.waves?.tanks() ?? [] : [];
    const strings = new Map(
      session.player().time()
        ? session.waves?.strings().map(({ id, path }) => [id, path])
        : [],
    );
    const flow = session.player().motion?.flow;
    let isFlowPainted = false;
    order.forEach((ids, i) => {
      toView();
      if (flow?.ids.includes(ids[0])) {
        // all of them are painted where the first one was drawn
        if (!isFlowPainted) {
          isFlowPainted = true;
          painter.globalAlpha = 1;
          paintFlow(
            painter,
            flow,
            (id) => session.context.elements.get(id),
            (color) => (dark ? applyDarkModeFilter(color) : color),
            (id) => {
              const state = session.warmth?.read(id);
              const held = session.solutions
                ?.view()
                .find(({ pool }) => pool === id);
              return [
                ...(held?.tints ?? []).map(({ color, share }) => ({
                  ...{ color, opacity: 75 * share },
                })),
                ...(state ? [tintOf(state.temperature, AIR)] : []),
              ];
            },
          );
        }
        return;
      }
      const opacity = session.opacityOf(ids[0]);
      painter.globalAlpha = opacity;
      const rope = ropes.find((part) => part.ids[0] === ids[0]);
      const path = rope?.path?.() ?? strings.get(ids[0]);
      if (path) {
        paintRope(
          painter,
          path,
          session.context.elements.get(ids[0])!,
          (color) => (dark ? applyDarkModeFilter(color) : color),
          rope?.nails,
        );
        return;
      }
      painter.transform(...(places.get(ids[0]) ?? [1, 0, 0, 1, 0, 0]));
      const put = (picture: Picture) => {
        const { x, y, width, height } = picture;
        painter.drawImage(picture.canvas, x, y, width, height);
      };
      const looks = taken.looks.get(ids[0]);
      const look = looks && session.lookOf(ids[0]);
      if (!looks || !look) {
        const tank = tanks.find(({ id }) => id === ids[0]);
        const element = tank && session.context.elements.get(tank.id)!;
        const isClear = element?.backgroundColor === "transparent";
        if (!isClear) {
          put(taken.pictures[i]);
        }
        if (tank && element) {
          const { x, y, width, height } = tank.box;
          const own = fields.get(tank.id) ?? createFieldPainter();
          fields.set(tank.id, own);
          painter.save();
          toView();
          painter.beginPath();
          if (element.roundness && painter.roundRect) {
            // as the editor rounds its boxes
            const round = Math.min(
              element.roundness.value ?? 32,
              Math.min(width, height) / 4,
            );
            painter.roundRect(x, y, width, height, round);
          } else {
            painter.rect(x, y, width, height);
          }
          painter.clip();
          own.paint(painter, tank.box, tank.paint, colorOf(element), isClear);
          painter.restore();
        }
        if (isClear) {
          // its edge lies above the waves
          put(taken.pictures[i]);
        }
        return;
      }
      // from one color to another: the second is laid over the first
      if (look.share < 1) {
        put(looks[look.from]);
      }
      if (look.share > 0) {
        painter.globalAlpha = opacity * look.share;
        put(looks[look.to]);
      }
    });
    painter.globalAlpha = 1;
    toView();
    const shines = session.light();
    if (shines) {
      paintLight(painter, shines.things, shines.light, unit, dark);
    }
    if (session.context.motion) {
      paintShapes(
        painter,
        scene.drawField(
          session.context.motion.fields(),
          scene.area,
          scene.definition,
        ),
        dark,
      );
    }
    if (session.warmth) {
      paintShapes(
        painter,
        drawHeat(session.warmth.view(), AIR, session.context.time()),
        dark,
      );
    }
    if (session.solutions) {
      paintShapes(
        painter,
        drawSolutions(
          session.solutions.view(),
          (id) => {
            const element = session.context.elements.get(id);
            const touch = session.player().motion?.flow?.touch;
            const box = touch?.has(id) && touch.bounds(id);
            return element && box
              ? {
                  ...element,
                  ...{ type: "rectangle" as const, x: box[0], y: box[1] },
                  ...{ width: box[2] - box[0], height: box[3] - box[1] },
                }
              : element;
          },
          session.context.time(),
          (id) => !!session.player().motion?.flow?.ids.includes(id),
        ),
        dark,
      );
    }
    if (session.vessels) {
      paintShapes(
        painter,
        drawVessels(session.vessels.view(), session.context.time()),
        dark,
      );
    }
    if (session.gases) {
      paintShapes(painter, drawGas(session.gases.view()), dark);
    }
    if (session.circuit) {
      paintShapes(painter, drawCircuit(session.circuit.view()), dark);
    }
    // what a hand drew lies above, as it does when nothing is played
    paintShapes(painter, vectorsOf(scene, unit), dark);
    // an open list lies above the others
    const isOpen = (id: string) =>
      (list?.scene === scene.id && list.control === id) ||
      (held?.scene === scene &&
        held.hand?.control === id &&
        held.hand.kind === "button");
    for (const [id, box] of [...scene.boxes].sort(
      ([a], [b]) => Number(isOpen(a)) - Number(isOpen(b)),
    )) {
      if (session.controls.get(id)!.kind === "field") {
        continue;
      }
      paintShapes(
        painter,
        layOut(session.controls.get(id)!, box, {
          ...session.nowOf(id),
          open: isOpen(id),
        }),
        dark,
      );
      if (session.isOrphan(id)) {
        // its panel says what is gone, and ties it to something else
        const [x, y] = [box.x + box.width, box.y];
        paintShapes(
          painter,
          [
            { kind: "circle", x, y, r: 10, fill: "#e03131", thick: 0 },
            {
              ...{ kind: "text", x, y, text: "!", size: 16 },
              ...{ align: "center", stroke: "#ffffff" },
            },
          ],
          false,
        );
      }
    }
  };

  const paint = (scene: Running, unit: number, toView: () => void) => {
    const own = frameOf(scene.id);
    if (!own || !context) {
      return;
    }
    const { theme, zoom, frameRendering } = api.getAppState();
    const dark = theme === "dark";
    context.save();
    toView();
    if (frameRendering.enabled && frameRendering.clip) {
      context.beginPath();
      context.rect(own.x, own.y, own.width, own.height);
      context.clip();
    }
    const [ox, oy] = scene.offset;
    const toScene = () => {
      toView();
      context.translate(ox, oy);
    };
    toScene();
    paintTrails(scene, zoom.value, dark);
    paintOn(context, scene, zoom.value, dark, toScene);
    context.restore();
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    let isAnySeen = false;
    const seconds = (now - before) / 1000;
    before = now;
    const { width, height, scrollX, scrollY, zoom, theme } = api.getAppState();
    const ratio = window.devicePixelRatio;
    const [wide, high] = [width * ratio, height * ratio].map(Math.round);
    if (canvas.width !== wide || canvas.height !== high) {
      canvas.width = wide;
      canvas.height = high;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    if (!context) {
      return;
    }
    const unit = zoom.value * ratio;
    const toView = () =>
      context.setTransform(unit, 0, 0, unit, scrollX * unit, scrollY * unit);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, wide, high);
    context.lineCap = "round";
    context.lineJoin = "round";
    for (const scene of running.values()) {
      const own = frameOf(scene.id);
      const asleep = !own || !isSeen(own);
      if (asleep !== scene.asleep) {
        scene.asleep = asleep;
        tell();
      }
      if (asleep) {
        continue;
      }
      isAnySeen = true;
      const { session } = scene;
      if (session.restarted()) {
        // another start: its way until now was that of the old one
        scene.trails.clear();
        scene.waits = !!held?.hand && held.scene === scene;
        tell();
      } else if (scene.waits && !held?.hand) {
        scene.waits = false;
      }
      if (scene.playing && !scene.waits) {
        if (scene.trial) {
          goOnWith(scene, scene.trial, seconds);
        } else {
          const was = session.player().time();
          session.advance(seconds * scene.definition.speed);
          const time = session.player().time();
          const { stages, loop } = scene.definition;
          if (time >= session.end) {
            if (loop) {
              session.reset();
            } else {
              setPlaying(scene, false);
            }
          } else if (
            session.timeline &&
            stages.some(({ at, waits }) => waits && at > was && at <= time)
          ) {
            setPlaying(scene, false);
          }
        }
        const { trails: leaving } = session.context;
        for (const {
          ids: [id],
          at,
        } of session.player().motion?.bodies ?? []) {
          if (leaving.has(id)) {
            const points = scene.trails.get(id) ?? [];
            scene.trails.set(id, points);
            points.push(at());
            if (points.length > TRAIL) {
              points.shift();
            }
          } else {
            scene.trails.delete(id);
          }
        }
      }
      const lost = lostOf(scene);
      if (lost !== scene.lost) {
        scene.lost = lost;
        tell();
      }
      const { taken } = scene;
      if (
        !scene.taking &&
        (theme !== taken.theme || wantedScale() > taken.scale * BLURRED)
      ) {
        scene.taking = true;
        takePictures(scene.elements, scene.order, session)
          .then((next) => {
            scene.taken = next;
          })
          .catch(() => {})
          .finally(() => {
            scene.taking = false;
          });
      }
      paint(scene, unit, toView);
      toView();
      paintChosen(scene, zoom.value);
    }
    if (!isAnySeen) {
      // until the view or the drawing changes there is nothing to paint
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  // ---- hands ----

  const pointOf = ({ clientX, clientY }: PointerEvent): XY => {
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    return [
      (clientX - offsetLeft) / zoom.value - scrollX,
      (clientY - offsetTop) / zoom.value - scrollY,
    ];
  };
  const inScene = ({ offset }: Running, [x, y]: XY): XY => [
    x - offset[0],
    y - offset[1],
  ];
  const lostOf = ({ session, area, reaches }: Running) =>
    (session.player().motion?.bodies ?? []).filter(
      ({ ids: [id], at }) =>
        reaches.has(id) && isLostFrom(area, at(), reaches.get(id)!),
    ).length;
  const setPlaying = (scene: Running, playing: boolean) => {
    scene.playing = playing;
    scene.begun ||= playing;
    tell();
  };
  const keep = ({ id, session }: Running) => {
    const values = session.values();
    if (Object.keys(values).length) {
      kept.set(id, values);
    } else {
      kept.delete(id);
    }
  };
  const goBack = (scene: Running) => {
    scene.session.reset();
    scene.trails.clear();
    scene.begun = false;
    setPlaying(scene, false);
  };
  const act = (scene: Running, actions: readonly Action[]) => {
    for (const action of actions) {
      switch (action) {
        case "play":
          setPlaying(scene, true);
          break;
        case "pause":
          setPlaying(scene, false);
          break;
        case "toggle":
          setPlaying(scene, !scene.playing);
          break;
        case "step":
          scene.session.tick();
          scene.begun = true;
          setPlaying(scene, false);
          break;
        case "reset":
          goBack(scene);
          break;
        case "defaults":
          scene.session.defaults();
          break;
      }
    }
  };
  /** What a hand did at a control. */
  const did = (scene: Running, control: string, { set, press, open }: Did) => {
    for (const [value, axis] of set ?? []) {
      scene.session.set(control, value, axis);
    }
    if (press) {
      act(scene, scene.session.press(control));
    }
    list = open ? { scene: scene.id, control } : null;
    keep(scene);
    tell();
  };

  /** those of its things that are there by now, in front first */
  const thingsAt = ({ session, elements }: Running, at: XY, miss: number) => {
    const places = session.places();
    return elements
      .filter(
        (element) =>
          !session.controls.has(element.id) &&
          !element.locked &&
          isAway(places.get(element.id), element) &&
          isOver(places.get(element.id), element, at, miss),
      )
      .map(({ id }) => id)
      .reverse();
  };
  /** something was drawn there that is elsewhere by now */
  const isLeft = ({ session, elements }: Running, at: XY) => {
    const places = session.places();
    return elements.some(
      (element) =>
        isAway(places.get(element.id), element) &&
        isOver(undefined, element, at, 0),
    );
  };
  const choose = (ids: readonly string[]) =>
    api.updateScene({
      appState: {
        selectedElementIds: Object.fromEntries(ids.map((id) => [id, true])),
        selectedGroupIds: {},
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  /** What is a body together, or else only that. */
  const wholeOf = ({ session }: Running, id: string) =>
    session.player().physics?.bodies.find(({ ids }) => ids.includes(id))
      ?.ids ?? [id];

  /** What of a scene is painted here, and where an eraser meets it. */
  const movingIn = (scene: Running) => {
    const { session, elements, offset } = scene;
    const { motion } = session.player();
    const places = session.places();
    const parts = new Set(motion?.parts.flatMap(({ ids }) => ids));
    const ids = new Set(
      elements
        .filter(
          (element) =>
            parts.has(element.id) || isAway(places.get(element.id), element),
        )
        .map(({ id }) => id),
    );
    const bent = new Map(
      motion?.parts.flatMap(({ ids: [id], path }) =>
        path ? [[id, path()] as const] : [],
      ),
    );
    const isMet = (element: ExcalidrawElement, at: XY, miss: number) => {
      const path = bent.get(element.id);
      return path
        ? isOver(undefined, drawnAlong(element, path, [0, 0]), at, miss)
        : isOver(places.get(element.id), element, at, miss);
    };
    const touched = (from: XY, to: XY, radius: number) => {
      const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const count = Math.max(1, Math.ceil(far / radius));
      const spots = Array.from(
        { length: count + 1 },
        (_, i): XY => [
          from[0] + ((to[0] - from[0]) * i) / count - offset[0],
          from[1] + ((to[1] - from[1]) * i) / count - offset[1],
        ],
      );
      return elements
        .filter(
          (element) =>
            ids.has(element.id) &&
            !element.locked &&
            !session.controls.has(element.id) &&
            spots.some((spot) => isMet(element, spot, radius)),
        )
        .flatMap(({ id }) => wholeOf(scene, id));
    };
    return { ids, touched };
  };
  const forget = tellMoving(() => {
    const all = [...running.values()]
      .filter(({ begun }) => begun)
      .map((scene) => movingIn(scene));
    return {
      ids: new Set(all.flatMap(({ ids }) => [...ids])),
      touched: (from, to, radius) =>
        all.flatMap((scene) => scene.touched(from, to, radius)),
    };
  });

  const unhear = hearPointersFirst({
    onDown: (event) => {
      if (
        !running.size ||
        !(event.target instanceof HTMLCanvasElement) ||
        !container.contains(event.target)
      ) {
        return;
      }
      if (held) {
        // another finger, while one has something
        keepEvent(event);
        return;
      }
      const { activeTool, zoom } = api.getAppState();
      if (
        // the erasers ask what moves: see movingIn
        isErasingPress(event) ||
        event.button !== 0 ||
        WRITING.includes(activeTool.type)
      ) {
        return;
      }
      const point = pointOf(event);
      const using = isInteractTool(activeTool);
      for (const scene of [...running.values()].reverse()) {
        const own = frameOf(scene.id);
        if (
          !own ||
          point[0] < own.x ||
          point[0] > own.x + own.width ||
          point[1] < own.y ||
          point[1] > own.y + own.height
        ) {
          continue;
        }
        if (scene.begun && ADDING.includes(activeTool.type)) {
          return;
        }
        if (!scene.begun && !using) {
          // it stands there for the values that were set: it is drawn again
          shut(scene.id);
          tell();
          return;
        }
        const at = inScene(scene, point);
        const hand = handOf(scene, list, at, MISS / zoom.value);
        const lever =
          !hand && scene.session.circuit?.switchAt(at, MISS / zoom.value);
        const wall =
          !hand && !lever && scene.session.gases?.wallAt(at, MISS / zoom.value);
        const valve =
          !hand &&
          !lever &&
          !wall &&
          scene.session.vessels?.valveAt(at, MISS / zoom.value);
        if (lever || wall || valve) {
          endTrial(scene, "person");
          keepEvent(event);
          list = null;
          if (lever) {
            scene.session.circuit!.flip(lever);
          } else if (wall) {
            scene.session.gases!.flip(wall);
          } else if (valve) {
            scene.session.vessels!.flip(valve);
          }
          scene.session.played();
          scene.begun = true;
          tell();
          return;
        }
        // the editor's own hand moves the canvas, whatever is under it
        const isPanning = activeTool.type === "hand" && !using;
        const unit =
          hand || isPanning
            ? null
            : scene.session.play.at(at, MISS / zoom.value);
        const body =
          hand || unit || isPanning
            ? null
            : scene.session.player().motion?.grab(at, MISS / zoom.value);
        list = null;
        if (hand || unit || typeof body === "number") {
          endTrial(scene, "person");
          keepEvent(event);
          held = {
            pointer: event.pointerId,
            scene,
            from: [event.clientX, event.clientY],
            moved: false,
            hand,
            unit: unit && { unit, dx: unit.dx, dy: unit.dy, at },
            body: typeof body === "number" ? body : null,
          };
          if (hand) {
            const first = hand.down?.(at);
            if (first) {
              did(scene, hand.control, first);
            }
          }
        } else if (scene.begun && CHOOSING.includes(activeTool.type)) {
          const [there] = thingsAt(scene, at, MISS / zoom.value / 2);
          if (there || isLeft(scene, at)) {
            keepEvent(event);
            choose(there ? wholeOf(scene, there) : []);
          }
        } else if (scene.begun && activeTool.type !== "hand") {
          // what the editor would find there is where it was at the start
          keepEvent(event);
        }
        return;
      }
    },
    onMove: (event) => {
      if (held?.pointer !== event.pointerId) {
        return;
      }
      keepEvent(event);
      const { scene, from, hand } = held;
      if (hand) {
        const next = hand.move?.(inScene(scene, pointOf(event)));
        if (next) {
          did(scene, hand.control, next);
        }
        return;
      }
      const { unit } = held;
      if (
        !held.moved &&
        Math.hypot(event.clientX - from[0], event.clientY - from[1]) > STILL
      ) {
        held.moved = true;
        // a body needs time to follow; what is put somewhere doesn't
        if (unit) {
          scene.begun = true;
          tell();
        } else if (!scene.playing) {
          setPlaying(scene, true);
        }
      }
      if (held.moved && unit) {
        const [x, y] = inScene(scene, pointOf(event));
        scene.session.play.move(
          unit.unit,
          unit.dx + x - unit.at[0],
          unit.dy + y - unit.at[1],
        );
        scene.session.played();
      } else if (held.moved) {
        scene.session.player().motion?.pull(inScene(scene, pointOf(event)));
      }
    },
    onUp: (event) => {
      if (held?.pointer === event.pointerId) {
        keepEvent(event);
        const { scene, hand, unit, body, moved } = held;
        held = null;
        if (hand) {
          const last =
            event.type === "pointercancel"
              ? null
              : hand.up?.(inScene(scene, pointOf(event)));
          if (last === "type") {
            askNumber(scene, hand.control);
          } else if (last) {
            did(scene, hand.control, last);
          }
        } else if (unit) {
          putDown(scene, unit, moved, event.type === "pointercancel");
        } else {
          scene.session.player().motion?.release();
          const { activeTool, zoom } = api.getAppState();
          if (!moved && CHOOSING.includes(activeTool.type)) {
            const at = inScene(scene, pointOf(event));
            const [there] = thingsAt(scene, at, MISS / zoom.value);
            const own = scene.session.player().physics?.bodies[body!]?.ids;
            const ids = own ?? (there ? wholeOf(scene, there) : []);
            choose(ids);
          }
        }
        // the drawing may have been changed meanwhile
        follow();
      }
    },
    onOther: (event) => {
      if (held) {
        keepEvent(event);
      }
    },
  });

  /** A number is written with the keyboard, where the control shows it. */
  const askNumber = (scene: Running, id: string) => {
    const box = scene.boxes.get(id)!;
    const { scrollX, scrollY, zoom } = api.getAppState();
    const input = document.createElement("input");
    input.className = "mms-scene-number";
    input.inputMode = "decimal";
    input.setAttribute("aria-label", scene.session.controls.get(id)!.label);
    input.value = String(scene.session.nowOf(id).value ?? "");
    const [ox, oy] = scene.offset;
    Object.assign(input.style, {
      left: `${(box.x + ox + scrollX) * zoom.value}px`,
      top: `${(box.y + oy + scrollY) * zoom.value}px`,
      width: `${box.width * zoom.value}px`,
      height: `${box.height * zoom.value}px`,
      fontSize: `${Math.max(16, 18 * zoom.value)}px`,
    });
    let done = false;
    const end = (isMeant: boolean) => {
      if (done) {
        return;
      }
      done = true;
      input.remove();
      // as people write it here, too: 9,81
      const value = Number(input.value.trim().replace(",", "."));
      if (isMeant && input.value.trim() && Number.isFinite(value)) {
        did(scene, id, { set: [[value]] });
      }
    };
    input.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Enter" || event.key === "Escape") {
        end(event.key === "Enter");
      }
    });
    input.addEventListener("blur", () => end(true));
    container.append(input);
    input.focus();
    input.select();
  };

  const putDown = (
    scene: Running,
    { unit, dx, dy }: { unit: Unit; dx: number; dy: number },
    moved: boolean,
    isCancelled: boolean,
  ) => {
    const { play, played } = scene.session;
    if (isCancelled) {
      play.move(unit, dx, dy);
    } else if (moved) {
      const dropped = { dx: unit.dx, dy: unit.dy };
      const how = play.drop(unit);
      const { scrollX, scrollY, zoom } = api.getAppState();
      const [ox, oy] = scene.offset;
      say(container, unit, how, how === "right" ? unit : dropped, {
        scrollX: scrollX + ox,
        scrollY: scrollY + oy,
        zoom: zoom.value,
      });
    } else {
      play.tap(unit);
      scene.begun = true;
    }
    played();
    tell();
  };

  // ---- what happens to the drawing meanwhile ----

  /** Its edges are elsewhere: true if it has to begin anew. */
  const resized = (scene: Running, own: ExcalidrawElement) => {
    const [x, y, width, height] = areaOf(own);
    const area = [
      x - scene.offset[0],
      y - scene.offset[1],
      ...[width, height],
    ] as unknown as Area;
    if (area.every((value, i) => Math.abs(value - scene.area[i]) < 0.5)) {
      return false;
    }
    scene.area = area;
    if (scene.definition.walls) {
      shut(scene.id);
    }
    return true;
  };
  const autoplayed = new Set<string>();
  let wasUsing = false;
  /** What is drawn into a scene while it plays is taken into it. */
  const takeIn = () => {
    if (isBusy()) {
      return;
    }
    for (const scene of running.values()) {
      if (!scene.begun || scene.trial) {
        continue;
      }
      const parts = partsOf(api.getSceneElements(), scene.id);
      const version = versionOf(parts);
      if (version !== scene.version && version !== scene.told) {
        scene.told = version;
        const told = toldToMove(scene.elements, parts);
        if (told.size) {
          api.updateScene({
            elements: api.getSceneElementsIncludingDeleted().map((element) =>
              told.has(element.id)
                ? newElementWith(element, {
                    customData: {
                      ...element.customData,
                      physics: {
                        ...element.customData?.physics,
                        behaves: told.get(element.id),
                      },
                    },
                  })
                : element,
            ),
            captureUpdate: CaptureUpdateAction.NEVER,
          });
        }
      }
      const all = api.getSceneElementsIncludingDeleted();
      const wanted = joining(all, scene.id, scene.known);
      if (wanted.size) {
        const { session, offset } = scene;
        const { physics } = session.player();
        const places = session.places();
        api.updateScene({
          elements: setParts(
            all.map((element) => {
              const own = wanted.has(element.id)
                ? attached(element, physics, places, offset)
                : null;
              if (own) {
                scene.drawn.set(element.id, own.path);
              }
              return own?.element ?? element;
            }),
            scene.id,
            (element) => isPart(element) || wanted.has(element.id),
          ),
          // to undo it is to undo the drawing
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      }
    }
  };
  const follow = () => {
    let changed = false;
    for (const scene of [...running.values()]) {
      const own = frameOf(scene.id);
      const elements = own ? partsOf(api.getSceneElements(), scene.id) : [];
      if (own) {
        const definition = readDefinition(own)!;
        if (JSON.stringify(definition) !== JSON.stringify(scene.definition)) {
          const { trails } = scene.definition;
          scene.definition = definition;
          changed = true;
          if (trails !== definition.trails && !definition.trails) {
            scene.trails.clear();
          }
          if (trails !== definition.trails) {
            scene.session.setTrails(definition.trails);
          }
        }
        if (scene.walled !== definition.walls) {
          // what has left already would stay behind the walls
          if (!scene.begun || scene.trial || scene.lost) {
            // it begins anew; its controls stay as they are
            shut(scene.id);
            changed = true;
            continue;
          }
          if (!isBusy() && held?.scene !== scene) {
            void renew(scene);
          }
        }
      }
      if (own && versionOf(elements) === scene.version) {
        changed = resized(scene, own) || changed;
        continue;
      }
      const moved = own ? movedBy(scene.elements, elements) : null;
      if (moved) {
        // with its frame: it goes on where it is now
        scene.offset = moved;
        scene.version = versionOf(elements);
        changed = resized(scene, own!) || changed;
      } else if (scene.begun && elements.length && !scene.trial) {
        if (!isBusy() && held?.scene !== scene) {
          void renew(scene);
        }
      } else {
        // another start: what was going on is no more
        shut(scene.id);
        kept.delete(scene.id);
        changed = true;
      }
    }
    const using = isInteractTool(api.getAppState().activeTool);
    if (using !== wasUsing) {
      wasUsing = using;
      changed = true;
      if (!using) {
        // what nobody has touched is only the drawing
        for (const scene of [...running.values()]) {
          if (!scene.begun && !kept.has(scene.id)) {
            shut(scene.id);
          }
        }
      }
    }
    for (const element of api.getSceneElements()) {
      if (!isScene(element) || running.has(element.id) || !isSeen(element)) {
        continue;
      }
      if (readDefinition(element)!.autoplay && !autoplayed.has(element.id)) {
        autoplayed.add(element.id);
        void play(element.id);
      } else if (using && !opening.has(element.id)) {
        void openForHands(element.id);
      }
    }
    if (changed) {
      tell();
    }
  };

  const lengths = new Map<string, { version: string; length: number }>();
  /** Known also before it is opened: its bar shows it. */
  const lengthOf = (id: string) => {
    const parts = partsOf(api.getSceneElements(), id);
    if (!parts.some(({ customData }) => customData?.animation)) {
      return 0;
    }
    const version = versionOf(parts);
    const known = lengths.get(id);
    if (known?.version === version) {
      return known.length;
    }
    const length = createTimeline(parts)?.end ?? 0;
    lengths.set(id, { version, length });
    return length;
  };

  const infoOf = (element: ExcalidrawElement): SceneInfo => {
    const scene = running.get(element.id);
    return {
      id: element.id,
      name: ("name" in element && element.name) || "",
      status: !scene?.begun ? "ready" : scene.playing ? "playing" : "paused",
      asleep: !!scene?.playing && scene.asleep,
      lost: scene?.begun ? scene.lost : 0,
      time: scene?.session.player().time() ?? 0,
      changed: kept.has(element.id),
      trial: scene?.trial
        ? { title: scene.trial.title, share: scene.trial.shown / 20 }
        : null,
      parts: partsOf(api.getSceneElements(), element.id).length,
      definition: readDefinition(element)!,
      length: lengthOf(element.id),
    };
  };

  const play = async (id: string) => {
    const scene = await openToPlay(id);
    if (scene) {
      if (scene.session.player().time() >= scene.session.end) {
        // it is over: once more
        scene.session.reset();
      }
      setPlaying(scene, true);
    }
    return !!scene;
  };

  /** how much of the screen a scene takes, and whether all of it is there */
  const seenOf = ({ x, y, width, height }: ExcalidrawElement) => {
    const { scrollX, scrollY, zoom, ...state } = api.getAppState();
    const [left, top] = [
      (x + scrollX) * zoom.value,
      (y + scrollY) * zoom.value,
    ];
    const [right, bottom] = [
      left + width * zoom.value,
      top + height * zoom.value,
    ];
    const wide = Math.min(right, state.width) - Math.max(left, 0);
    const high = Math.min(bottom, state.height) - Math.max(top, 0);
    return {
      share:
        (Math.max(0, wide) * Math.max(0, high)) / (state.width * state.height),
      whole:
        left >= 0 &&
        top >= toolsHigh() &&
        right <= state.width &&
        bottom <= state.height,
    };
  };

  container.append(canvas);
  const unwatch = [
    api.onChange(() => {
      takeIn();
      follow();
      wake();
      const { frameToHighlight, activeTool, cursorButton } = api.getAppState();
      if (
        frameToHighlight &&
        activeTool.type === "selection" &&
        cursorButton === "up" &&
        !isBusy()
      ) {
        // the editor forgets it with the next move, which a finger never makes
        api.updateScene({ appState: { frameToHighlight: null } });
      }
    }),
    api.onScrollChange(wake),
  ];
  follow();

  return {
    list: () => api.getSceneElements().filter(isScene).map(infoOf),
    info: (id) => {
      const own = frameOf(id);
      return own && infoOf(own);
    },
    play,
    pause: (id) => {
      const scene = running.get(id);
      if (scene) {
        setPlaying(scene, false);
      }
    },
    step: async (id, count = 1) => {
      const scene = await openToPlay(id);
      if (!scene) {
        return false;
      }
      for (let i = 0; i < count; i++) {
        scene.session.tick();
      }
      scene.begun = true;
      setPlaying(scene, false);
      return true;
    },
    reset: (id) => {
      const scene = running.get(id);
      if (scene && kept.has(id)) {
        // the document doesn't show what the controls were set to
        goBack(scene);
      } else {
        shut(id);
      }
      autoplayed.add(id);
      follow();
      tell();
    },
    beginHere: (id) => {
      const scene = running.get(id);
      if (!scene?.begun) {
        return;
      }
      const { offset, session } = scene;
      const { parts, motion, places } = session.player();
      const matrices = places();
      const now = new Map(
        parts.flatMap(({ ids }, i) => ids.map((one) => [one, matrices[i]])),
      );
      const ropes = new Map(
        (motion?.parts ?? []).flatMap(({ ids, path }) =>
          path ? ids.map((one) => [one, path()] as const) : [],
        ),
      );
      const own = new Set(scene.elements.map((element) => element.id));
      api.updateScene({
        elements: api.getSceneElementsIncludingDeleted().map((element) => {
          if (!own.has(element.id) || element.isDeleted) {
            return element;
          }
          const path = ropes.get(element.id);
          const matrix = now.get(element.id);
          return path && "points" in element
            ? drawnAlong(element, path, offset)
            : matrix &&
              isAway(matrix, {
                ...element,
                x: element.x - offset[0],
                y: element.y - offset[1],
              })
            ? drawnAt(element, matrix, offset)
            : element;
        }),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      shut(id);
      autoplayed.add(id);
      follow();
      tell();
    },
    seek: async (id, time, plays = false) => {
      const scene = await openToPlay(id);
      if (scene && !scene.trial) {
        scene.session.seek(time);
        scene.trails.clear();
        scene.begun = true;
        setPlaying(scene, plays);
      }
    },
    timeOf: (id) => running.get(id)?.session.player().time() ?? 0,
    state: (id) => running.get(id)?.session.state() ?? null,
    open: async (id) => (await openToPlay(id))?.session ?? null,
    setControl: async (id, control, value, axis) => {
      const scene = await openToPlay(id);
      if (!scene?.session.controls.has(control)) {
        return false;
      }
      did(scene, control, { set: [[value, axis]] });
      return true;
    },
    press: async (id, control) => {
      const scene = await openToPlay(id);
      if (!scene?.session.controls.has(control)) {
        return false;
      }
      did(scene, control, { press: true });
      return true;
    },
    defaults: (id) => {
      const scene = running.get(id);
      kept.delete(id);
      scene?.session.defaults();
      follow();
      tell();
    },
    picture: async (id, size) => {
      const own = frameOf(id);
      if (!own) {
        throw new Error("There is no such scene.");
      }
      // what was set at its controls counts, also when it isn't on the screen
      const scene =
        running.get(id) ?? (kept.has(id) ? await openToPlay(id) : undefined);
      const scale = size / Math.max(own.width, own.height);
      const image = document.createElement("canvas");
      image.width = Math.round(own.width * scale);
      image.height = Math.round(own.height * scale);
      const painter = image.getContext("2d")!;
      const { theme, viewBackgroundColor } = api.getAppState();
      painter.fillStyle =
        theme === "dark"
          ? applyDarkModeFilter(viewBackgroundColor)
          : viewBackgroundColor;
      painter.fillRect(0, 0, image.width, image.height);
      const toFrame = () =>
        painter.setTransform(
          scale,
          0,
          0,
          scale,
          -own.x * scale,
          -own.y * scale,
        );
      const moving = new Set([
        ...(scene?.order.flat() ?? []),
        ...(scene?.session.drawnControls ?? []),
      ]);
      const children = childrenOf(api.getSceneElements(), id);
      const pages = children.filter(isHtml);
      const still = children.filter(
        (element) => !moving.has(element.id) && !isHtml(element),
      );
      const titleOf = ({ customData }: ExcalidrawElement) =>
        String(customData?.simulation?.title ?? "HTML").slice(0, 60);
      const put = ({ canvas: picture, x, y, width, height }: Picture) =>
        painter.drawImage(picture, x, y, width, height);
      if (still.length) {
        const picture = await takePicture(
          api,
          still as NonDeletedExcalidrawElement[],
          theme,
          scale,
        );
        toFrame();
        put(picture);
      }
      toFrame();
      if (!scene) {
        const things = thingsOfLight(children);
        paintLight(painter, things, trace(things), scale, theme === "dark");
      }
      paintShapes(
        painter,
        pages.flatMap((page): Shape[] => [
          {
            kind: "box",
            x: page.x,
            y: page.y,
            width: page.width,
            height: page.height,
            stroke: "#868e96",
            thick: 2,
          },
          {
            kind: "text",
            x: page.x + page.width / 2,
            y: page.y + page.height / 2,
            text: `HTML: ${titleOf(page)}`,
            size: 20,
            align: "center",
            stroke: "#868e96",
          },
        ]),
        theme === "dark",
      );
      if (scene) {
        paintOn(painter, scene, scale, theme === "dark", () => {
          toFrame();
          painter.translate(...scene.offset);
        });
      }
      return {
        picture: image.toDataURL("image/png"),
        coverage: !pages.length
          ? "full"
          : still.length || moving.size
          ? "partial"
          : "placeholder",
        unseen: pages.map((page) => ({ id: page.id, title: titleOf(page) })),
      };
    },
    test: async (id, { task, ...options }) => {
      const before = kept.get(id);
      if (running.get(id)?.trial) {
        return false;
      }
      // as the document has it, like a test that nobody sees
      kept.delete(id);
      shut(id);
      const [scene, { createMeter }] = await Promise.all([
        openToPlay(id),
        import("./measure"),
      ]);
      if (!scene || scene.trial || !running.has(id)) {
        return false;
      }
      scene.trial = {
        ...options,
        meter: createMeter(scene.session, scene.elements, task),
        ...{ steps: task.steps, before, carry: 0, shown: 0 },
      };
      setPlaying(scene, true);
      return true;
    },
    tested: (id) => {
      const trial = running.get(id)?.trial;
      return trial
        ? {
            steps: trial.meter.ticks(),
            of: trial.steps,
            seconds: trial.meter.ticks() * trial.meter.tick,
          }
        : null;
    },
    stopTest: (id, by) => {
      const scene = running.get(id);
      if (scene) {
        endTrial(scene, by);
      }
    },
    seen: (id) => {
      const own = frameOf(id);
      return own ? seenOf(own).share : 0;
    },
    focus: (id) => {
      const own = frameOf(id);
      const { newElement, editingTextElement, ...state } = api.getAppState();
      if (!own || held || newElement || editingTextElement) {
        return false;
      }
      if (!seenOf(own).whole) {
        const tools = toolsHigh();
        const room = state.height - tools - HIGH;
        const zoom = Math.max(
          0.1,
          Math.min(
            state.zoom.value,
            (0.95 * state.width) / own.width,
            (0.9 * room) / own.height,
          ),
        );
        api.updateScene({
          appState: {
            zoom: { value: zoom } as typeof state.zoom,
            scrollX: state.width / 2 / zoom - own.x - own.width / 2,
            scrollY: (tools + HIGH + room / 2) / zoom - own.y - own.height / 2,
          },
        });
      }
      return true;
    },
    watch: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close: () => {
      closed = true;
      cancelAnimationFrame(frame);
      unwatch.forEach((stop) => stop());
      unhear();
      forget();
      listeners.clear();
      running.clear();
      overrideRender(api, "scenes", null);
      canvas.remove();
    },
  };
};
