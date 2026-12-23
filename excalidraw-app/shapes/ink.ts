import type { ExcalidrawFreeDrawElement } from "@excalidraw/element/types";

/** How thick the pen's ink is: the editor's numbers (element/src/shape.ts). */
export const inkWidth = ({
  strokeWidth,
  strokeOptions,
  pressures,
}: ExcalidrawFreeDrawElement) => {
  if (strokeOptions?.variability === "constant") {
    return strokeWidth * 2 * 1.4;
  }
  const pressure = pressures.length
    ? pressures.reduce((sum, value) => sum + value, 0) / pressures.length
    : 0.5;
  const share = Math.sin(((0.5 - 0.6 * (0.5 - pressure)) * Math.PI) / 2);
  return strokeWidth * 2 * 4.25 * share;
};
