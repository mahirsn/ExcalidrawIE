/** The page at a place of the drawing, or null: also where there are none. */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { appJotaiStore } from "../app-jotai";

import { layoutPages } from "./layout";
import { pageSettingsAtom } from "./state";

import type { Page } from "./layout";

export const pageAt = (
  api: ExcalidrawImperativeAPI,
  x: number,
  y: number,
): Page | null => {
  const { enabled, origin } = appJotaiStore.get(pageSettingsAtom);
  return enabled
    ? layoutPages(api.getSceneElements(), origin).pages.find(
        (page) =>
          x >= page.x &&
          x <= page.x + page.width &&
          y >= page.y &&
          y <= page.y + page.height,
      ) ?? null
    : null;
};
