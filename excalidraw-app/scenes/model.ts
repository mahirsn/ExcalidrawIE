/**
 * A scene is a frame whose data says so, and those of its children that say
 * they are part of it. The document holds how it begins, and nothing of what
 * happens while it plays: the elements at rest are the start. It is known by
 * the id of its frame, which stays when it is edited or opened again.
 */
import { newElementWith } from "@excalidraw/excalidraw";

import type {
  ExcalidrawElement,
  ExcalidrawFrameElement,
} from "@excalidraw/element/types";

export const SPEEDS = [0.1, 0.25, 0.5, 1, 2] as const;

/** A part of an animation with a name. */
export type Stage = {
  /** seconds since the start */
  at: number;
  name: string;
  /** it stops there until somebody goes on */
  waits: boolean;
};
const MOST_STAGES = 40;

export type Definition = {
  v: 1;
  /** the frame it was written for: a copy of that has another id */
  frame: string;
  /** plays as soon as it is seen */
  autoplay: boolean;
  /** how fast its time goes */
  speed: number;
  trails: boolean;
  arrows: boolean;
  /** of all that is left to chance */
  seed: number;
  /** an animation begins again when it is over */
  loop: boolean;
  /** nothing gets out of the frame: its edges stop things */
  walls: boolean;
  /** of its charges: the lines of their field, and of equal potential */
  fieldLines: boolean;
  potentials: boolean;
  stages: Stage[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const within = (value: unknown, least: number, most: number, usual: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(most, Math.max(least, value))
    : usual;

export const newDefinition = (frame: string): Definition => ({
  v: 1,
  frame,
  autoplay: false,
  speed: 1,
  trails: false,
  arrows: false,
  seed: 1,
  loop: false,
  walls: false,
  fieldLines: false,
  potentials: false,
  stages: [],
});

const readStages = (value: unknown): Stage[] =>
  (Array.isArray(value) ? value : [])
    .filter(isRecord)
    .slice(0, MOST_STAGES)
    .map(({ at, name, waits }) => ({
      at: within(at, 0, 3600, 0),
      name: typeof name === "string" ? name.slice(0, 80) : "",
      waits: waits === true,
    }))
    .sort((a, b) => a.at - b.at);

/** A document may come from anywhere: only what is known here counts. */
export const readDefinition = ({
  type,
  id,
  customData,
}: Pick<
  ExcalidrawElement,
  "type" | "id" | "customData"
>): Definition | null => {
  const given: unknown = customData?.scene;
  if (type !== "frame" || !isRecord(given) || given.v !== 1) {
    return null;
  }
  return {
    v: 1,
    frame: typeof given.frame === "string" ? given.frame : id,
    autoplay: given.autoplay === true,
    speed: within(given.speed, 0.01, 4, 1),
    trails: given.trails === true,
    arrows: given.arrows === true,
    seed: Math.round(within(given.seed, 0, 2 ** 31, 1)),
    loop: given.loop === true,
    walls: given.walls === true,
    fieldLines: given.fieldLines === true,
    potentials: given.potentials === true,
    stages: readStages(given.stages),
  };
};

export const isScene = (
  element: ExcalidrawElement,
): element is ExcalidrawFrameElement =>
  !element.isDeleted && readDefinition(element) !== null;

export const childrenOf = (
  elements: readonly ExcalidrawElement[],
  frame: string,
) =>
  elements.filter((element) => !element.isDeleted && element.frameId === frame);

/** What was drawn in the frame later is a note, unless it is taken in. */
export const isPart = ({ id, customData }: ExcalidrawElement) =>
  customData?.scenePart === id;

export const partsOf = (
  elements: readonly ExcalidrawElement[],
  frame: string,
) => childrenOf(elements, frame).filter(isPart);

// ---- changes: each gives all elements anew, for one step of the history ----

const withData = <T extends ExcalidrawElement>(
  element: T,
  data: Record<string, unknown>,
): T => {
  const customData: Record<string, unknown> = {
    ...element.customData,
    ...data,
  };
  for (const key of Object.keys(customData)) {
    if (customData[key] === undefined) {
      delete customData[key];
    }
  }
  return newElementWith(element, { customData } as any);
};

/** Makes a scene of a frame, or changes what it says. */
export const define = (
  elements: readonly ExcalidrawElement[],
  frame: string,
  changes: Partial<Definition>,
) =>
  elements.map((element) =>
    element.id === frame
      ? withData(element, {
          scene: {
            ...(readDefinition(element) ?? newDefinition(frame)),
            ...changes,
            frame,
          },
        })
      : element,
  );

/** Takes children into the scene, or leaves them out of it. */
export const setParts = (
  elements: readonly ExcalidrawElement[],
  frame: string,
  isWanted: (element: ExcalidrawElement) => boolean,
) =>
  elements.map((element) =>
    !element.isDeleted &&
    element.frameId === frame &&
    isWanted(element) !== isPart(element)
      ? withData(element, {
          scenePart: isWanted(element) ? element.id : undefined,
        })
      : element,
  );

/** The frame is a drawing again. How things behave stays known. */
export const detach = (elements: readonly ExcalidrawElement[], frame: string) =>
  setParts(elements, frame, () => false).map((element) =>
    element.id === frame ? withData(element, { scene: undefined }) : element,
  );

/** Where ids are written: a kind or a label may read the same as one. */
const NAMING = ["frame", "of", "with", "target", "ids", "to", "along"];
/** The same data with the ids it names put in the place of others. */
const renamed = (
  value: unknown,
  names: ReadonlyMap<string, string>,
  isId = false,
): unknown =>
  typeof value === "string"
    ? (isId && names.get(value)) || value
    : Array.isArray(value)
    ? value.map((one) => renamed(one, names, isId))
    : isRecord(value)
    ? Object.fromEntries(
        Object.entries(value).map(([key, one]) => [
          key,
          renamed(one, names, NAMING.includes(key)),
        ]),
      )
    : value;

const REFERRING = ["scene", "behavior", "control", "animation"] as const;
/** What a thing says of others, where those have other ids by now. */
export const withNames = (
  customData: Record<string, unknown>,
  names: ReadonlyMap<string, string>,
) => ({
  ...customData,
  ...Object.fromEntries(
    REFERRING.flatMap((key) =>
      key in customData ? [[key, renamed(customData[key], names)]] : [],
    ),
  ),
});

/**
 * A copy of a scene is a scene of its own: what its parts say of each other
 * is said of the copies. Null when there is none to put right.
 */
export const adoptCopies = (
  elements: readonly ExcalidrawElement[],
): ExcalidrawElement[] | null => {
  const names = new Map<string, ReadonlyMap<string, string>>();
  for (const frame of elements) {
    const definition = frame.isDeleted ? null : readDefinition(frame);
    if (definition && definition.frame !== frame.id) {
      const own = new Map([[definition.frame, frame.id]]);
      for (const { id, customData } of childrenOf(elements, frame.id)) {
        if (typeof customData?.scenePart === "string") {
          own.set(customData.scenePart, id);
        }
      }
      names.set(frame.id, own);
    }
  }
  if (!names.size) {
    return null;
  }
  return elements.map((element) => {
    const own = names.get(element.id) ?? names.get(element.frameId ?? "");
    if (!own || element.isDeleted) {
      return element;
    }
    const { customData = {} } = element;
    return withData(element, {
      ...withNames(customData, own),
      ...("scenePart" in customData && { scenePart: element.id }),
    });
  });
};
