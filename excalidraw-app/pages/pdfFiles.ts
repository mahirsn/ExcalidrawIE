/**
 * The PDF files pages come from. They are read where they are kept, piece by
 * piece as pages need it, and are open as long as somebody uses them.
 */
import { usesDocuments } from "../documents/session";
import { documentStore } from "../documents/store";

import type { Background } from "./record";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

export type PdfBackground = Extract<Background, { kind: "pdf" }>;

export class MissingPdfError extends Error {}

const files = new Map<string, Promise<PDFDocumentProxy>>();
let users = 0;

/** where the browser keeps nothing, files last as long as the page */
const inMemory = new Map<string, Blob>();

export const keepPdf = async (id: string, blob: Blob) => {
  if (usesDocuments()) {
    await documentStore.putAsset({ id, blob, createdAt: Date.now() });
  } else {
    inMemory.set(id, blob);
  }
  arrivals.forEach((listener) => listener(id));
};

const arrivals = new Set<(id: string) => void>();

/** Tells when a file is there that may have been missing. */
export const onPdfArrival = (listener: (id: string) => void) => {
  arrivals.add(listener);
  return () => {
    arrivals.delete(listener);
  };
};

export const findPdf = async (id: string) =>
  usesDocuments()
    ? (await documentStore.loadAsset(id))?.blob
    : inMemory.get(id);

const load = async (id: string) => {
  const blob = await findPdf(id);
  if (!blob) {
    throw new MissingPdfError();
  }
  const { openPdf } = await import("./pdfjs");
  return openPdf(blob);
};

export const getPdf = (id: string) => {
  let file = files.get(id);
  if (!file) {
    file = load(id);
    files.set(id, file);
    file.catch(() => files.delete(id));
  }
  return file;
};

/** Files stay open until the last user lets go. */
export const holdPdfFiles = () => {
  users++;
  let using = true;
  return () => {
    if (using && --users === 0) {
      for (const file of files.values()) {
        file.then((pdf) => pdf.loadingTask.destroy()).catch(() => {});
      }
      files.clear();
    }
    using = false;
  };
};

/**
 * Starts drawing a page, or the part of it at `part`, `scale` pixels to a
 * unit of the page's width on the canvas.
 */
export const drawPdfPage = async (
  canvas: HTMLCanvasElement,
  { asset, number, rotation }: PdfBackground,
  width: number,
  scale: number,
  part: { x: number; y: number } = { x: 0, y: 0 },
): Promise<RenderTask> => {
  const page = await (await getPdf(asset)).getPage(number);
  const turn = (page.rotate + rotation) % 360;
  const natural = page.getViewport({ scale: 1, rotation: turn });
  const viewport = page.getViewport({
    scale: (width / natural.width) * scale,
    rotation: turn,
    offsetX: -part.x * scale,
    offsetY: -part.y * scale,
  });
  const task = page.render({ canvas, viewport, background: "#fff" });
  task.promise.then(
    () => page.cleanup(),
    () => {},
  );
  return task;
};
