/** Makes scenes of drawings, and drawings of scenes: each is one step to undo. */
import { addElementsToFrame, newFrameElement } from "@excalidraw/element";
import {
  CaptureUpdateAction,
  getCommonBounds,
  newElementWith,
} from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { readAnimation } from "../animation/model";
import { readBehavior } from "../behaviors/model";
import { ownOptics } from "../optics/model";
import { areStacked } from "../physics/scene";
import { readCircuit } from "../circuits/model";
import { readGas } from "../gas/model";
import { ownHeat } from "../heat/model";
import { readVessel } from "../vessels/model";
import { amountOf, readWave } from "../waves/model";

import { readControl } from "./controls";
import {
  childrenOf,
  define,
  detach,
  isPart,
  isScene,
  partsOf,
  readDefinition,
  setParts,
} from "./model";

import { physicsOf } from "./things";

import type { Definition } from "./model";

type Elements = readonly ExcalidrawElement[];
type Selection = Readonly<Record<string, boolean>>;

/** between what was chosen and the frame around it, in units of the drawing */
const ROOM = 40;

/** What would become a scene: the children of a frame, or what is chosen. */
const chosenOf = (elements: Elements, selected: Selection) => {
  const chosen = elements.filter(
    ({ id, isDeleted }) => selected[id] && !isDeleted,
  );
  const scenes = new Set(elements.filter(isScene).map(({ id }) => id));
  // a scene that was deleted leaves parts of nothing
  const isTaken = (element: ExcalidrawElement) =>
    isPart(element) && scenes.has(element.frameId ?? "");
  if (chosen.some((element) => isTaken(element) || readDefinition(element))) {
    return null;
  }
  const frames = chosen.filter(({ type }) => type === "frame");
  if (frames.length) {
    return frames.length === 1 && chosen.length === 1
      ? { frame: frames[0].id, parts: childrenOf(elements, frames[0].id) }
      : null;
  }
  // texts go with the shapes they are in
  const parts = elements.filter(
    (element) =>
      !element.isDeleted &&
      (selected[element.id] ||
        (element.type === "text" &&
          !!element.containerId &&
          selected[element.containerId])),
  );
  const [frame] = parts.map(({ frameId }) => frameId);
  return {
    // things of one frame stay in it
    frame:
      frame && parts.every(({ frameId }) => frameId === frame) ? frame : null,
    parts,
  };
};

export const canConvert = (elements: Elements, selected: Selection) => {
  const chosen = chosenOf(elements, selected);
  // one shape alone, or an ordinary frame, is not meant as one
  const physics =
    chosen && chosen.parts.length > 1 ? physicsOf(chosen.parts) : null;
  return (
    (!!physics?.bodies.length &&
      physics.links.length +
        physics.grounds.length +
        (physics.fluids?.length ?? 0) +
        (physics.fields?.length ?? 0) +
        (physics.pins?.length ?? 0) >
        0) ||
    // which of them holds the other can be said once it is a scene
    (!!physics && areStacked(physics.bodies)) ||
    // nothing has to fall: things to put in their places are one, too
    !!chosen?.parts.some(
      (part) =>
        (chosen.parts.length > 1 && part.customData?.matter) ||
        readBehavior(part) ||
        readControl(part.customData) ||
        ownOptics(part) ||
        readWave(part) ||
        readCircuit(part) ||
        readGas(part) ||
        readVessel(part) ||
        ownHeat(part) ||
        readAnimation(part).length > 0,
    )
  );
};

