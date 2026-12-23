/**
 * What a drawn thing does when somebody uses the drawing: it can be dragged
 * to its place, tapped, or hidden until a step is done. It is kept with the
 * element as data. A document may come from anywhere, so nothing of it is
 * ever run: only what is known here counts, the rest is as if it weren't
 * there.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

export const ACTIONS = ["show", "hide", "toggle", "move", "reset"] as const;

export type Action = {
  do: typeof ACTIONS[number];
  /** what it is done to; `reset` does it to everything */
  ids: string[];
  /** how far, for `move` */
  dx: number;
  dy: number;
};
export type Behavior = {
  drag: boolean;
  /** where it belongs: it snaps to that and stays */
  target: string | null;
  /** the step that is done when all that belong to it are in their places */
  step: number;
  click: Action[];
  /** not there at first: a tap shows it, or the end of a step */
  hidden: boolean;
  after: number | null;
};

export const STEPS = 20;
const MOST_ACTIONS = 20;
const MOST_IDS = 200;
const FARTHEST = 1e5;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const idOf = (value: unknown) =>
  typeof value === "string" && value.length > 0 && value.length <= 100
    ? value
    : null;
const stepOf = (value: unknown) =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 1 &&
  value <= STEPS
    ? value
    : null;
const wayOf = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(-FARTHEST, Math.min(FARTHEST, value))
    : 0;

const readAction = (value: unknown): Action | null => {
  if (!isRecord(value)) {
    return null;
  }
  const kind = ACTIONS.find((action) => action === value.do);
  const ids = (Array.isArray(value.ids) ? value.ids : [])
    .slice(0, MOST_IDS)
    .flatMap((id) => idOf(id) ?? []);
  return kind && (ids.length || kind === "reset")
    ? { do: kind, ids, dx: wayOf(value.dx), dy: wayOf(value.dy) }
    : null;
};

/** What an element does, or null if it is only drawn. */
export const readBehavior = ({
  customData,
}: Pick<ExcalidrawElement, "customData">): Behavior | null => {
  const given: unknown = customData?.behavior;
  if (!isRecord(given)) {
    return null;
  }
  const drag = given.drag === true;
  const after = stepOf(given.after);
  const behavior: Behavior = {
    drag,
    target: drag ? idOf(given.target) : null,
    step: stepOf(given.step) ?? 1,
    click: (Array.isArray(given.click) ? given.click : [])
      .slice(0, MOST_ACTIONS)
      .flatMap((action) => readAction(action) ?? []),
    hidden: given.hidden === true || after !== null,
    after,
  };
  return behavior.drag || behavior.click.length || behavior.hidden
    ? behavior
    : null;
};

/** As it is stored: only what says something. */
export const writeBehavior = (behavior: Behavior) => {
  const { drag, target, step, click, hidden, after } = behavior;
  if (!drag && !click.length && !hidden && after === null) {
    return undefined;
  }
  return {
    ...(drag && { drag, step, ...(target && { target }) }),
    ...(click.length && {
      click: click.map(({ dx, dy, ids, do: kind }) => ({
        do: kind,
        ...(ids.length && { ids }),
        ...(kind === "move" && { dx, dy }),
      })),
    }),
    ...(after !== null ? { after } : hidden && { hidden }),
  };
};
