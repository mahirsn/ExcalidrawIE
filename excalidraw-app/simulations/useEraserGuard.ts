import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { isSimulationElement } from "./model";

/**
 * The eraser removes the ink on a simulation, not the simulation: they are
 * locked while it is in use. The mark in `customData` tells our lock from
 * the user's own, also after a reload in the middle of erasing.
 */
export const useEraserGuard = (api: ExcalidrawImperativeAPI | null) => {
  const { activeTool, isLoading } = useUIAppState();
  const erasing = activeTool.type === "eraser";

  useEffect(() => {
    if (!api || isLoading) {
      return;
    }
    let changed = false;
    const elements = api.getSceneElementsIncludingDeleted().map((el) => {
      if (!isSimulationElement(el) || el.isDeleted) {
        return el;
      }
      const { eraserLock, ...customData } = el.customData;
      if (erasing ? el.locked : !eraserLock) {
        return el;
      }
      changed = true;
      return newElementWith(el, {
        locked: erasing,
        customData: erasing ? { ...customData, eraserLock: true } : customData,
      });
    });
    if (changed) {
      api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
    }
  }, [api, erasing, isLoading]);
};
