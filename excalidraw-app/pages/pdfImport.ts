import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  getDataURL,
} from "@excalidraw/excalidraw";
import { randomId } from "@excalidraw/common";

import type { FileId } from "@excalidraw/element/types";
import type {
  BinaryFileData,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { PAGE_GAP, PAGE_WIDTH } from "./layout";
import { openPdf } from "./pdfjs";

import type { Layout } from "./layout";

/** Pixels per scene unit of the page pictures. */
const SCALE = 2;
/** A very long page (a receipt, a web page) gets fewer. */
const MAX_PIXELS = 8_000_000;

/** Adds the pages of a PDF after the pages in use, and returns the first. */
export const importPdf = async (
  api: ExcalidrawImperativeAPI,
  file: Blob,
  layout: Layout,
  onProgress: (page: number, count: number) => void,
) => {
  const pdf = await openPdf(new Uint8Array(await file.arrayBuffer()));
  try {
    const { x, y: top } = layout.pages[layout.used];
    let y = top;
    const files: BinaryFileData[] = [];
    const pages: Parameters<typeof convertToExcalidrawElements>[0] & object[] =
      [];
    const canvas = document.createElement("canvas");
    for (let number = 1; number <= pdf.numPages; number++) {
      onProgress(number, pdf.numPages);
      const page = await pdf.getPage(number);
      const natural = page.getViewport({ scale: 1 });
      const height = Math.round((PAGE_WIDTH * natural.height) / natural.width);
      const scale = Math.min(
        SCALE,
        Math.sqrt(MAX_PIXELS / (PAGE_WIDTH * height)),
      );
      const viewport = page.getViewport({
        scale: (PAGE_WIDTH / natural.width) * scale,
      });
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport, background: "#fff" }).promise;
      page.cleanup();
      if (api.isDestroyed) {
        throw new Error("The document was closed");
      }
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error("toBlob"))),
          "image/jpeg",
          0.88,
        ),
      );
      const id = randomId() as FileId;
      files.push({
        id,
        dataURL: await getDataURL(blob),
        mimeType: "image/jpeg",
        created: Date.now(),
      });
      pages.push({
        type: "image",
        fileId: id,
        x,
        y,
        width: PAGE_WIDTH,
        height,
        locked: true,
        customData: { mmsPage: true },
      });
      y += height + PAGE_GAP;
    }
    canvas.width = canvas.height = 0;

    api.addFiles(files);
    api.updateScene({
      elements: [
        ...convertToExcalidrawElements(pages),
        ...api.getSceneElementsIncludingDeleted(),
      ],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    return top;
  } finally {
    await pdf.loadingTask.destroy();
  }
};
