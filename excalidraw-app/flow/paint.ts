/** Paints liquids that flow where they are now, in the colors they were given. */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { matterFrom, readMatter } from "../matter/model";
import { presetOf } from "../matter/presets";

import type { FlowPlay } from "./inScene";

/** units of the drawing for a metre */
const METRE = 100;
const WATER = matterFrom({ of: "water" });

const colorOf = (element: ExcalidrawElement) =>
  element.backgroundColor === "transparent"
    ? presetOf((readMatter(element) ?? WATER).of ?? undefined)?.color ??
      "#a5d8ff"
    : element.backgroundColor;

export const paintFlow = (
  painter: CanvasRenderingContext2D,
  flow: FlowPlay,
  elementOf: (id: string) => ExcalidrawElement | undefined,
  inTheme: (color: string) => string,
  /** by its warmth and what is in it: 0 to 100 of a color over its own */
  tintsOf: (id: string) => { color: string; opacity: number }[] = () => [],
) => {
  const before = painter.globalAlpha;
  for (const { of, outlines } of flow.surfaces()) {
    const element = elementOf(flow.ids[of]);
    if (!element) {
      continue;
    }
    painter.globalAlpha = (before * element.opacity) / 100;
    painter.fillStyle = inTheme(colorOf(element));
    painter.beginPath();
    for (const points of outlines) {
      points.forEach(([x, y], i) =>
        i
          ? painter.lineTo(x * METRE, y * METRE)
          : painter.moveTo(x * METRE, y * METRE),
      );
      painter.closePath();
    }
    // what is in the middle of it, and isn't of it, goes the other way round
    painter.fill("nonzero");
    for (const tint of tintsOf(flow.ids[of])) {
      const own = painter.globalAlpha;
      painter.globalAlpha = (own * tint.opacity) / 100;
      painter.fillStyle = inTheme(tint.color);
      painter.fill("nonzero");
      painter.globalAlpha = own;
    }
    if (element.strokeColor !== "transparent") {
      painter.strokeStyle = inTheme(element.strokeColor);
      painter.lineWidth = 1;
      painter.stroke();
    }
  }
  painter.globalAlpha = before;
};
