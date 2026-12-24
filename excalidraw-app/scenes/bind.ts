/** Puts controls into a scene, and ties them to its things. */
import { newElement } from "@excalidraw/element";
import {
  CaptureUpdateAction,
  getCommonBounds,
  newElementWith,
} from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { pageAt } from "../pages/pageAt";

import {
  DISPLAYS,
  GRAPH_COLORS,
  isRecorder,
  NUMERIC,
  onStep,
  readControl,
  sizeOf,
  writeControl,
} from "./controls";
import { drawControls, drawnWith, isOfControl } from "./look";
import { childrenOf, partsOf } from "./model";
import { placeWithin } from "./place";
import { isTool } from "./tools";
import { propertiesOf } from "./properties";
import { endsOf } from "./start";

import type { Binding, Control, Kind } from "./controls";
import type { Property } from "./properties";
import type { Session } from "./session";

const GAP = 12;
/** px at the bottom of the screen that the editor's buttons take */
const BUTTONS = 72;
/** what lies this near a line turns with it */
const NEAR = 6;

const put = (
  api: ExcalidrawImperativeAPI,
  elements: readonly ExcalidrawElement[],
  selected?: ExcalidrawElement,
) =>
  api.updateScene({
    elements: drawControls(elements) ?? elements,
    ...(selected && {
      appState: {
        selectedElementIds: { [selected.id]: true },
      },
    }),
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

/** Moves the view as little as it takes to see all of it. */
const show = (
  api: ExcalidrawImperativeAPI,
  { x, y, width, height }: ExcalidrawElement,
) => {
  const { scrollX, scrollY, zoom, ...state } = api.getAppState();
  const right = state.width / zoom.value - scrollX - GAP;
  const bottom = (state.height - BUTTONS) / zoom.value - scrollY;
  const [dx, dy] = [x + width - right, y + height - bottom];
  if (dx > 0 || dy > 0) {
    api.updateScene({
      appState: {
        scrollX: scrollX - Math.max(0, dx),
        scrollY: scrollY - Math.max(0, dy),
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }
};

/** A new one goes to the right of the frame's things, below other controls. */
export const addControl = (
  api: ExcalidrawImperativeAPI,
  frame: string,
  kind: Kind,
  label: string,
) => {
  const elements = api.getSceneElementsIncludingDeleted();
  const own = elements.find(({ id }) => id === frame)!;
  const children = childrenOf(elements, frame);
  const boxes = children.filter(({ customData }) => readControl(customData));
  const [width, height] = sizeOf(kind, false);
  const things = children.filter((element) => !isOfControl(element));
  const left = things.length
    ? getCommonBounds(things)[2] + 2 * GAP
    : own.x + GAP;
  const taken = children.map((element) => getCommonBounds([element]));
  // under the others, wherever nothing is in the way
  const free = [...new Set(boxes.map((box) => Math.round(box.x)))]
    .sort((a, b) => a - b)
    .map((x) => {
      const column = boxes.filter((box) => Math.abs(box.x - x) < 1);
      return [
        x,
        Math.max(...column.map((box) => box.y + box.height)) + GAP,
      ] as const;
    })
    .find(
      ([x, y]) =>
        x + width <= own.x + own.width - GAP / 2 &&
        y + height <= own.y + own.height - GAP / 2 &&
        !taken.some(
          ([x1, y1, x2, y2]) =>
            x < x2 && x + width > x1 && y < y2 && y + height > y1,
        ),
    );
  const beside = boxes.length
    ? Math.max(...boxes.map((box) => box.x + box.width)) + GAP
    : left;
  const page = pageAt(api, own.x, own.y);
  const end = page ? page.x + page.width - GAP : Infinity;
  const [x, y] = isTool(kind)
    ? placeWithin(
        [own.x, own.y, own.x + own.width, own.y + own.height],
        ...([width, height, taken] as const),
      )
    : free ??
      (beside + width + 2 * GAP <= end
        ? // or else a new column, for which the frame grows
          [beside, own.y + 2 * GAP]
        : // on a page it grows downwards: below the things, row by row
          placeWithin(
            [
              own.x,
              Math.max(
                own.y,
                ...things.map((one) => getCommonBounds([one])[3]),
              ),
              Math.max(end, own.x + width + 2 * GAP),
              Math.max(own.y, ...taken.map((box) => box[3])) +
                height +
                40 * GAP,
            ],
            width,
            height,
            // with some room around each
            taken.map(
              ([x1, y1, x2, y2]) =>
                [
                  x1 - GAP + 1,
                  y1 - GAP + 1,
                  x2 + GAP - 1,
                  y2 + GAP - 1,
                ] as const,
            ),
            GAP,
          ));
  const group = Math.random().toString(36).slice(2, 12);
  const numbers = new Set(
    boxes.map(({ customData }) => readControl(customData)!.name),
  );
  let count = 1;
  while (numbers.has(`k${count}`)) {
    count++;
  }
  const made = newElement({
    type: "rectangle",
    ...{ x, y, width, height },
    frameId: frame,
    groupIds: [group],
  });
  const control = {
    kind,
    label,
    name: `k${count}`,
    ...(kind === "radio" || kind === "dropdown"
      ? {
          options: [
            { label: "1", value: 1 },
            { label: "2", value: 2 },
          ],
        }
      : {}),
  };
  const box = {
    ...made,
    customData: { control, scenePart: made.id },
  } as ExcalidrawElement;
  // a frame has room for what is in it
  const roomy = elements.map((element) =>
    element.id === frame
      ? newElementWith(element, {
          width: Math.max(element.width, x + width + 2 * GAP - element.x),
          height: Math.max(element.height, y + height + 2 * GAP - element.y),
        } as any)
      : element,
  );
  // a frame lies above its children
  const at = roomy.findIndex(({ id }) => id === frame);
  put(api, [...roomy.slice(0, at), box, ...roomy.slice(at)], box);
  show(api, box);
  return box.id;
};

export const changeControl = (
  api: ExcalidrawImperativeAPI,
  id: string,
  changes: Partial<Control>,
) => {
  const elements = api.getSceneElementsIncludingDeleted();
  put(
    api,
    elements.map((element) => {
      const control =
        element.id === id ? readControl(element.customData) : null;
      if (!control) {
        return element;
      }
      const next = { ...control, ...changes };
      // through the reader, which keeps only what makes sense
      const read = readControl({ control: next })!;
      const [width, height] =
        changes.vertical !== undefined && changes.vertical !== control.vertical
          ? sizeOf(read.kind, read.vertical)
          : [element.width, element.height];
      return newElementWith(element, {
        ...{ width, height },
        customData: { ...element.customData, control: writeControl(read) },
      } as any);
    }),
  );
};

export const removeControl = (api: ExcalidrawImperativeAPI, id: string) => {
  const elements = api.getSceneElementsIncludingDeleted();
  const box = elements.find((element) => element.id === id);
  const gone = new Set(box && drawnWith(elements, box).map((one) => one.id));
  api.updateScene({
    elements: elements.map((element) =>
      gone.has(element.id)
        ? newElementWith(element, { isDeleted: true })
        : element,
    ),
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
};

/** What a control of this kind can do with a thing. */
export const choicesFor = (
  session: Session,
  kind: Kind,
  [of, ...others]: readonly string[],
) =>
  propertiesOf(session.context, of).filter(
    (property) =>
      property.controls.includes(kind) &&
      (!DISPLAYS.includes(kind) || !!property.read) &&
      // of several things, what all of them have
      others.every((other) =>
        propertiesOf(session.context, other).some(
          ({ id }) => id === property.id,
        ),
      ),
  );

/** A display shows one thing; anything else can have to do with many. */
export const takesMany = (kind: Kind) =>
  isRecorder(kind) || !DISPLAYS.includes(kind);

/** The bodies that lie on a line go along when it is tilted. */
const lyingOn = (session: Session, id: string) => {
  const line = session.context.elements.get(id);
  const ends = line && endsOf(line);
  if (!ends) {
    return [];
  }
  const [[ax, ay], [bx, by]] = ends;
  const [dx, dy] = [bx - ax, by - ay];
  const long = Math.hypot(dx, dy) || 1;
  return (session.context.physics?.bodies ?? [])
    .filter(({ middle, corners, radius }) => {
      const far = ([x, y]: readonly [number, number]) =>
        Math.abs((x - ax) * dy - (y - ay) * dx) / long;
      const along =
        ((middle[0] - ax) * dx + (middle[1] - ay) * dy) / (long * long);
      const gap =
        radius !== null
          ? far(middle) - radius
          : Math.min(
              ...corners.map(([x, y]) => far([middle[0] + x, middle[1] + y])),
            );
      return along > 0 && along < 1 && gap < NEAR;
    })
    .map(({ ids }) => ids[0]);
};

const decimalsOf = (step: number) =>
  Math.min(4, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));

/**
 * Whether the numbers of a control mean something to one more property. Else
 * its whole way is the whole way of that, as 0 to 1000 is no friction.
 */
const fits = ({ unit, min, max }: Control, property: Property) =>
  property.type !== "number" ||
  ((property.unit ?? "") === (unit ?? "") &&
    min >= property.min &&
    max <= property.max &&
    max - min >= (property.max - property.min) / 10);

/**
 * Ties a control to a property. The first one it is tied to also tells what
 * it is called, in which unit it counts and how far it goes.
 */
export const bound = (
  session: Session,
  id: string,
  things: readonly string[],
  property: Property,
  isTurkish: boolean,
): Partial<Control> => {
  const control = session.controls.get(id)!;
  const { kind, bindings, series } = control;
  const [of] = things;
  const places = things.map((thing) => ({ of: thing, property: property.id }));
  const name = property.name[isTurkish ? "tr" : "en"];
  if (isRecorder(kind)) {
    const inUnit = property.unit ? `${name} (${property.unit})` : name;
    return {
      ...(!series.length && kind === "graph" && { label: inUnit }),
      series: [
        ...series,
        ...places.map((place, i) => ({
          ...place,
          label: places.length > 1 ? `${inUnit} ${i + 1}` : inUnit,
          color: GRAPH_COLORS[(series.length + i) % GRAPH_COLORS.length],
        })),
      ].slice(0, GRAPH_COLORS.length),
    };
  }
  const same = bindings.find(
    ({ to }) => to[0].property === property.id && to[0].of !== "scene",
  );
  const reads = DISPLAYS.includes(kind);
  const others =
    property.id === "tilt"
      ? things.flatMap((thing) => lyingOn(session, thing))
      : [];
  const binding: Binding = {
    id: Math.random().toString(36).slice(2, 8),
    to: places,
    way: reads
      ? "read"
      : property.read && property.type !== "action"
      ? "both"
      : "write",
    ...(others.length && { with: others }),
    ...(bindings.length &&
      NUMERIC.includes(kind) &&
      !fits(control, property) && { range: [property.min, property.max] }),
  };
  const usual =
    session.current(places[0]) ?? property.usual(session.context, of);
  const first = !bindings.length;
  return {
    bindings: reads
      ? [binding]
      : same
      ? bindings.map((one) =>
          one === same
            ? {
                ...one,
                to: [
                  ...one.to.filter((to) => !things.includes(to.of)),
                  ...places,
                ],
                ...(others.length && {
                  with: [...new Set([...(one.with ?? []), ...others])],
                }),
              }
            : one,
        )
      : [...bindings, binding],
    ...(first && {
      label: name,
      unit: property.unit,
      ...(NUMERIC.includes(kind) &&
        property.type === "number" && {
          min: property.min,
          max: property.max,
          step: property.step,
          digits: decimalsOf(property.step),
          value: onStep(
            Number(usual) || 0,
            property.min,
            property.max,
            property.step,
          ),
        }),
      ...((kind === "gauge" || kind === "progress") && {
        min: property.min,
        max: property.max,
      }),
      ...((kind === "toggle" || kind === "checkbox") && {
        value: usual === true,
      }),
    }),
  };
};

/** Everything of a scene as it is drawn, to ask what can be bound. */
export const sessionOf = async (
  api: ExcalidrawImperativeAPI,
  frame: string,
): Promise<Session> => {
  const { createSession } = await import("./session");
  const elements = api.getSceneElements();
  const { x = 0, y = 0 } = elements.find(({ id }) => id === frame) ?? {};
  return createSession(partsOf(elements, frame), { origin: [x, y] });
};
