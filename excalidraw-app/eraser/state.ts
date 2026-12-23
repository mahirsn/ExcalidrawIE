import { atom } from "../app-jotai";

/** Whole strokes and shapes, as in Excalidraw, or only the ink it touches. */
export const ERASER_KINDS = ["whole", "part"] as const;
export type EraserKind = typeof ERASER_KINDS[number];

/** How wide the area eraser is, in screen pixels. */
export const ERASER_SIZES = { small: 16, medium: 32, large: 64 } as const;
export type EraserSize = keyof typeof ERASER_SIZES;

export type EraserState = {
  kind: EraserKind;
  size: EraserSize;
  /** leaves everything but the highlighter's ink */
  highlighterOnly: boolean;
};

const STORAGE_KEY = "mms-eraser";

const load = (): EraserState => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return {
      kind: saved.kind === "part" ? "part" : "whole",
      size: Object.hasOwn(ERASER_SIZES, saved.size) ? saved.size : "medium",
      highlighterOnly: saved.highlighterOnly === true,
    };
  } catch {
    return { kind: "whole", size: "medium", highlighterOnly: false };
  }
};

const stateAtom = atom<EraserState>(load());

export const eraserStateAtom = atom(
  (get) => get(stateAtom),
  (get, set, change: Partial<EraserState>) => {
    const next = { ...get(stateAtom), ...change };
    set(stateAtom, next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // a full storage only costs the eraser of this session
    }
  },
);
