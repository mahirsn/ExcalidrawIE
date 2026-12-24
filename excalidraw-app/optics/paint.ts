/** Light on a canvas: rays in their colors, and the images they make. */
import { imagesIn } from "./measure";
import { COLORS } from "./trace";

import type { XY } from "./surfaces";
import type { Light, Piece, Thing } from "./trace";

/** what light looks like that nobody gave a color, on paper and on black */
const WHITE = ["#f08c00", "#fff3bf"] as const;
const IMAGE = "#9c36b5";
/** weaker than this is painted as if it were that weak, to be seen at all */
const FAINT = 0.12;

/** About how a wavelength looks; it is no measure of color. */
export const colorOf = (wavelength: number, dark: boolean) => {
  if (!wavelength) {
    return WHITE[dark ? 1 : 0];
  }
  // violet at 400, red at 660
  const share = Math.min(1, Math.max(0, (660 - wavelength) / 260));
  const hue = wavelength > 585 ? (660 - wavelength) * 0.65 : 45 + share * 230;
  return `hsl(${Math.round(hue)} 95% ${dark ? 65 : 45}%)`;
};

const line = (painter: CanvasRenderingContext2D, from: XY, to: XY) => {
  painter.beginPath();
  painter.moveTo(...from);
  painter.lineTo(...to);
  painter.stroke();
};

export const paintLight = (
  painter: CanvasRenderingContext2D,
  things: readonly Thing[],
  light: Light,
  /** screen pixels for a unit */
  unit: number,
  dark: boolean,
) => {
  painter.save();
  painter.lineCap = "butt";
  painter.lineWidth = Math.max(1.5, 1.2 / unit);
  // many rays of one source each have little of its light
  const strongest = new Map<string, number>();
  for (const { source, intensity } of light.pieces) {
    strongest.set(source, Math.max(strongest.get(source) ?? 0, intensity));
  }
  const seen = ({ source, intensity, wavelength }: Piece) => {
    const most = strongest.get(source)! / (wavelength ? COLORS.length / 4 : 1);
    return Math.min(1, Math.max(FAINT, Math.sqrt(intensity / most)));
  };
  painter.globalCompositeOperation = dark ? "screen" : "multiply";
  for (const piece of light.pieces) {
    painter.globalAlpha = seen(piece);
    painter.strokeStyle = colorOf(piece.wavelength, dark);
    line(painter, piece.from, piece.to);
  }
  painter.globalCompositeOperation = "source-over";

  for (const { source, through, at, isReal } of imagesIn(things, light)) {
    const [x, y] = at;
    if (!isReal) {
      // where light seems to come from: nothing is there
      painter.globalAlpha = 0.45;
      painter.strokeStyle = IMAGE;
      painter.setLineDash([6, 6]);
      for (const piece of light.pieces) {
        if (piece.source === source && piece.after === through) {
          line(painter, piece.from, at);
        }
      }
      painter.setLineDash([]);
    }
    painter.globalAlpha = 1;
    painter.strokeStyle = IMAGE;
    painter.fillStyle = IMAGE;
    painter.beginPath();
    painter.arc(x, y, 5, 0, 2 * Math.PI);
    if (isReal) {
      painter.fill();
    } else {
      painter.stroke();
    }
  }
  painter.restore();
};
