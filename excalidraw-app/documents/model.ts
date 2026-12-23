import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppState } from "@excalidraw/excalidraw/types";

import type { PageSettings } from "../pages/state";
import type { Recording } from "../voice/timeline";

/** They all open in the same editor: only where paper is differs. */
export const DOCUMENT_TYPES = ["canvas", "paged", "pdf"] as const;
export type DocumentType = typeof DOCUMENT_TYPES[number];

export type DocumentMeta = {
  id: string;
  type: DocumentType;
  title: string;
  folderId: string | null;
  favorite: boolean;
  /** when it was put in the trash */
  trashedAt: number | null;
  createdAt: number;
  /** when its content last changed */
  updatedAt: number;
  openedAt: number;
  /** goes up with every change, for a sync to come */
  rev: number;
  /** null: it is a plain canvas, and pages were never turned on */
  pages: PageSettings | null;
  /** images on it, which are kept as long as it is */
  files: string[];
  /** PDFs its pages come from, now or since it was opened */
  assets?: string[];
  /** the PDF it was made from, as it came */
  pdf: { assetId: string; opened: boolean } | null;
  /** the PDF whose pages were being added when it was last seen */
  adding?: string | null;
  /** what was recorded while writing on it: files among the assets */
  voice?: Recording[];
  /** what is written on it, to search in */
  text: string;
  /** the live session it was last in */
  room: string | null;
};

/** What the editor remembers of the view of one drawing. */
export type DocumentView = Partial<
  Pick<
    AppState,
    | "scrollX"
    | "scrollY"
    | "zoom"
    | "viewBackgroundColor"
    | "gridSize"
    | "gridStep"
    | "gridModeEnabled"
  >
>;

export type DocumentScene = {
  id: string;
  elements: readonly ExcalidrawElement[];
  /** null until it is first shown */
  view: DocumentView | null;
};

export type Folder = {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
};

export type Asset = { id: string; blob: Blob; createdAt?: number };

export const assetsOf = (meta: DocumentMeta) => [
  ...new Set([
    ...(meta.assets ?? []),
    ...(meta.pdf ? [meta.pdf.assetId] : []),
    ...(meta.voice ?? []).map(({ id }) => id),
  ]),
];

export const newDocumentId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

export const createMeta = (
  props: Partial<DocumentMeta> & Pick<DocumentMeta, "type" | "title">,
): DocumentMeta => {
  const now = Date.now();
  return {
    id: newDocumentId(),
    folderId: null,
    favorite: false,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
    openedAt: now,
    rev: 1,
    pages: null,
    files: [],
    pdf: null,
    text: "",
    room: null,
    ...props,
  };
};

const MAX_TEXT = 20_000;

/** What a list needs to know of a drawing without loading it. */
export const summarize = (elements: readonly ExcalidrawElement[]) => {
  const files = new Set<string>();
  const assets = new Set<string>();
  let text = "";
  for (const element of elements) {
    if (element.type === "image" && element.fileId) {
      files.add(element.fileId);
    } else if (typeof element.customData?.mmsPage?.asset === "string") {
      assets.add(element.customData.mmsPage.asset);
    } else if (element.type === "text" && text.length < MAX_TEXT) {
      text += `${element.originalText ?? element.text}\n`;
    }
  }
  return {
    files: [...files],
    assets: [...assets],
    text: text.slice(0, MAX_TEXT),
  };
};
