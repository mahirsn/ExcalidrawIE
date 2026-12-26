/** Which parts of a scene are controls, and which are what moves and stays. */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readAnimation } from "../animation/model";
import { readBehavior } from "../behaviors/model";
import { readCircuit } from "../circuits/model";
import { readGas } from "../gas/model";
import { ownHeat } from "../heat/model";
import { ownOptics } from "../optics/model";
import { solutesOf } from "../matter/solutions";
import { joinedIn } from "../vessels/model";
import { readWave } from "../waves/model";
import { unitsOf } from "../behaviors/play";
import { isWire, metalsOf } from "../circuits/scene";
import { readRules } from "../physics/rules";
import { findScene } from "../physics/scene";

import { readControl } from "./controls";

const isControlShape = ({ customData }: ExcalidrawElement) =>
  customData?.controlShape === true;
/**
 * A thing that nothing touches and that doesn't fall is only drawn, unless it
 * acts from afar.
 */
const isOnlyDrawn = (element: ExcalidrawElement) => {
  const { behaves, collides, pulls, charge, magnet, current } =
    readRules(element);
  return (
    collides === false &&
    !(pulls || charge || magnet || current) &&
    (behaves === "stays" ||
      (!behaves && (element.type === "line" || element.type === "arrow")))
  );
};

export const controlsOf = (elements: readonly ExcalidrawElement[]) =>
  new Map(
    elements.flatMap((element) => {
      const control = readControl(element.customData);
      return control ? [[element.id, control] as const] : [];
    }),
  );
/** Light, waves, a gas or a current meet it: no body, unless somebody says so. */
const isForWaves = (element: ExcalidrawElement) =>
  !!(
    ownOptics(element) ||
    readWave(element) ||
    readCircuit(element) ||
    readGas(element) ||
    ownHeat(element)
  );

/** Somebody said how it moves, or what it is made of. */
const isBodily = ({ customData }: ExcalidrawElement) =>
  !!(customData?.physics || customData?.matter);

/** The parts of a scene that aren't controls. */
export const thingsOf = (elements: readonly ExcalidrawElement[]) =>
  elements.filter(
    (element) =>
      !isControlShape(element) &&
      !readControl(element.customData) &&
      // what somebody wrote in the box of a control
      !(
        element.type === "text" &&
        element.containerId &&
        elements.some(
          ({ id, customData }) =>
            id === element.containerId && readControl(customData),
        )
      ),
  );
/** Those that move by steps of their own, with all that goes along. */
export const animatedOf = (things: readonly ExcalidrawElement[]) => {
  if (!things.some(({ customData }) => customData?.animation)) {
    return new Set<string>();
  }
  return new Set(
    [...unitsOf(things).members.values()]
      .filter((unit) => unit.some((element) => readAnimation(element).length))
      .flatMap((unit) => unit.map(({ id }) => id)),
  );
};
export const physicsOfThings = (things: readonly ExcalidrawElement[]) => {
  const animated = animatedOf(things);
  // a vessel with pipes stands, unless somebody says how it moves
  const { vessels, pipes } = joinedIn(things);
  const joined = new Set(
    [...vessels, ...pipes]
      .map(({ element }) => element)
      .filter(({ customData }) => !customData?.physics),
  );
  if (
    (animated.size ||
      joined.size ||
      things.some((element) => readBehavior(element) || isForWaves(element))) &&
    !things.some(isBodily)
  ) {
    // an exercise, an animation, light: its circles are drawn, and don't fall
    return null;
  }
  const hasCircuit = things.some((element) => readCircuit(element));
  // a heap that dissolves is no block
  const grains = new Set(solutesOf(things));
  const falling = things.filter(
    (element) =>
      !grains.has(element) &&
      !joined.has(element) &&
      // a floor beside a circuit has to say that it is none of its wires
      !(hasCircuit && isWire(element)) &&
      !isOnlyDrawn(element) &&
      !animated.has(element.id) &&
      // a lens is a body only if somebody says so
      (isBodily(element) || !isForWaves(element)),
  );
  // what was put between the parts of a circuit is held by them, unless
  // somebody says how it moves
  const metals = hasCircuit ? metalsOf(things) : new Set<string>();
  const bodies = falling.map((element) =>
    metals.has(element.id) && !readRules(element).behaves
      ? {
          ...element,
          customData: {
            ...element.customData,
            physics: { ...element.customData?.physics, behaves: "stays" },
          },
        }
      : element,
  );
  return findScene(
    bodies,
    Object.fromEntries(falling.map(({ id }) => [id, true])),
    falling.length + 1,
  );
};

/** a scene may have as many parts */
const MOST_PARTS = 1000;
export const physicsOf = (parts: readonly ExcalidrawElement[]) =>
  parts.length > MOST_PARTS ? null : physicsOfThings(thingsOf(parts));
