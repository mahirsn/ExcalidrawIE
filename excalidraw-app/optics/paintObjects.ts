/** The images of objects, and what a book draws around them. */
import { amountOf } from "./model";

import type { XY } from "./surfaces";
import type { Light, Thing } from "./trace";

export const IMAGE = "#9c36b5";

const written = (value: number, digits: number) =>
  String(Number(value.toFixed(digits))).replace("-", "−");

export const paintObjects = (
  painter: CanvasRenderingContext2D,
  things: readonly Thing[],
  light: Light,
  /** screen pixels for a unit */
  unit: number,
  dark: boolean,
) => {
  const objects = things.filter(({ optics }) => optics.is === "object");
  if (!objects.length) {
    return;
  }
  const px = 1 / unit;
  const ink = dark ? "#ced4da" : "#495057";
  const isOn = (key: "axis" | "foci" | "names" | "extends" | "image") =>
    objects.some(({ optics }) => amountOf(optics, key) >= 0.5);
  const line = (from: XY, to: XY) => {
    painter.beginPath();
    painter.moveTo(...from);
    painter.lineTo(...to);
    painter.stroke();
  };
  const say = (text: string, [x, y]: XY, color: string) => {
    painter.strokeStyle = dark ? "#121212" : "#ffffff";
    painter.lineWidth = 3 * px;
    painter.strokeText(text, x, y);
    painter.fillStyle = color;
    painter.fillText(text, x, y);
  };
  painter.save();
  painter.font = `${13 * px}px sans-serif`;
  painter.textAlign = "center";
  painter.textBaseline = "top";
  painter.lineJoin = "round";
  painter.globalAlpha = 1;

  for (const { at, way, foci, center, thing } of light.marks) {
    const own = [
      ...foci,
      ...(center ? [center] : []),
      ...light.images.flatMap(({ through, tip }) =>
        through === thing && tip ? [tip] : [],
      ),
      ...objects.map(({ points }) => points[0]),
    ].map(([x, y]) => (x - at[0]) * way[0] + (y - at[1]) * way[1]);
    const far = (by: number): XY => [at[0] + way[0] * by, at[1] + way[1] * by];
    if (isOn("axis")) {
      painter.strokeStyle = ink;
      painter.lineWidth = px;
      painter.setLineDash([10 * px, 4 * px, 2 * px, 4 * px]);
      line(
        far(Math.max(-5000, Math.min(-60, ...own) - 40)),
        far(Math.min(5000, Math.max(60, ...own) + 40)),
      );
      painter.setLineDash([]);
    }
    const isLens = things.some(
      ({ id, optics }) => id === thing && optics.is === "lens",
    );
    const dots = isOn("foci")
      ? [
          ...foci.map((place) => ["F", place] as const),
          ...(isLens
            ? foci.map(
                ([x, y]) => ["2F", [2 * x - at[0], 2 * y - at[1]]] as const,
              )
            : []),
          ...(center ? [["C", center] as const] : []),
        ]
      : [];
    for (const [name, [x, y]] of dots) {
      painter.fillStyle = ink;
      painter.beginPath();
      painter.arc(x, y, 3 * px, 0, 2 * Math.PI);
      painter.fill();
      if (isOn("names")) {
        say(name, [x, y + 6 * px], ink);
      }
    }
  }

  for (const { id, optics } of objects) {
    if (amountOf(optics, "extends") < 0.5) {
      continue;
    }
    // back to where light seems to come from: nothing is there
    painter.globalAlpha = 0.5;
    painter.strokeStyle = IMAGE;
    painter.lineWidth = 1.5 * px;
    painter.setLineDash([6 * px, 6 * px]);
    const done = new Set<string>();
    for (const { source, passed, from, to, ray, isOfFoot } of light.pieces) {
      const key = `${ray} ${passed?.join()}`;
      if (source !== id || !passed?.length || done.has(key)) {
        continue;
      }
      done.add(key);
      const image = light.images.find(
        (one) => one.source === id && one.through === passed[passed.length - 1],
      );
      const place = isOfFoot ? image?.foot : image?.tip;
      if (!image || image.isReal || !place) {
        continue;
      }
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      const way: XY = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
      const back =
        (place[0] - from[0]) * way[0] + (place[1] - from[1]) * way[1];
      line(from, [from[0] + way[0] * back, from[1] + way[1] * back]);
    }
    painter.setLineDash([]);
    painter.globalAlpha = 1;
  }

  for (const image of light.images) {
    const own = objects.find(({ id }) => id === image.source)!;
    const isNamed = amountOf(own.optics, "names") >= 0.5;
    if (amountOf(own.optics, "image") < 0.5) {
      continue;
    }
    const { tip, foot, isReal, times } = image;
    if (!tip) {
      const mark = light.marks.find(({ thing }) => thing === image.through);
      if (mark && isNamed) {
        say("∞", [mark.at[0], mark.at[1] + 8 * px], IMAGE);
      }
      continue;
    }
    const from = foot ?? tip;
    const long = Math.hypot(tip[0] - from[0], tip[1] - from[1]);
    painter.strokeStyle = IMAGE;
    painter.lineWidth = 2.5 * px;
    painter.setLineDash(isReal ? [] : [7 * px, 5 * px]);
    line(from, tip);
    painter.setLineDash([]);
    if (long > px) {
      const [ux, uy] = [(tip[0] - from[0]) / long, (tip[1] - from[1]) / long];
      const head = Math.min(12 * px, long / 2);
      for (const side of [-0.5, 0.5]) {
        line(tip, [
          tip[0] - head * (ux - uy * side),
          tip[1] - head * (uy + ux * side),
        ]);
      }
    }
    if (isNamed && image.image !== null) {
      const below = tip[1] >= from[1] ? tip : from;
      say(
        `${written(image.image, 1)} cm${
          times === null ? "" : `  ×${written(times, 2)}`
        }`,
        // on the axis are the names of the foci
        [below[0], below[1] + (below === tip ? 8 : 24) * px],
        IMAGE,
      );
    }
  }
  painter.restore();
};
