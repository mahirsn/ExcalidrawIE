/**
 * What a drawn thing is made of. It is kept with the element as data, once,
 * and all that is simulated asks here: light, buoyancy, collisions and heat
 * see the same matter. A document may come from anywhere: only what is known
 * here counts, within its limits.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { LIMITS, PRESETS, presetOf, STATES } from "./presets";

import type { MatterState, Preset, Quantity } from "./presets";

/** as it is written: a preset or nothing, and what is different from it */
export type Given = {
  /** the name of a preset, or the symbol of an element */
  of?: string;
  /** what somebody called a matter of their own */
  name?: string;
  state?: MatterState;
} & Partial<Record<Quantity, number>>;

/** with a value for everything */
export type Matter = {
  of: string | null;
  name: string;
  state: MatterState;
} & Record<Quantity, number> &
  Pick<Preset, "curve" | "tint">;

type Data = Pick<ExcalidrawElement, "customData">;

export const QUANTITIES = Object.keys(LIMITS) as Quantity[];
const LONGEST_NAME = 40;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What somebody said that it is made of. */
export const readGiven = ({ customData }: Data): Given | null => {
  const data: unknown = customData?.matter;
  if (!isRecord(data)) {
    return null;
  }
  const given: Given = {};
  if (presetOf(data.of)) {
    given.of = data.of as string;
  }
  if (typeof data.name === "string" && data.name.trim()) {
    given.name = data.name.trim().slice(0, LONGEST_NAME);
  }
  const state = STATES.find((one) => one === data.state);
  if (state) {
    given.state = state;
  }
  for (const key of QUANTITIES) {
    const value = data[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      const [least, most] = LIMITS[key];
      given[key] = Math.min(most, Math.max(least, value));
    }
  }
  return given;
};

export const matterFrom = (given: Given): Matter => {
  const preset = presetOf(given.of);
  const matter = {
    of: given.of ?? null,
    name: given.name ?? "",
    state: given.state ?? preset?.state ?? "solid",
    ...(preset?.tint && { tint: preset.tint }),
    // who says how much dissolves says it for all of its curve
    ...(preset?.curve &&
      given.cold === undefined &&
      given.hot === undefined && { curve: preset.curve }),
  } as Matter;
  for (const key of QUANTITIES) {
    matter[key] = given[key] ?? preset?.[key] ?? LIMITS[key][2];
  }
  // what boils before it melts would have no way between them
  matter.boils = Math.max(matter.boils, matter.melts);
  return matter;
};

/**
 * Liquids of older documents have a density and nothing else. They look like
 * oil, water or a metal by it, and so they are.
 */
const olderLiquid = (density: number): Given | null =>
  density < 50
    ? null
    : {
        of: density < 970 ? "oil" : density < 5000 ? "water" : "mercury",
        density,
      };

/** What it is made of, for all that is simulated; null: nobody said it. */
export const readMatter = (element: Data): Matter | null => {
  const { customData } = element;
  if (!customData) {
    return null;
  }
  const given = readGiven(element);
  if (given) {
    return matterFrom(given);
  }
  const { physics, wave } = customData;
  if (isRecord(physics) && physics.behaves === "fluid") {
    const { density } = physics;
    const liquid = olderLiquid(
      typeof density === "number" && Number.isFinite(density)
        ? density
        : PRESETS.water.density!,
    );
    return liquid && matterFrom(liquid);
  }
  // a tank of waves was always one of water
  return isRecord(wave) && wave.is === "tank"
    ? matterFrom({ of: "water" })
    : null;
};

/** m² of a drawing, where 100 units are a metre */
export const areaOf = (element: ExcalidrawElement) => {
  const { type, width, height } = element;
  if ("points" in element) {
    const { points } = element;
    const twice = points.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = points[(i + 1) % points.length];
      return sum + x * nextY - y * nextX;
    }, 0);
    return Math.abs(twice) / 2 / 10_000;
  }
  const share = type === "ellipse" ? Math.PI / 4 : type === "diamond" ? 0.5 : 1;
  return (Math.abs(width * height) * share) / 10_000;
};
