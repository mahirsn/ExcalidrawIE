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

/** The lines of a page as the path of an SVG: the same as pages.scss shows. */
export const paperLines = (paper: Paper, width: number, height: number) => {
  if (paper === "plain") {
    return null;
  }
  if (isTemplate(paper)) {
    return { path: templatePath(paper, width, height), color: LINE_COLOR };
  }
  const parts: string[] = [];
  if (paper === "dots") {
    for (let y = LINE_GAP / 2; y < height; y += LINE_GAP) {
      for (let x = LINE_GAP / 2; x < width; x += LINE_GAP) {
        parts.push(`M${x - 1.5} ${y}a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0z`);
      }
    }
    return { path: parts.join(""), color: DOT_COLOR };
  }
  const first = paper === "ruled" ? PAGE_MARGIN_TOP : 0;
  for (let y = first + LINE_GAP - 1.5; y < height; y += LINE_GAP) {
    parts.push(`M0 ${y}h${width}v1.5h${-width}z`);
  }
  if (paper === "grid") {
    for (let x = LINE_GAP - 1.5; x < width; x += LINE_GAP) {
      parts.push(`M${x} 0v${height}h1.5v${-height}z`);
    }
  }
  return { path: parts.join(""), color: LINE_COLOR };
};

export const drawPaper = (
  ctx: CanvasRenderingContext2D,
  paper: Paper,
  width: number,
  height: number,
) => {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  const lines = paperLines(paper, width, height);
  if (lines) {
    ctx.fillStyle = lines.color;
    ctx.fill(new Path2D(lines.path));
  }
};
