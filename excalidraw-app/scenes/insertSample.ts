/** Puts a sample where there is room for it, as one step to undo. */
import {
  getCommonBounds,
  newArrowElement,
  newElement,
  newFrameElement,
  newLinearElement,
  newTextElement,
} from "@excalidraw/element";
import { CaptureUpdateAction, FONT_FAMILY } from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { appJotaiStore } from "../app-jotai";
import { pageSettingsAtom } from "../pages/state";
import {
  isInteractTool,
  toggleInteractTool,
} from "../simulations/interactTool";

import { renamedPlaces } from "./controls";
import { CORNERS, drawControls } from "./look";
import { newDefinition } from "./model";
import { freePlace, HIGH, TOOLS } from "./place";
import { IN_ENGLISH } from "./samplesInEnglish";

import type { Sample, SampleThing } from "./samples";

const elementOf = (
  { type, angle = 0, stroke, fill, thick, ...thing }: SampleThing,
  [dx, dy]: readonly [number, number],
  frameId: string,
): ExcalidrawElement => {
  const shared = {
    x: thing.x + dx,
    y: thing.y + dy,
    angle: ((angle * Math.PI) / 180) as any,
    frameId,
    roughness: 0,
    strokeColor: stroke ?? "#1e1e1e",
    backgroundColor: fill ?? "transparent",
    fillStyle: "solid" as const,
    strokeWidth: thick ?? 2,
    roundness: null,
    strokeStyle: thing.dashed ? ("dashed" as const) : ("solid" as const),
  };
  if (type === "text") {
    return newTextElement({
      ...shared,
      text: thing.text ?? "",
      fontSize: thing.size ?? 16,
      fontFamily: FONT_FAMILY.Nunito,
    });
  }
  if (type === "line" || type === "arrow") {
    const points = thing.points ?? [];
    const xs = points.map((point) => point[0]);
    const ys = points.map((point) => point[1]);
    const path = {
      ...shared,
      points: points as any,
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    };
    return type === "arrow"
      ? newArrowElement({ ...path, type, endArrowhead: "arrow" })
      : newLinearElement({ ...path, type });
  }
  return newElement({
    ...shared,
    type,
    width: thing.width ?? 0,
    height: thing.height ?? 0,
    ...(thing.control && {
      groupIds: [Math.random().toString(36).slice(2, 12)],
      roundness: CORNERS,
    }),
  });
};

/** px at the bottom that the buttons take, to the left and to the right */
const BUTTONS = [204, 104] as const;
const EDGE = 16;

/** Between the buttons at the bottom, if it isn't smaller for that. */
const besideButtons = (
  width: number,
  height: number,
  screen: { width: number; height: number },
) => {
  const room = screen.height - TOOLS - HIGH - 4 - EDGE;
  const zoom = Math.min(1, room / height);
  const [left, right] = BUTTONS;
  return zoom * width <= screen.width - left - right ? { left, right } : {};
};

const inEnglish = (sample: Sample): Sample => {
  const say = (text: string) => IN_ENGLISH[text] ?? text;
  return {
    ...sample,
    things: sample.things.map((thing) => ({
      ...thing,
      ...(thing.text && { text: say(thing.text) }),
      ...(thing.control?.label && {
        control: { ...thing.control, label: say(thing.control.label) },
      }),
    })),
    stages: sample.stages?.map((stage) => ({
      ...stage,
      name: say(stage.name),
    })),
  };
};

/** Returns the id of the scene. */
export const insertSample = (
  api: ExcalidrawImperativeAPI,
  sample: Sample,
  isTurkish = true,
) => {
  const {
    name,
    width,
    height,
    things,
    stages = [],
    scene,
  } = isTurkish ? sample : inEnglish(sample);
  const { scrollX, scrollY, zoom, ...state } = api.getAppState();
  const [x, y] = freePlace(
    [
      Math.round(state.width / 2 / zoom.value - scrollX - width / 2),
      Math.round(state.height / 2 / zoom.value - scrollY - height / 2),
    ],
    width,
    height,
    api.getSceneElements().map((element) => getCommonBounds([element])),
    appJotaiStore.get(pageSettingsAtom).enabled,
  );
  const frame = newFrameElement({
    ...{ x, y, width, height },
    name: name[isTurkish ? "tr" : "en"],
  });
  const made = things.map((thing) => elementOf(thing, [x, y], frame.id));
  const names = new Map(things.map(({ id }, i) => [id, made[i].id]));
  const elements = made.map((element, i) => {
    const {
      physics,
      control,
      behavior,
      animation,
      optics,
      wave,
      circuit,
      gas,
      group,
    } = things[i];
    return {
      ...element,
      ...(group && { groupIds: [`${frame.id}-${group}`] }),
      customData: {
        scenePart: element.id,
        ...(physics && { physics }),
        ...(optics && { optics }),
        ...(wave && { wave }),
        ...(circuit && { circuit }),
        ...(gas && { gas }),
        ...(animation?.length && {
          animation: animation.map((step) => ({
            ...step,
            ...Object.fromEntries(
              ["to", "along", "hold"]
                .filter((key) => typeof step[key] === "string")
                .map((key) => [key, names.get(step[key] as string)]),
            ),
          })),
        }),
        ...(behavior && {
          behavior: {
            ...behavior,
            ...(typeof behavior.target === "string" && {
              target: names.get(behavior.target),
            }),
          },
        }),
        ...(control && { control: renamedPlaces(control, names) }),
      },
    } as ExcalidrawElement;
  });
  const own = {
    ...frame,
    customData: { scene: { ...newDefinition(frame.id), ...scene, stages } },
  } as ExcalidrawElement;
  api.updateScene({
    elements: [
      ...api.getSceneElementsIncludingDeleted(),
      ...(drawControls(elements) ?? elements),
      own,
    ],
    appState: { selectedElementIds: {}, selectedGroupIds: {} },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  api.setViewport({
    target: [x, y, x + width, y + height],
    fit: "scale-down",
    // the bar of the scene lies above its frame
    offsets: {
      ...{ ui: true, top: TOOLS + HIGH + 4 },
      ...besideButtons(width, height, state),
    },
  });
  // it was asked for to be used: it is ready for hands
  if (!isInteractTool(api.getAppState().activeTool)) {
    toggleInteractTool(api);
  }
  return frame.id;
};
