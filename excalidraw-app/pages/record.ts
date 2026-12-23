/**
 * Pages that are stored in the drawing: a locked line nobody sees, as large
 * as the page, whose `customData.mmsPage` says what paper it is. Being an
 * element, a page is undone, shared and backed up with what is on it. (A
 * line, because nothing ties to one or writes in it.)
 */
import {
  convertToExcalidrawElements,
  newElementWith,
} from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { PAPERS } from "./state";

import type { Rect } from "./layout";
import type { Paper } from "./state";

export type Rotation = 0 | 90 | 180 | 270;

export type Background =
  /** null: what is chosen for the whole document */
  | { kind: "paper"; paper: Paper | null }
  /** a page of a PDF file, drawn from the file when it is in view */
  | { kind: "pdf"; asset: string; number: number; rotation: Rotation }
  /** a page of a PDF as a picture on the canvas: from before v0.10 */
  | { kind: "picture" };

export type PageRecord = { background: Background; bookmark: boolean };

/** What an element says of a page; drawings may come from anywhere. */
export const readRecord = (element: ExcalidrawElement): PageRecord | null => {
  const data = element.customData?.mmsPage;
  if (!data) {
    return null;
  }
  if (element.type === "image") {
    return { background: { kind: "picture" }, bookmark: false };
  }
  if (element.type !== "line" || typeof data !== "object") {
    return null;
  }
  const bookmark = data.bookmark === true;
  if (
    typeof data.asset === "string" &&
    Number.isInteger(data.number) &&
    data.number > 0
  ) {
    const rotation = [90, 180, 270].includes(data.rotation) ? data.rotation : 0;
    return {
      background: {
        kind: "pdf",
        asset: data.asset,
        number: data.number,
        rotation,
      },
      bookmark,
    };
  }
  return {
    background: {
      kind: "paper",
      paper: PAPERS.includes(data.paper) ? data.paper : null,
    },
    bookmark,
  };
};

export const isPdfPage = (element: ExcalidrawElement) => {
  const kind = readRecord(element)?.background.kind;
  return kind === "pdf" || kind === "picture";
};

export const writeRecord = ({ background, bookmark }: PageRecord) => ({
  mmsPage: {
    ...(background.kind === "pdf"
      ? {
          asset: background.asset,
          number: background.number,
          ...(background.rotation && { rotation: background.rotation }),
        }
      : { paper: background.kind === "paper" ? background.paper : null }),
    ...(bookmark && { bookmark }),
  },
});

export const createPages = (pages: readonly (Rect & PageRecord)[]) =>
  convertToExcalidrawElements(
    pages.map((page) => ({
      type: "line" as const,
      x: page.x,
      y: page.y,
      width: page.width,
      height: page.height,
      points: [
        [0, 0],
        [page.width, page.height],
      ] as any,
      strokeColor: "transparent",
      backgroundColor: "transparent",
      opacity: 0,
      roughness: 0,
      roundness: null,
      locked: true,
      customData: writeRecord(page),
    })),
  );

/**
 * Other paper for one page, or for all of them where `page` is null: then
 * none has its own any more, and what the document says counts.
 */
export const changePaper = (
  elements: readonly ExcalidrawElement[],
  page: (Rect & PageRecord & { id: string | null }) | null,
  paper: Paper | null,
): ExcalidrawElement[] => {
  const change = (element: ExcalidrawElement) => {
    const record = readRecord(element);
    return record?.background.kind === "paper" &&
      record.background.paper !== paper
      ? newElementWith(element, {
          customData: {
            ...element.customData,
            ...writeRecord({
              ...record,
              background: { kind: "paper", paper },
            }),
          },
        })
      : element;
  };
  if (page && !page.id) {
    return [
      ...createPages([{ ...page, background: { kind: "paper", paper } }]),
      ...elements,
    ];
  }
  return elements.map((element) =>
    !page || element.id === page.id ? change(element) : element,
  );
};

/** Pages stay locked, also when somebody unlocks everything. */
export const keepLocked = (elements: readonly ExcalidrawElement[]) =>
  elements.some(
    (element) => !element.locked && !element.isDeleted && readRecord(element),
  )
    ? elements.map((element) =>
        !element.locked && readRecord(element)
          ? newElementWith(element, { locked: true })
          : element,
      )
    : null;
