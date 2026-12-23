import { appJotaiStore, atom } from "../app-jotai";
import { getActiveDocument, setActivePages } from "../documents/session";

import { isTemplate, TEMPLATES, templatePath } from "./templates";

export const PAPERS = ["plain", "ruled", "grid", "dots", ...TEMPLATES] as const;
export type Paper = typeof PAPERS[number];

export type PageSettings = {
  enabled: boolean;
  paper: Paper;
  origin: { x: number; y: number };
  /** one page at a time, turned sideways, not all below each other */
  turning?: boolean;
  /** two lie side by side */
  columns?: 1 | 2;
};

const STORAGE_KEY = "mms-pages";

const load = (): PageSettings => {
  const defaults: PageSettings = {
    enabled: false,
    paper: "plain",
    origin: { x: 0, y: 0 },
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return {
      enabled: saved.enabled === true,
      paper: PAPERS.includes(saved.paper) ? saved.paper : defaults.paper,
      origin:
        Number.isFinite(saved.origin?.x) && Number.isFinite(saved.origin?.y)
          ? { x: saved.origin.x, y: saved.origin.y }
          : defaults.origin,
      turning: saved.turning === true,
      columns: saved.columns === 2 ? 2 : 1,
    };
  } catch {
    return defaults;
  }
};

const settingsAtom = atom<PageSettings>(load());

/** What the editor had before there were documents. */
export const loadGlobalPages = load;

/** The pages of the document that opens. */
export const showPageSettings = (settings: PageSettings | null) =>
  appJotaiStore.set(
    settingsAtom,
    settings ?? { enabled: false, paper: "plain", origin: { x: 0, y: 0 } },
  );

export const pageSettingsAtom = atom(
  (get) => get(settingsAtom),
  (get, set, change: Partial<PageSettings>) => {
    const next = { ...get(settingsAtom), ...change };
    set(settingsAtom, next);
    if (getActiveDocument()) {
      setActivePages(next);
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // a full storage only costs the view of this session
    }
  },
);

export const pagesDialogOpenAtom = atom(false);

/** The page in view, counted from 0. */
export const currentPageAtom = atom(0);

/** Goes to the page before or after, where there are pages. */
export const pageTurner = atom<{ turn: ((by: 1 | -1) => void) | null }>({
  turn: null,
});

/** Whether the panel stays open beside the pages. */
export const panelDockedAtom = atom(true);

/** The view can't be moved by accident, until the app is opened anew. */
export const canvasLockedAtom = atom(false);

/** Paper lines, in scene units. */
export const LINE_GAP = 32;
export const LINE_COLOR = "#cdd5e6";
export const DOT_COLOR = "#b4bccd";
export const PAGE_MARGIN_TOP = 64;

/** The lines of a page, for the PDF: the same as pages.scss shows. */
export const drawPaper = (
  ctx: CanvasRenderingContext2D,
  paper: Paper,
  width: number,
  height: number,
) => {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  if (paper === "plain") {
    return;
  }
  if (isTemplate(paper)) {
    ctx.fillStyle = LINE_COLOR;
    ctx.fill(new Path2D(templatePath(paper, width, height)));
    return;
  }
  if (paper === "dots") {
    ctx.fillStyle = DOT_COLOR;
    for (let y = LINE_GAP / 2; y < height; y += LINE_GAP) {
      for (let x = LINE_GAP / 2; x < width; x += LINE_GAP) {
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }
  ctx.fillStyle = LINE_COLOR;
  const first = paper === "ruled" ? PAGE_MARGIN_TOP : 0;
  for (let y = first + LINE_GAP - 1.5; y < height; y += LINE_GAP) {
    ctx.fillRect(0, y, width, 1.5);
  }
  if (paper === "grid") {
    for (let x = LINE_GAP - 1.5; x < width; x += LINE_GAP) {
      ctx.fillRect(x, 0, 1.5, height);
    }
  }
};
