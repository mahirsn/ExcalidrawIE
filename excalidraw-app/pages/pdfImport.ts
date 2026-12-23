import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { randomId } from "@excalidraw/common";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { PAGE_GAP, PAGE_WIDTH } from "./layout";
import { getPdf, keepPdf, holdPdfFiles } from "./pdfFiles";
import { createPages } from "./record";
import { noteAdding } from "./unfinished";

import type { Layout } from "./layout";

/** What is asked for at a time: a page is small, a thousand take a while. */
const AT_ONCE = 32;

/**
 * Adds the pages of a PDF after the pages in use, and returns where they
 * begin. Only their sizes are read here; pages are drawn when they are seen.
 * `asset` is the file's name if it is kept already.
 */
export const importPdf = async (
  api: ExcalidrawImperativeAPI,
  file: Blob,
  layout: Layout,
  onProgress: (page: number, count: number) => void,
  asset?: string,
) => {
  const release = holdPdfFiles();
  let atEnd: (added: boolean) => void = () => {};
  let added = false;
  try {
    const id = asset ?? randomId();
    if (!asset) {
      await keepPdf(id, file);
      atEnd = await noteAdding(id);
    }
    const pdf = await getPdf(id);
    const start = layout.pages[layout.used] ?? layout.pages.at(-1)!;
    const top =
      layout.used < layout.pages.length
        ? start.y
        : start.y + start.height + PAGE_GAP;
    const middle = start.x + start.width / 2;
    let y = top;
    const pages: Parameters<typeof createPages>[0][number][] = [];
    for (let first = 1; first <= pdf.numPages; first += AT_ONCE) {
      onProgress(first, pdf.numPages);
      const some = await Promise.all(
        Array.from(
          { length: Math.min(AT_ONCE, pdf.numPages - first + 1) },
          (_, i) => pdf.getPage(first + i),
        ),
      );
      if (api.isDestroyed) {
        throw new Error("The document was closed");
      }
      for (const page of some) {
        const natural = page.getViewport({ scale: 1 });
        const height = Math.round(
          (PAGE_WIDTH * natural.height) / natural.width,
        );
        pages.push({
          x: middle - PAGE_WIDTH / 2,
          y,
          width: PAGE_WIDTH,
          height,
          background: {
            kind: "pdf",
            asset: id,
            number: page.pageNumber,
            rotation: 0,
          },
          bookmark: false,
        });
        y += height + PAGE_GAP;
      }
    }
    api.updateScene({
      elements: [
        ...createPages(pages),
        ...api.getSceneElementsIncludingDeleted(),
      ],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    added = true;
    return top;
  } finally {
    atEnd(added);
    release();
  }
};
