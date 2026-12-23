import type {
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
  StrokeVariability,
} from "@excalidraw/element/types";
import type { StrokeWidthKey } from "@excalidraw/common";
import type { AppState } from "@excalidraw/excalidraw/types";

import { atom } from "../app-jotai";

export const PEN_TYPES = [
  "ballpoint",
  "fountain",
  "pencil",
  "brush",
  "highlighter",
  "tape",
] as const;

export type PenType = typeof PEN_TYPES[number];

export type Dash = "dash" | "dot";

/** The stroke settings of the editor that a pen has its own of. */
export type PenStyle = {
  color: string;
  width: StrokeWidthKey;
  opacity: number;
  variability: StrokeVariability;
  /** finer than the editor's three widths: how many times as thick */
  scale?: number;
  /** null: in one piece */
  dash?: Dash | null;
};

/** the slider goes from a quarter to four times, evenly to the eye */
export const SCALE_STEPS = 20;
export const scaleOf = (step: number) =>
  Math.round(4 ** (step / SCALE_STEPS) * 100) / 100;
export const stepOf = (scale = 1) =>
  Math.round((Math.log(scale) / Math.log(4)) * SCALE_STEPS);

export type Pen = PenStyle & { type: PenType };

/** What the editor's thin, medium and bold are with each pen. */
const WIDTHS: Record<PenType, Record<StrokeWidthKey, number>> = {
  ballpoint: { thin: 0.5, medium: 1, bold: 2 },
  fountain: { thin: 0.5, medium: 1, bold: 2 },
  pencil: { thin: 0.4, medium: 0.8, bold: 1.6 },
  brush: { thin: 1.5, medium: 3, bold: 5 },
  highlighter: { thin: 5, medium: 8, bold: 12 },
  tape: { thin: 6, medium: 10, bold: 16 },
};

const BLACK = "#1e1e1e";

/** Colours at hand beside the pens: of Excalidraw's palette. */
export const INKS = [BLACK, "#e03131", "#1971c2", "#2f9e44", "#f08c00"];
const PASTELS = ["#ffd43b", "#8ce99a", "#74c0fc", "#ffa8a8", "#d0bfff"];
const TAPES = ["#ffc9c9", "#ffec99", "#a5d8ff", "#b2f2bb", "#ced4da"];

/** With the pen's own among them, in place of the last. */
export const quickColors = ({ type, color }: Pen) => {
  const colors =
    type === "highlighter" ? PASTELS : type === "tape" ? TAPES : INKS;
  return colors.includes(color) ? colors : [...colors.slice(0, -1), color];
};

const style = (
  variability: StrokeVariability,
  color = BLACK,
  opacity = 100,
): PenStyle => ({ color, width: "medium", opacity, variability });

type PenState = {
  current: PenType;
  /** the pens in the bar, from left to right; the others are put away */
  order: PenType[];
  pens: Record<PenType, PenStyle>;
  favorites: Pen[];
  /** the pens that only draw straight lines */
  straight: PenType[];
  /** on the text of a PDF, the highlighter is as thick as the text is high */
  fit: boolean;
  /** the editor's own panel is shown beside the pens */
  panel: boolean;
  /** the settings of the other tools, put back when the pen is put down */
  others: PenStyle | null;
};

const DEFAULTS: PenState = {
  current: "ballpoint",
  order: [...PEN_TYPES],
  pens: {
    ballpoint: style("constant"),
    fountain: style("variable"),
    pencil: style("constant", BLACK, 60),
    brush: style("variable"),
    highlighter: style("constant", "#ffd43b", 45),
    tape: style("constant", "#ffc9c9"),
  },
  favorites: [],
  straight: [],
  fit: true,
  panel: false,
  others: null,
};

/** As it was stored; there is always one pen to draw with. */
export const readOrder = (saved: unknown): PenType[] => {
  const known = Array.isArray(saved)
    ? PEN_TYPES.filter((type) => saved.includes(type))
    : [];
  return known.length
    ? known.sort(
        (a, b) =>
          (saved as unknown[]).indexOf(a) - (saved as unknown[]).indexOf(b),
      )
    : [...PEN_TYPES];
};

