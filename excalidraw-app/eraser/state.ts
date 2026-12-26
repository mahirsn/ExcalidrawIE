import { atom } from "../app-jotai";

/** Whole strokes and shapes, as in Excalidraw, or only the ink it touches. */
export const ERASER_KINDS = ["whole", "part"] as const;
export type EraserKind = typeof ERASER_KINDS[number];

/** How wide the area eraser is, in screen pixels. */
export const ERASER_SIZE = { min: 8, max: 128, step: 4 } as const;
const MEDIUM = 32;
/** before the slider there were three */
const NAMED: Record<string, number> = { small: 16, medium: MEDIUM, large: 64 };

export const readSize = (saved: unknown) => {
  const size = typeof saved === "string" ? NAMED[saved] : saved;
  return typeof size === "number" && Number.isFinite(size)
    ? Math.max(ERASER_SIZE.min, Math.min(ERASER_SIZE.max, size))
    : MEDIUM;
};

export type EraserState = {
  kind: EraserKind;
  size: number;
  /** leaves everything but the highlighter's ink */
  highlighterOnly: boolean;
};

const STORAGE_KEY = "mms-eraser";

const load = (): EraserState => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return {
      kind: saved.kind === "part" ? "part" : "whole",
      size: readSize(saved.size),
      highlighterOnly: saved.highlighterOnly === true,
    };
  } catch {
    return { kind: "whole", size: MEDIUM, highlighterOnly: false };
  }
};

let latest = load();
/** for who isn't a component */
export const eraserNow = () => latest;
const stateAtom = atom<EraserState>(latest);

export const eraserStateAtom = atom(
  (get) => get(stateAtom),
  (get, set, change: Partial<EraserState>) => {
    const next = { ...get(stateAtom), ...change };
    latest = next;
    set(stateAtom, next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // a full storage only costs the eraser of this session
    }
  },
);
