import { getCommonBounds } from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";

/** A4 at 96 dpi, in scene units. Pages of a PDF are as wide, and as tall as they come. */
export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;
export const PAGE_GAP = 24;

export type Rect = { x: number; y: number; width: number; height: number };

export type Page = Rect & {
  /** a page of an imported PDF, drawn by the editor */
  pdf: boolean;
};

export type Layout = {
  pages: Page[];
  /** how many pages have something on them, up to the last such one */
  used: number;
  /** the pages, and anything on the canvas that is off them */
  bounds: Rect;
};

/** Pages of a PDF are locked images with this mark, at the very back. */
export const isPdfPage = (element: ExcalidrawElement) =>
  element.type === "image" && element.customData?.mmsPage === true;

/**
 * Pages follow from the drawing: one after another from the origin down to
 * the last thing on the canvas, and an empty one to go on with. Nothing
 * about them is stored in the drawing, except for the pages of a PDF.
 */
export const layoutPages = (
  elements: readonly ExcalidrawElement[],
  origin: { x: number; y: number },
): Layout => {
  const visible = elements.filter((element) => !element.isDeleted);
  const pdfPages = visible.filter(isPdfPage).sort((a, b) => a.y - b.y);
  const [left, top, right, bottom] = visible.length
    ? getCommonBounds(visible)
    : [origin.x, origin.y, origin.x, origin.y];

  const x = pdfPages.length ? pdfPages[0].x : origin.x;
  let y = pdfPages.length ? Math.min(origin.y, pdfPages[0].y) : origin.y;

  const pages: Page[] = [];
  const addBlank = () => {
    pages.push({ x, y, width: PAGE_WIDTH, height: PAGE_HEIGHT, pdf: false });
    y += PAGE_HEIGHT + PAGE_GAP;
  };
  for (const pdf of pdfPages) {
    while (y + PAGE_HEIGHT <= pdf.y) {
      addBlank();
    }
    pages.push({
      x: pdf.x,
      y: pdf.y,
      width: pdf.width,
      height: pdf.height,
      pdf: true,
    });
    y = Math.max(y, pdf.y + pdf.height + PAGE_GAP);
  }
  while (y < bottom) {
    addBlank();
  }
  const used = pages.length;
  addBlank();

  const last = pages[pages.length - 1];
  const x1 = Math.min(x, left);
  const y1 = Math.min(pages[0].y, top);
  return {
    pages,
    used,
    bounds: {
      x: x1,
      y: y1,
      width: Math.max(x + PAGE_WIDTH, right) - x1,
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
