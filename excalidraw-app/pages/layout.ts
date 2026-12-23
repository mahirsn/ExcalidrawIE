import { arrayToMap } from "@excalidraw/common";
import { getElementBounds } from "@excalidraw/element";
import { getCommonBounds } from "@excalidraw/excalidraw";

import type { ElementsMap, ExcalidrawElement } from "@excalidraw/element/types";

import { readRecord } from "./record";

import type { Background } from "./record";

/** A4 at 96 dpi, in scene units. Pages of a PDF are as wide, and as tall as they come. */
export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;
export const PAGE_GAP = 24;

export type Rect = { x: number; y: number; width: number; height: number };

export type Page = Rect & {
  /** its element, if it is stored in the drawing */
  id: string | null;
  background: Background;
  bookmark: boolean;
};

export type Layout = {
  pages: Page[];
  /** how many pages have something on them, up to the last such one */
  used: number;
  /**
   * The pages, and what lies wholly beside them: a drawing made on the
   * infinite canvas may, and has to stay in reach.
   */
  bounds: Rect;
};

/** The pages that are in the drawing itself, from the top down. */
export const storedPages = (elements: readonly ExcalidrawElement[]) => {
  const pages: Page[] = [];
  for (const element of elements) {
    const record = element.isDeleted ? null : readRecord(element);
    if (record) {
      const { id, x, y, width, height } = element;
      pages.push({ id, x, y, width, height, ...record });
    }
  }
  // two may lie side by side
  return pages.sort((a, b) => a.y - b.y || a.x - b.x);
};

/**
 * Pages are one below the other, from the origin on: those stored in the
 * drawing where they are, and plain ones around them, down to the last thing
 * on the canvas. Writing on the last one adds none: a page is added by hand.
 */
export const layoutPages = (
  elements: readonly ExcalidrawElement[],
  origin: { x: number; y: number },
): Layout => {
  const visible = elements.filter((element) => !element.isDeleted);
  const stored = storedPages(visible);
  const bottom = visible.length ? getCommonBounds(visible)[3] : origin.y;
  const middle = stored.length
    ? stored[0].x + stored[0].width / 2
    : origin.x + PAGE_WIDTH / 2;
  const x = middle - PAGE_WIDTH / 2;
  let y = stored.length ? Math.min(origin.y, stored[0].y) : origin.y;

  const pages: Page[] = [];
  const addBlank = () => {
    pages.push({
      id: null,
      x,
      y,
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
      background: { kind: "paper", paper: null },
      bookmark: false,
    });
    y += PAGE_HEIGHT + PAGE_GAP;
  };
  for (const page of stored) {
    while (y + PAGE_HEIGHT <= page.y) {
      addBlank();
    }
    pages.push(page);
    y = Math.max(y, page.y + page.height + PAGE_GAP);
  }
  while (y < bottom) {
    addBlank();
  }
  const used = pages.length;
  if (!used) {
    addBlank();
  }

  const last = pages[pages.length - 1];
  const elementsMap = arrayToMap(visible) as ElementsMap;
  const left = Math.min(...pages.map((page) => page.x));
  const right = Math.max(...pages.map((page) => page.x + page.width));
  let [x1, y1, x2] = [left, pages[0].y, right];
  for (const element of visible) {
    const [from, top, to, below] = getElementBounds(element, elementsMap);
    if (to < left || from > right || below < pages[0].y) {
      x1 = Math.min(x1, from);
      y1 = Math.min(y1, top);
      x2 = Math.max(x2, to);
    }
  }
  return {
    pages,
    used,
    bounds: {
      x: x1,
      y: y1,
      width: x2 - x1,
      height: last.y + last.height - y1,
    },
  };
};

/** Where pages begin: around what is already on the canvas. */
export const originFor = (elements: readonly ExcalidrawElement[]) => {
  const visible = elements.filter((element) => !element.isDeleted);
  if (!visible.length) {
    return { x: 0, y: 0 };
  }
  const margin = 48;
  const [left, top] = getCommonBounds(visible);
  return { x: Math.floor(left - margin), y: Math.floor(top - margin) };
};

/** How many pages lie side by side; one page alone doesn't tell. */
export const columnsOf = (pages: readonly Page[], wanted: 1 | 2 = 1): 1 | 2 =>
  pages.length > 1 ? (pages[0].y === pages[1].y ? 2 : 1) : wanted;

/** Which pages lie beside a page, itself among them. */
export const rowOf = (pages: readonly Page[], index: number) => {
  const { y } = pages[index];
  let [from, to] = [index, index + 1];
  while (pages[from - 1]?.y === y) {
    from--;
  }
  while (pages[to]?.y === y) {
    to++;
  }
  const row = pages.slice(from, to);
  const x = row[0].x;
  const last = row[row.length - 1];
  return {
    from,
    to,
    x,
    y,
    width: last.x + last.width - x,
    height: Math.max(...row.map(({ height }) => height)),
  };
};
