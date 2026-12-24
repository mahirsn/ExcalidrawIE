/**
 * How a drawn thing moves by itself: a list of steps, each with the moment
 * it begins, how long it takes and what it changes. It is kept with the
 * element as data. A document may come from anywhere, so nothing of it is
 * ever run: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

export const EASES = ["smooth", "linear", "in", "out"] as const;
export type Ease = typeof EASES[number];

/** the limits, for whoever writes steps */
export const LIMITS = {
  at: [0, 3600],
  for: [0, 3600],
  times: [0, 10_000],
  turn: [-36_000, 36_000],
  scale: [0, 50],
  opacity: [0, 1],
} as const;
export const MOST_STEPS = 60;
const FARTHEST = 1e5;

export type Step = {
  /** seconds since the start of the scene */
  at: number;
  /** seconds that it takes; for `hold` 0 is until the end */
  for: number;
  ease: Ease;
  /** how often; 0 goes on for ever */
  times: number;
  /** goes back again the same way, each time */
  back: boolean;
  /** by so much from where it is then */
  by?: readonly [x: number, y: number];
  /** its middle goes to the middle of that element, where that is then */
  to?: string;
  /** goes as this line does, from its first point to its last */
  along?: string;
  /** and turns with the line */
  heads?: boolean;
  /** degrees clockwise, from how it is then */
  turn?: number;
  /** times as big as it was drawn */
  scale?: number;
  opacity?: number;
  stroke?: string;
  fill?: string;
  /** goes along with that element, as if it were fixed to it */
  hold?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const idOf = (value: unknown) =>
  typeof value === "string" && value.length > 0 && value.length <= 100
    ? value
    : undefined;
const colorOf = (value: unknown) =>
  typeof value === "string" &&
  /^(#[0-9a-f]{3,8}|transparent|[a-z]{3,24})$/i.test(value)
    ? value
    : undefined;
const within = (value: unknown, [least, most]: readonly [number, number]) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(most, Math.max(least, value))
    : undefined;

const readStep = (value: unknown): Step | null => {
  if (!isRecord(value)) {
    return null;
  }
  const way = Array.isArray(value.by)
    ? value.by.map((part) => within(part, [-FARTHEST, FARTHEST]))
    : [];
  const given = {
    by:
      way.length === 2 && way[0] !== undefined && way[1] !== undefined
        ? ([way[0], way[1]] as const)
        : undefined,
    to: idOf(value.to),
    along: idOf(value.along),
    turn: within(value.turn, LIMITS.turn),
    scale: within(value.scale, LIMITS.scale),
    opacity: within(value.opacity, LIMITS.opacity),
    stroke: colorOf(value.stroke),
    fill: colorOf(value.fill),
    hold: idOf(value.hold),
  };
  const known = Object.entries(given).filter(([, part]) => part !== undefined);
  return known.length
    ? {
        at: within(value.at, LIMITS.at) ?? 0,
        for: within(value.for, LIMITS.for) ?? 0,
        ease: EASES.find((ease) => ease === value.ease) ?? "smooth",
        times: Math.round(within(value.times, LIMITS.times) ?? 1),
        back: value.back === true,
        ...(given.along && value.heads === true && { heads: true }),
        ...(Object.fromEntries(known) as Partial<Step>),
      }
    : null;
};

/** The steps of an element in the order in which they begin. */
export const readAnimation = ({
  customData,
}: Pick<ExcalidrawElement, "customData">): Step[] => {
  const given: unknown = customData?.animation;
  return (Array.isArray(given) ? given : [])
    .slice(0, MOST_STEPS)
    .flatMap((step) => readStep(step) ?? [])
    .sort((a, b) => a.at - b.at);
};

/** As it is stored: only what isn't usual. */
export const writeAnimation = (steps: readonly Step[]) =>
  steps.length
    ? steps.map(({ ease, times, back, ...step }) => ({
        ...step,
        ...(ease !== "smooth" && { ease }),
        ...(times !== 1 && { times }),
        ...(back && { back }),
      }))
    : undefined;

/** The elements that a step needs. */
export const namesIn = ({ to, along, hold }: Step) =>
  [to, along, hold].filter((id): id is string => !!id);