export const hiddenPens = (order: readonly PenType[]) =>
  PEN_TYPES.filter((type) => !order.includes(type));

export const movePen = (
  order: readonly PenType[],
  type: PenType,
  by: 1 | -1,
) => {
  const at = order.indexOf(type);
  const next = [...order];
  if (at >= 0 && order[at + by]) {
    [next[at], next[at + by]] = [next[at + by], next[at]];
  }
  return next;
};

/** Puts a pen away, unless it is the last one, or back at the end. */
export const togglePen = (order: readonly PenType[], type: PenType) => {
  if (!order.includes(type)) {
    return [...order, type];
  }
  return order.length > 1
    ? order.filter((other) => other !== type)
    : [...order];
};

const STORAGE_KEY = "mms-pens";

const load = (): PenState => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return {
      ...DEFAULTS,
      ...saved,
      current: PEN_TYPES.includes(saved.current)
        ? saved.current
        : DEFAULTS.current,
      order: readOrder(saved.order),
      pens: { ...DEFAULTS.pens, ...saved.pens },
      favorites: (saved.favorites ?? []).filter((pen: Pen) =>
        PEN_TYPES.includes(pen.type),
      ),
      straight: (saved.straight ?? []).filter((type: PenType) =>
        PEN_TYPES.includes(type),
      ),
    };
  } catch {
    return DEFAULTS;
  }
};

const stateAtom = atom<PenState>(load());

export const penStateAtom = atom(
  (get) => get(stateAtom),
  (get, set, change: Partial<PenState>) => {
    const next = { ...get(stateAtom), ...change };
    set(stateAtom, next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // a full storage only costs the pens of this session
    }
  },
);

export const currentPen = ({ current, pens }: PenState): Pen => ({
  type: current,
  ...pens[current],
});

export const isSameStyle = (a: PenStyle, b: PenStyle) =>
  a.color === b.color &&
  a.width === b.width &&
  a.opacity === b.opacity &&
  a.variability === b.variability;

export const isSamePen = (a: Pen, b: Pen) =>
  a.type === b.type &&
  isSameStyle(a, b) &&
  (a.scale ?? 1) === (b.scale ?? 1) &&
  (a.dash ?? null) === (b.dash ?? null);

type StyleState = Pick<
  AppState,
  | "currentItemStrokeColor"
  | "currentItemStrokeWidthKey"
  | "currentItemOpacity"
  | "currentItemStrokeVariability"
>;

export const styleOf = (appState: StyleState): PenStyle => ({
  color: appState.currentItemStrokeColor,
  width: appState.currentItemStrokeWidthKey,
  opacity: appState.currentItemOpacity,
  variability: appState.currentItemStrokeVariability,
});

export const toAppState = (pen: PenStyle): StyleState => ({
  currentItemStrokeColor: pen.color,
  currentItemStrokeWidthKey: pen.width,
  currentItemOpacity: pen.opacity,
  currentItemStrokeVariability: pen.variability,
});

export const strokeWidthOf = ({ type, width, scale = 1 }: Pen) =>
  WIDTHS[type][width] * scale;

/** What the editor can't be told beforehand, set on a stroke as it begins. */
export const strokeProps = (pen: Pen, stroke: ExcalidrawFreeDrawElement) => ({
  strokeWidth: strokeWidthOf(pen),
  strokeOptions: { ...stroke.strokeOptions, variability: pen.variability },
  customData: { ...stroke.customData, mmsPen: pen.type },
});

/** Strokes from before pens left their name are told by their looks. */
export const isHighlighter = ({
  type,
  customData,
  opacity,
  strokeWidth,
}: ExcalidrawElement) =>
  type === "freedraw" &&
  (customData?.mmsPen
    ? customData.mmsPen === "highlighter"
    : opacity < 100 && strokeWidth >= WIDTHS.highlighter.thin);

/** Whether the bar is being arranged. */
export const editingPensAtom = atom(false);