/** Returns the id of the scene. */
export const convertToScene = (
  api: ExcalidrawImperativeAPI,
  selected: Selection,
  name: string,
): string | null => {
  let elements: Elements = api.getSceneElementsIncludingDeleted();
  const chosen = chosenOf(elements, selected);
  if (!chosen?.parts.length) {
    return null;
  }
  const ids = new Set(chosen.parts.map(({ id }) => id));
  let { frame } = chosen;
  if (!frame) {
    const bounds = getCommonBounds(chosen.parts);
    // a string swings farther than it was drawn
    const swings = chosen.parts.map((part) => {
      const wave = readWave(part);
      return wave?.is === "string" ? 2.5 * amountOf(wave, "swing") : 0;
    });
    const [x1, x2] = [bounds[0], bounds[2]];
    const [y1, y2] = [
      bounds[1] - Math.max(...swings),
      bounds[3] + Math.max(...swings),
    ];
    const own = newFrameElement({
      x: x1 - ROOM,
      y: y1 - ROOM,
      width: x2 - x1 + 2 * ROOM,
      height: y2 - y1 + 2 * ROOM,
      name,
    });
    frame = own.id;
    // it changes them: those of the editor are not to change unnoticed
    const copies = elements.map((element) =>
      ids.has(element.id)
        ? newElementWith(element, { frameId: null }, true)
        : element,
    );
    elements = addElementsToFrame(
      [...copies, own],
      copies.filter(({ id }) => ids.has(id)),
      own,
    );
  }
  api.updateScene({
    elements: setParts(define(elements, frame, {}), frame, ({ id }) =>
      ids.has(id),
    ),
    appState: { selectedElementIds: {}, selectedGroupIds: {} },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  return frame;
};

export const detachScene = (api: ExcalidrawImperativeAPI, frame: string) =>
  api.updateScene({
    elements: detach(api.getSceneElementsIncludingDeleted(), frame),
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

export const changeScene = (
  api: ExcalidrawImperativeAPI,
  frame: string,
  changes: Partial<Definition>,
) =>
  api.updateScene({
    elements: define(api.getSceneElementsIncludingDeleted(), frame, changes),
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

/** what a note has to be given to be more than one */
const DATA = [
  ...["matter", "physics", "circuit", "optics", "wave", "gas", "heat"],
  ...["vessel", "behavior", "animation"],
];
const SHAPES = ["rectangle", "diamond", "ellipse", "line", "arrow"];

/**
 * What was drawn in a scene while it plays and is meant to take part in it:
 * shapes are, and what was given a matter or a rule. What is written with the
 * pen or as a text stays a note.
 */
export const joining = (
  elements: Elements,
  frame: string,
  /** notes that were there before */
  known: ReadonlySet<string>,
) => {
  const all = childrenOf(elements, frame);
  const isNew = (element: ExcalidrawElement): boolean =>
    !isPart(element) &&
    (DATA.some((key) => element.customData?.[key]) ||
      (!known.has(element.id) && SHAPES.includes(element.type)));
  const taken = new Set(
    all.filter((one) => isPart(one) || isNew(one)).map(({ id }) => id),
  );
  return new Set(
    all
      .filter(
        (element) =>
          isNew(element) ||
          // the text somebody wrote in one of them
          (!isPart(element) &&
            element.type === "text" &&
            taken.has(element.containerId ?? "")),
      )
      .map(({ id }) => id),
  );
};

// ---- another start ----

export type Edit = {
  frame: string;
  /** the frame and what was in it, as it was */
  before: ReadonlyMap<string, ExcalidrawElement>;
};

export const beginEdit = (
  api: ExcalidrawImperativeAPI,
  frame: string,
): Edit => ({
  frame,
  before: new Map(
    [
      // it grows for what is put into it
      ...api.getSceneElements().filter(({ id }) => id === frame),
      ...childrenOf(api.getSceneElements(), frame),
    ].map((element) => [
      element.id,
      // the editor changes its own in place
      structuredClone(element),
    ]),
  ),
});

/** What was drawn meanwhile is part of the scene; older notes are not. */
export const saveEdit = (
  api: ExcalidrawImperativeAPI,
  { frame, before }: Edit,
) => {
  const elements = api.getSceneElementsIncludingDeleted();
  const next = setParts(
    elements,
    frame,
    (element) =>
      isPart(element) ||
      !before.has(element.id) ||
      // the text somebody wrote in a part
      (element.type === "text" &&
        !!element.containerId &&
        partsOf(elements, frame).some(({ id }) => id === element.containerId)),
  );
  if (next.some((element, i) => element !== elements[i])) {
    api.updateScene({
      elements: next,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  }
};

export const cancelEdit = (
  api: ExcalidrawImperativeAPI,
  { frame, before }: Edit,
) =>
  api.updateScene({
    elements: api.getSceneElementsIncludingDeleted().map((element) => {
      const old = before.get(element.id);
      if (old) {
        const { version, versionNonce, updated, index, ...values } = old;
        // data that wasn't there then is not to stay
        return newElementWith(element, { customData: {}, ...values } as any);
      }
      return element.frameId === frame && !element.isDeleted
        ? newElementWith(element, { isDeleted: true })
        : element;
    }),
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
