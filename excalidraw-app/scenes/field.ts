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
/** what has no color of its own is painted as water */
export const WATER = "#a5d8ff";
/** how much of its shade the highest and the lowest place have */
const DEEP = 0.75;

type Color = readonly number[];
/**
 * The same hue, only deeper: as much is taken away from each, but the
 * strongest keeps most of it, so that a pale color doesn't turn grey.
 */
const darker = (base: Color): Color => {
  const most = Math.max(...base);
  const least = Math.min(...base);
  // pale colors have room to become fuller, greys stay greys
  const fuller = most - least > 8 ? 1.9 : 1;
  return base.map((part) =>
    Math.max(0, (most - (most - part) * fuller) * 0.72),
  );
};
/**
 * What is low is its own color, darker, and what is high the same, lighter:
 * so it is seen what it is, however it moves.
 */
export const shadesOf = (color: string) => {
  const [, hex] = /^#([0-9a-f]{6})/i.exec(color) ?? [...["", WATER.slice(1)]];
  const base = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return {
    low: darker(base),
    high: base.map((part) => part + (255 - part) * 0.8) as Color,
  };
};

export type FieldPainter = {
  paint(
    painter: CanvasRenderingContext2D,
    box: Box,
    reckon: (columns: number, rows: number) => Float32Array,
    /** its own color, as it is seen on this paper */
    color: string,
    /** nothing is painted below yet */
    isBare: boolean,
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
    paint: (painter, box, reckon, color, isBare) => {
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
      const { low, high } = shadesOf(color);
      for (let i = 0; i < spots.length; i++) {
        const shade = spots[i] < 0 ? low : high;
        for (let k = 0; k < 3; k++) {
          data[4 * i + k] = shade[k];
        }
        data[4 * i + 3] = 255 * DEEP * Math.abs(spots[i]);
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
      if (isBare) {
        painter.fillStyle = color;
        painter.fillRect(box.x, box.y, box.width, box.height);
      }
      painter.imageSmoothingEnabled = true;
      painter.drawImage(canvas, box.x, box.y, box.width, box.height);
      painter.restore();
    },
  };
};
