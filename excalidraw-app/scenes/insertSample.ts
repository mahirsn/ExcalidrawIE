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

import { PAGE_GAP } from "../pages/layout";
import { pageAt } from "../pages/pageAt";
import { readRecord } from "../pages/record";
import {
  isInteractTool,
  toggleInteractTool,
} from "../simulations/interactTool";

import { renamedPlaces } from "./controls";
import { CORNERS, drawControls } from "./look";
import { newDefinition } from "./model";
import { MARGIN, narrowed } from "./fitPage";
import { freePlace, HIGH, toolsHigh } from "./place";
import { IN_ENGLISH } from "./samplesInEnglish";

import type { Page } from "../pages/layout";
import type { Sample, SampleThing } from "./samples";

/** Smaller than this, the lines of a hatched fill can't be told apart. */
const HATCHED = 30;

/** Lines of a light color are hardly seen: theirs is darker. */
const LINES: Readonly<Record<string, string>> = {
  "#a5d8ff": "#4dabf7",
  "#74c0fc": "#228be6",
  "#ced4da": "#868e96",
  "#e9ecef": "#adb5bd",
  "#f1f3f5": "#adb5bd",
  "#ffd8a8": "#fd7e14",
  "#ffe8cc": "#ffa94d",
  "#ffec99": "#fab005",
  "#ffd43b": "#fab005",
  "#b2f2bb": "#40c057",
  "#ffc9c9": "#fa5252",
  "#ff8787": "#fa5252",
};

/** By hand, like all that is drawn here; only where light goes it is exact. */
const strokesOf = (thing: SampleThing) => {
  const { control, optics, wave, animation, fill } = thing;
  const { width = 0, height = 0 } = thing;
  const isExact = !!(control || optics || wave);
  const isHatched =
    !isExact && !animation && Math.min(width, height) >= HATCHED;
  return {
    roughness: isExact ? 0 : 1,
    fillStyle: isHatched ? ("hachure" as const) : ("solid" as const),
    ...(isHatched && fill && { backgroundColor: LINES[fill] ?? fill }),
  };
};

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
    strokeColor: stroke ?? "#1e1e1e",
    backgroundColor: fill ?? "transparent",
    ...strokesOf({ type, fill, ...thing }),
    strokeWidth: thick ?? 2,
    roundness: null,
    strokeStyle: thing.dashed ? ("dashed" as const) : ("solid" as const),
  };
  if (type === "text") {
    return newTextElement({
      ...shared,
      text: thing.text ?? "",
      fontSize: thing.size ?? 16,
      fontFamily: FONT_FAMILY.Excalifont,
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
/** px that they are high, with what is below them */
const BUTTONS_HIGH = 64;

/** Between the buttons at the bottom, if it isn't smaller for that, or above. */
const besideButtons = (
  width: number,
  height: number,
  screen: { width: number; height: number },
  /** pages stand in the middle, and have buttons of their own there */
  isOnPage: boolean,
) => {
  if (document.querySelector(".excalidraw--mobile")) {
    return {};
  }
  const room = screen.height - toolsHigh() - HIGH - 4 - EDGE;
  const zoom = Math.min(1, room / height);
  const [left, right] = BUTTONS;
  return !isOnPage && zoom * width <= screen.width - left - right
    ? { left, right }
    : { bottom: BUTTONS_HIGH };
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

/** Around the middle of the screen, or on the page there, on nothing else. */
const placeFor = (
  api: ExcalidrawImperativeAPI,
  [middleX, middleY]: readonly [number, number],
  width: number,
  height: number,
  page: Page | null,
) => {
  const taken = api
    .getSceneElements()
    // paper is there to be written on
    .filter((element) => !readRecord(element))
    .map((element) => getCommonBounds([element]));
  const x = Math.round(middleX - width / 2);
  const y = Math.round(middleY - height / 2);
  if (!page) {
    return freePlace([x, y], width, height, taken);
  }
  const first = page.y + MARGIN;
  const last = page.y + page.height - MARGIN - height;
  const left = Math.round(page.x + Math.max(MARGIN, (page.width - width) / 2));
  const at = freePlace(
    [left, Math.round(Math.max(first, Math.min(y, last)))],
    ...([width, height, taken, true] as const),
  );
  // what doesn't fit below what is there goes to the next page
  return at[1] <= last || last < first
    ? at
    : freePlace(
        [left, Math.round(page.y + page.height + PAGE_GAP + MARGIN)],
        ...([width, height, taken, true] as const),
      );
};

/** Returns the id of the scene. */
export const insertSample = (
  api: ExcalidrawImperativeAPI,
  sample: Sample,
  isTurkish = true,
) => {
  const { scrollX, scrollY, zoom, ...state } = api.getAppState();
  const middle = [
    state.width / 2 / zoom.value - scrollX,
    state.height / 2 / zoom.value - scrollY,
  ] as const;
  const page = pageAt(api, ...middle);
  const own = isTurkish ? sample : inEnglish(sample);
  const {
    name,
    width,
    height,
    things,
    stages = [],
    scene,
  } = page ? narrowed(own, page.width - 2 * MARGIN) : own;
  const [x, y] = placeFor(api, middle, width, height, page);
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
      heat,
      matter,
      vessel,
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
        ...(heat && { heat }),
        ...(matter && { matter }),
        ...(vessel && { vessel }),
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
  const scened = {
    ...frame,
    customData: { scene: { ...newDefinition(frame.id), ...scene, stages } },
  } as ExcalidrawElement;
  api.updateScene({
    elements: [
      ...api.getSceneElementsIncludingDeleted(),
      ...(drawControls(elements) ?? elements),
      scened,
    ],
    appState: { selectedElementIds: {}, selectedGroupIds: {} },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  api.setViewport({
    target: [x, y, x + width, y + height],
    fit: "scale-down",
    // the bar of the scene lies above its frame
    offsets: {
      ...{ ui: true, top: toolsHigh() + HIGH + 4 },
      ...besideButtons(width, height, state, !!page),
    },
  });
  // it was asked for to be used: it is ready for hands
  if (!isInteractTool(api.getAppState().activeTool)) {
    toggleInteractTool(api);
  }
  return frame.id;
};
