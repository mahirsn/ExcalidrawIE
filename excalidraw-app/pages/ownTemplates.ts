/**
 * Templates of one's own: PDF files whose pages can be added to any note.
 * They are kept on this device, apart from the notes: a note that uses one
 * has the file itself, also when the template is gone.
 */
import { randomId } from "@excalidraw/common";

import { PAGE_WIDTH } from "./layout";

export type OwnTemplate = {
  id: string;
  name: string;
  blob: Blob;
  /** how tall each page is, where all are as wide as a page of ours */
  heights: number[];
  /** the first page in the small */
  preview: Blob;
  createdAt: number;
};

const STORE = "templates";
const PREVIEW_WIDTH = 220;

const request = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const change = async <T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => Promise<T>,
) => {
  const opening = indexedDB.open("mms-templates", 1);
  opening.onupgradeneeded = () =>
    opening.result.createObjectStore(STORE, { keyPath: "id" });
  const db = await request(opening);
  try {
    const tx = db.transaction(STORE, mode);
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Nothing was saved"));
    });
    const result = await work(tx.objectStore(STORE));
    await done;
    return result;
  } finally {
    db.close();
  }
};

export const listTemplates = async () =>
  (
    await change("readonly", (store) => request<OwnTemplate[]>(store.getAll()))
  ).sort((a, b) => a.createdAt - b.createdAt);

/** One that was kept elsewhere; false when it is here already. */
export const restoreTemplate = (template: OwnTemplate) =>
  change("readwrite", async (store) => {
    if (await request(store.getKey(template.id))) {
      return false;
    }
    await request(store.add(template));
    return true;
  });

export const addTemplate = async (file: File) => {
  const { openPdf } = await import("./pdfjs");
  const pdf = await openPdf(file);
  try {
    const heights: number[] = [];
    let preview: Blob | null = null;
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const natural = page.getViewport({ scale: 1 });
      heights.push(Math.round((PAGE_WIDTH * natural.height) / natural.width));
      if (number === 1) {
        const viewport = page.getViewport({
          scale: PREVIEW_WIDTH / natural.width,
        });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport, background: "#fff" }).promise;
        preview = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve),
        );
      }
      page.cleanup();
    }
    if (!preview) {
      throw new Error("No picture of the first page");
    }
    const template: OwnTemplate = {
      id: randomId(),
      name: file.name.replace(/\.pdf$/i, "").slice(0, 120),
      // not the file itself: it may change or go
      blob: new Blob([await file.arrayBuffer()], { type: "application/pdf" }),
      heights,
      preview,
      createdAt: Date.now(),
    };
    await change("readwrite", (store) => request(store.add(template)));
  } finally {
    void pdf.loadingTask.destroy();
  }
};

export const renameTemplate = (id: string, name: string) =>
  change("readwrite", async (store) => {
    const template = await request<OwnTemplate | undefined>(store.get(id));
    if (template) {
      await request(store.put({ ...template, name }));
    }
  });

export const removeTemplate = (id: string) =>
  change("readwrite", (store) => request(store.delete(id)));
