/**
 * Paints what a formula says at every spot of a box: a wave, a potential.
 * The picture is a small one that the canvas makes larger; how small is up
 * to the device, which has only so much time for it in every frame.
 */
import type { Box } from "./shapes";

/** ms for all of a field in one frame */
const BUDGET = 5;
/** units of the drawing between two spots */
const FINEST = 3;
const COARSEST = 16;
/** low, middle, high */
const LOW = [25, 113, 194];
const HIGH = [224, 49, 49];

export type FieldPainter = {
  paint(
    painter: CanvasRenderingContext2D,
    box: Box,
    reckon: (columns: number, rows: number) => Float32Array,
    isDark: boolean,
  ): void;
  /** units between two spots, as it is now */
  spacing(): number;
};

export const createFieldPainter = (): FieldPainter => {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  let spacing = 6;
  let spent = 0;
  return {
    spacing: () => spacing,
    paint: (painter, box, reckon, isDark) => {
      if (!context) {
        return;
      }
      const columns = Math.max(8, Math.round(box.width / spacing));
      const rows = Math.max(8, Math.round(box.height / spacing));
      if (canvas.width !== columns || canvas.height !== rows) {
        canvas.width = columns;
        canvas.height = rows;
      }
      const before = performance.now();
      const spots = reckon(columns, rows);
      const image = context.createImageData(columns, rows);
      const { data } = image;
      const paper = isDark ? 18 : 255;
      for (let i = 0; i < spots.length; i++) {
        const share = Math.abs(spots[i]);
        const color = spots[i] < 0 ? LOW : HIGH;
        for (let k = 0; k < 3; k++) {
          data[4 * i + k] = paper + (color[k] - paper) * share;
        }
        data[4 * i + 3] = 255;
      }
      context.putImageData(image, 0, 0);
      const now = performance.now() - before;
      spent = spent ? spent * 0.9 + now * 0.1 : now;
      // half as far apart is four times the work: it changes in small steps
      if (spent > BUDGET && spacing < COARSEST) {
        spacing = Math.min(COARSEST, spacing * 1.15);
        spent = 0;
      } else if (spent < BUDGET / 3 && spacing > FINEST) {
        spacing = Math.max(FINEST, spacing / 1.15);
        spent = 0;
      }
      painter.save();
      painter.imageSmoothingEnabled = true;
      painter.drawImage(canvas, box.x, box.y, box.width, box.height);
      painter.restore();
    },
  };
};
