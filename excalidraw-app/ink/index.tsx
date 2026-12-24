/** Keeps the ink opaque on what lies below the canvas (see layers.ts). */
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useLayoutEffect } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { onPaperChange } from "./clearPaper";
import { layInk } from "./layers";

import "./ink.scss";

const Layers = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const { container } = useExcalidrawContainer();
  useLayoutEffect(() => {
    const canvas = container?.querySelector<HTMLCanvasElement>("canvas.static");
    if (!container || !canvas) {
      return;
    }
    const takeBack = layInk(container, canvas, {
      elements: api.getSceneElements,
      state: api.getAppState,
    });
    // painted anew, with its paper or without
    const redraw = () =>
      api.updateScene({
        elements: api.getSceneElementsIncludingDeleted(),
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    redraw();
    const stop = onPaperChange(redraw);
    return () => {
      stop();
      takeBack();
    };
  }, [api, container]);
  return null;
};

export const Ink = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (excalidrawAPI ? <Layers api={excalidrawAPI} /> : null);
