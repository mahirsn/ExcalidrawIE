import { exportScene, getCommonBounds } from "@excalidraw/excalidraw";
import { restoreElements } from "@excalidraw/excalidraw/data/restore";

import type {
  ExcalidrawElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";

import { layoutPages } from "../pages/layout";
import { holdPdfFiles } from "../pages/pdfFiles";
import { drawPage, withoutSimulations } from "../pages/pdfExport";

import type { PageSettings } from "../pages/state";

const SIZE = 480;

/** A small picture: of the first page, or of the whole drawing. */
export const makeThumbnail = async (
  all: readonly ExcalidrawElement[],
  files: BinaryFiles,
  pages: PageSettings | null,
  background: string | undefined,
) => {
  const elements = withoutSimulations(
    restoreElements(all, null) as NonDeletedExcalidrawElement[],
  );
  let canvas: HTMLCanvasElement;
  if (pages?.enabled) {
    const release = holdPdfFiles();
    const [page] = layoutPages(elements, pages.origin).pages;
    const scale = SIZE / Math.max(page.width, page.height);
    canvas = await drawPage(
      page,
      elements,
      files,
      pages.paper,
      background,
      scale,
    ).finally(release);
  } else {
    if (!elements.length) {
      return null;
    }
    const [x1, y1, x2, y2] = getCommonBounds(elements);
    canvas = await exportScene({
      type: "canvas",
      data: { elements, files },
      config: {
        padding: 16,
        scale: Math.min(1, SIZE / Math.max(x2 - x1, y2 - y1, 1)),
        canvasBackgroundColor: background || "#fff",
      },
    });
  }
  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.8),
  );
};
