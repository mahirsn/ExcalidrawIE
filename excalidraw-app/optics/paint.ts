/** Light on a canvas: rays in their colors, and the images they make. */
import { imagesOfSources } from "./measure";
import { amountOf } from "./model";
import { IMAGE, paintObjects } from "./paintObjects";
import { alongArc } from "./surfaces";
import { COLORS } from "./trace";

import type { XY } from "./surfaces";
import type { Light, Meeting, Piece, Thing } from "./trace";

/** what light looks like that nobody gave a color, on paper and on black */
const WHITE = ["#f08c00", "#fff3bf"] as const;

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

/** Where light leaves a source: a ring when it is off. */
const paintSource = (
  painter: CanvasRenderingContext2D,
  { points, optics }: Thing,
  unit: number,
  dark: boolean,
) => {
  const [x, y] = points[points.length - 1];
  const isOn = amountOf(optics, "on") >= 0.5;
  const color = colorOf(amountOf(optics, "wavelength"), dark);
  painter.beginPath();
  painter.arc(x, y, Math.max(3.5, 3 / unit), 0, 2 * Math.PI);
  painter.fillStyle = isOn ? color : dark ? "#121212" : "#ffffff";
  painter.strokeStyle = isOn ? color : "#868e96";
  painter.fill();
  painter.stroke();
};

/** Strokes on the dark back of a mirror, as in a book. */
const paintBack = (
  painter: CanvasRenderingContext2D,
  { points, optics }: Thing,
) => {
  const side = Math.round(amountOf(optics, "side"));
  const path = alongArc(points);
  painter.strokeStyle = "#868e96";
  let rest = 5;
  path.slice(1).forEach(([bx, by], i) => {
    const [ax, ay] = path[i];
    const long = Math.hypot(bx - ax, by - ay);
    const [dx, dy] = [(bx - ax) / (long || 1), (by - ay) / (long || 1)];
    for (; rest < long; rest += 10) {
      const at: XY = [ax + dx * rest, ay + dy * rest];
      line(painter, at, [
        at[0] - (dy * side + dx * 0.6) * 7,
        at[1] + (dx * side - dy * 0.6) * 7,
      ]);
    }
    rest -= long;
  });
};

const written = (value: number) => String(Number(value.toFixed(1)));

/** The normal, the angles from it, and the two indices. */
const paintMeeting = (
  painter: CanvasRenderingContext2D,
  { at, normal, comes, returns, goesOn, from, into }: Meeting,
  unit: number,
  dark: boolean,
) => {
  const long = 46 / unit;
  const spot = (along: number, across = 0): XY => [
    at[0] + normal[0] * along * long - normal[1] * across * long,
    at[1] + normal[1] * along * long + normal[0] * across * long,
  ];
  painter.strokeStyle = dark ? "#adb5bd" : "#495057";
  painter.lineWidth = 1 / unit;
  painter.setLineDash([5 / unit, 4 / unit]);
  line(painter, spot(1), spot(-1));
  painter.setLineDash([]);
  painter.font = `${12 / unit}px sans-serif`;
  painter.textAlign = "center";
  painter.textBaseline = "middle";
  painter.lineJoin = "round";
  const say = (text: string, [x, y]: XY) => {
    painter.strokeStyle = dark ? "#121212" : "#ffffff";
    painter.lineWidth = 3 / unit;
    painter.strokeText(text, x, y);
    painter.fillStyle = dark ? "#dee2e6" : "#343a40";
    painter.fillText(text, x, y);
  };
  const isBent = from !== into;
  say(
    `${written(comes)}°${returns !== null && isBent ? " ↩" : ""}${
      isBent ? `  n=${Number(from.toFixed(3))}` : ""
    }`,
    spot(1.25),
  );
  if (isBent || goesOn !== null) {
    say(
      `${goesOn === null ? "" : `${written(goesOn)}°  `}n=${Number(
        into.toFixed(3),
      )}`,
      spot(-1.25),
    );
  }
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
  painter.globalAlpha = 1;
  for (const thing of things) {
    if (thing.optics.is === "source") {
      paintSource(painter, thing, unit, dark);
    } else if (
      thing.optics.is === "mirror" &&
      Math.round(amountOf(thing.optics, "side"))
    ) {
      paintBack(painter, thing);
    }
  }

  for (const { source, through, at, isReal } of imagesOfSources(
    things,
    light,
  )) {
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
  paintObjects(painter, things, light, unit, dark);
  // light finds no inside there: the edge has to be closed
  painter.strokeStyle = "#e03131";
  painter.lineWidth = 2 / unit;
  for (const [x, y] of things.flatMap(({ open }) => open ?? [])) {
    painter.beginPath();
    painter.arc(x, y, 9 / unit, 0, 2 * Math.PI);
    painter.stroke();
  }
  if (light.isCut) {
    const first = things.find(({ optics }) => optics.is === "source");
    if (first) {
      const [x, y] = first.points[first.points.length - 1];
      painter.font = `${13 / unit}px sans-serif`;
      painter.textAlign = "center";
      painter.textBaseline = "bottom";
      painter.lineJoin = "round";
      painter.strokeStyle = dark ? "#121212" : "#ffffff";
      painter.lineWidth = 3 / unit;
      const text = document.documentElement.lang.startsWith("tr")
        ? "Işığın bir kısmı hesaplanmadı"
        : "Some of the light was left out";
      painter.strokeText(text, x, y - 12 / unit);
      painter.fillStyle = "#e03131";
      painter.fillText(text, x, y - 12 / unit);
    }
  }
  light.meetings.forEach((one) => paintMeeting(painter, one, unit, dark));
  painter.restore();
};
