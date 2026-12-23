/**
 * A dashed stroke while it is drawn: the editor draws it in one piece on a
 * canvas of its own, which is hidden for as long, and the dashes lie there.
 */
import { applyDarkModeFilter } from "@excalidraw/excalidraw";

import type { ExcalidrawFreeDrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { inkWidth } from "../shapes/ink";

const HIDING = "mms-dashing";

/** Returns what ends it. */
export const previewDashes = (
  api: ExcalidrawImperativeAPI,
  container: HTMLElement,
  id: string,
  lengthsOf: (stroke: ExcalidrawFreeDrawElement) => number[],
) => {
  const canvas = document.createElement("canvas");
  canvas.className = "mms-dash-preview";
  const context = canvas.getContext("2d");
  let frame = 0;

  const draw = () => {
    const state = api.getAppState();
    const { newElement, width, height, scrollX, scrollY, zoom, theme } = state;
    // it may become a shape under the pen
    const stroke =
      newElement?.id === id && newElement.type === "freedraw"
        ? newElement
        : null;
    container.classList.toggle(HIDING, !!stroke);
    const scale = window.devicePixelRatio;
    if (canvas.width !== Math.round(width * scale)) {
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    if (context) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (stroke) {
        const unit = scale * zoom.value;
        context.setTransform(
          unit,
          0,
          0,
          unit,
          (stroke.x + scrollX) * unit,
          (stroke.y + scrollY) * unit,
        );
        context.globalAlpha = stroke.opacity / 100;
        context.strokeStyle =
          theme === "dark"
            ? applyDarkModeFilter(stroke.strokeColor)
            : stroke.strokeColor;
        context.lineWidth = inkWidth(stroke);
        context.lineCap = "round";
        context.lineJoin = "round";
        context.setLineDash(lengthsOf(stroke));
        context.beginPath();
        for (const [x, y] of stroke.points) {
          context.lineTo(x, y);
        }
        context.stroke();
      }
    }
    frame = requestAnimationFrame(draw);
  };

  container.append(canvas);
  draw();
  return () => {
    // until the pieces are painted
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        cancelAnimationFrame(frame);
        canvas.remove();
        container.classList.remove(HIDING);
      }),
    );
  };
};
