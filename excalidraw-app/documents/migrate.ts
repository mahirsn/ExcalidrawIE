import type { ExcalidrawElement } from "@excalidraw/element/types";

import { STORAGE_KEYS } from "../app_constants";
import { loadGlobalPages } from "../pages/state";

import { documentMessages } from "./messages";
import { createMeta, summarize } from "./model";
import { documentStore } from "./store";

import type { DocumentView } from "./model";

const DONE_KEY = "mms-documents-ready";
/** always the same, so that two tabs don't make two of it */
const ID = "first-drawing";

/**
 * The one drawing there was before documents becomes the first of them. What
 * was stored stays where it is.
 */
export const migrate = async () => {
  // fails where the browser keeps nothing
  await documentStore.list();
  if (localStorage.getItem(DONE_KEY)) {
    return;
  }
  const saved = localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS);
  let elements: ExcalidrawElement[] = [];
  let view: DocumentView = {};
  try {
    elements = (JSON.parse(saved ?? "[]") as ExcalidrawElement[]).filter(
      (element) => !element.isDeleted,
    );
    const state = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_STATE) ?? "{}",
    );
    view = {
      scrollX: state.scrollX,
      scrollY: state.scrollY,
      zoom: state.zoom,
      viewBackgroundColor: state.viewBackgroundColor,
      gridSize: state.gridSize,
      gridStep: state.gridStep,
      gridModeEnabled: state.gridModeEnabled,
    };
  } catch (error) {
    // unreadable for Excalidraw too; it stays in the storage
    console.error(error);
  }
  if (elements.length && !(await documentStore.get(ID))) {
    const pages = loadGlobalPages();
    await documentStore.create(
      createMeta({
        id: ID,
        type: pages.enabled ? "paged" : "canvas",
        title: documentMessages().firstDrawing,
        pages,
        ...summarize(elements),
      }),
      {
        id: ID,
        elements,
        view: JSON.parse(JSON.stringify(view)) as DocumentView,
      },
    );
  }
  try {
    localStorage.setItem(DONE_KEY, "1");
  } catch {
    // full: the next start finds the document there
  }
};
