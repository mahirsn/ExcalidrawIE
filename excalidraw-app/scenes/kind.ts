/**
 * What makes a scene go: laws of motion that are reckoned, steps of an
 * animation, an exercise for hands, formulas that only move or draw something, or a page of HTML that
 * nothing here knows the inside of. Whoever tests a scene has to know that:
 * a formula that draws a wave is no proof that waves are simulated.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readBehavior } from "../behaviors/model";
import { readCircuit } from "../circuits/model";
import { readGas } from "../gas/model";
import { inWarmth } from "../heat/model";
import { inLight } from "../optics/model";
import { joinedIn } from "../vessels/model";
import { solutesOf } from "../matter/solutions";
import { readRules } from "../physics/rules";
import { readWave } from "../waves/model";

import { animatedOf, controlsOf, physicsOfThings, thingsOf } from "./things";

export const MECHANISMS = [
  "native_physics",
  "native_animation",
  "native_optics",
  "native_waves",
  "native_circuit",
  "native_gas",
  "native_vessels",
  "native_heat",
  "native_solution",
  "interactive_exercise",
  "analytical_visualization",
  "html_simulation",
  "hybrid_simulation",
  "drawing",
] as const;

export type Mechanism = {
  kind: typeof MECHANISMS[number];
  /** what moves by the laws of motion */
  bodies: string[];
  /** those that do so only because of their shape: nobody said it */
  automatic: string[];
  /** pages of HTML, which only a person sees run */
  html: string[];
  /** what moves by the steps somebody gave it */
  animated: string[];
  /** what light comes from, and what it meets */
  optics: string[];
  /** tanks of water, and what sends waves, stops or measures them there */
  waves: string[];
  /** the parts of a circuit; wires are the lines between them */
  circuit: string[];
  /** boxes, gases, walls and meters */
  gas: string[];
  /** bodies, heaters, what conducts, and thermometers */
  heat: string[];
  /** what gases go to and from by pipes */
  vessels: string[];
  /** what a liquid of it can take */
  solutes: string[];
  /** what can be dragged or tapped */
  exercise: string[];
  controls: number;
};

export const isHtml = ({ type, customData }: ExcalidrawElement) =>
  type === "embeddable" && customData?.simulation?.kind === "simulation";

/** Of the parts of a scene. */
export const mechanismOf = (parts: readonly ExcalidrawElement[]): Mechanism => {
  const things = thingsOf(parts);
  const byId = new Map(things.map((element) => [element.id, element]));
  const physics = physicsOfThings(things);
  // a rope hangs and falls also where nothing is on it
  const isRope = !!physics?.links.some(({ type }) => type === "rope");
  const bodies = (physics?.bodies ?? []).map(({ ids: [id] }) => id);
  const animated = [...animatedOf(things)];
  const optics = inLight(things).map(({ id }) => id);
  const waves = things
    .filter((element) => readWave(element))
    .map(({ id }) => id);
  const gas = things.filter((element) => readGas(element)).map(({ id }) => id);
  const vessels = joinedIn(things).vessels.map(({ element }) => element.id);
  const heat = inWarmth(things).map(({ id }) => id);
  const solutes = solutesOf(things).map(({ id }) => id);
  const circuit = things
    .filter((element) => readCircuit(element))
    .map(({ id }) => id);
  const html = parts.filter(isHtml).map(({ id }) => id);
  const exercise = things
    .filter((element) => readBehavior(element))
    .map(({ id }) => id);
  const controls = [...controlsOf(parts).values()];
  const found = [
    (bodies.length || isRope) && "native_physics",
    animated.length && "native_animation",
    optics.length && "native_optics",
    waves.length && "native_waves",
    circuit.length && "native_circuit",
    gas.length && "native_gas",
    vessels.length && "native_vessels",
    heat.length && "native_heat",
    solutes.length && "native_solution",
    exercise.length && "interactive_exercise",
    html.length && "html_simulation",
  ].filter((kind): kind is Mechanism["kind"] => !!kind);
  return {
    kind:
      found.length > 1
        ? "hybrid_simulation"
        : found[0] ??
          (controls.some(
            ({ formula, rate, bindings }) =>
              formula || rate || bindings.length > 0,
          )
            ? "analytical_visualization"
            : "drawing"),
    bodies,
    automatic: bodies.filter(
      (id) => !Object.keys(readRules(byId.get(id)!)).length,
    ),
    html,
    animated,
    optics,
    waves,
    circuit,
    gas,
    vessels,
    heat,
    solutes,
    exercise,
    controls: controls.length,
  };
};
