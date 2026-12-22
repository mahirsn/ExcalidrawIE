/**
 * What the drawing looks like, for agents that see: a plain picture, not the
 * editor's own rendering. Simulations show as boxes with their names.
 */
import { fileURLToPath } from "node:url";

import { Resvg } from "@resvg/resvg-js";

import { boundsOf, isSimulation } from "./elements.mjs";

/** servers often have no fonts of their own */
const FONT = {
  loadSystemFonts: false,
  fontFiles: [
    fileURLToPath(import.meta.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf")),
  ],
  defaultFontFamily: "DejaVu Sans",
};
const LONGEST = 1400;
/** a picture inside the drawing; anything else isn't put in */
const PICTURE = /^data:image\/(png|jpeg|gif|webp);base64,[a-z\d+/=]+$/i;
const COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,24})$/i;

const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[
        c
      ]),
  );
const num = (value) =>
  Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
const paint = (value) => (COLOR.test(value ?? "") ? value : "none");

const inkWidth = ({ type, strokeWidth, strokeOptions }) =>
  type !== "freedraw"
    ? strokeWidth
    : strokeWidth * (strokeOptions?.variability === "constant" ? 2.8 : 5);

const body = (element, picture) => {
  const [x, y, w, h] = ["x", "y", "width", "height"].map((k) =>
    num(element[k]),
  );
  const dash = { dashed: "8 6", dotted: "2 5" }[element.strokeStyle];
  const ink = `stroke="${paint(element.strokeColor)}" stroke-width="${num(
    inkWidth(element),
  )}" stroke-linecap="round" stroke-linejoin="round"${
    dash ? ` stroke-dasharray="${dash}"` : ""
  }`;
  const fill = `fill="${paint(element.backgroundColor)}"`;
  if (isSimulation(element)) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f1f3f5" stroke="#868e96" stroke-dasharray="6 4"/><text x="${
      x + w / 2
    }" y="${
      y + h / 2
    }" font-size="16" text-anchor="middle" fill="#495057">${escape(
      `Simulation: ${element.customData.simulation.title}`,
    )}</text>`;
  }
  switch (element.type) {
    case "rectangle":
    case "frame":
    case "stickynote":
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${
        element.roundness ? Math.min(w, h, 128) / 4 : 0
      }" ${fill} ${ink}/>`;
    case "ellipse":
      return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${
        h / 2
      }" ${fill} ${ink}/>`;
    case "diamond":
      return `<path d="M${x + w / 2} ${y}L${x + w} ${y + h / 2}L${x + w / 2} ${
        y + h
      }L${x} ${y + h / 2}Z" ${fill} ${ink}/>`;
    case "line":
    case "arrow":
    case "freedraw": {
      const points = element.points.map(([px, py]) => [
        num(element.x + px),
        num(element.y + py),
      ]);
      const path = `<path d="M${points.map((p) => p.join(" ")).join("L")}" ${
        element.polygon ? fill : 'fill="none"'
      } ${ink}/>`;
      const [from, to] = points.slice(-2);
      if (!element.endArrowhead || !to) {
        return path;
      }
      const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
      const side = (turn) =>
        `${num(to[0] - 14 * Math.cos(angle + turn))} ${num(
          to[1] - 14 * Math.sin(angle + turn),
        )}`;
      return `${path}<path d="M${side(0.45)}L${to.join(" ")}L${side(
        -0.45,
      )}" fill="none" ${ink}/>`;
    }
    case "text": {
      const anchor = { center: "middle", right: "end" }[element.textAlign];
      const at = { middle: x + w / 2, end: x + w }[anchor] ?? x;
      const step = element.fontSize * (element.lineHeight || 1.25);
      return String(element.text)
        .split("\n")
        .map(
          (line, i) =>
            `<text x="${num(at)}" y="${num(
              y + step * i + element.fontSize,
            )}" font-size="${num(element.fontSize)}" text-anchor="${
              anchor ?? "start"
            }" fill="${paint(element.strokeColor)}">${escape(line)}</text>`,
        )
        .join("");
    }
    case "image":
      return PICTURE.test(picture ?? "")
        ? `<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" href="${picture}"/>`
        : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e9ecef" stroke="#adb5bd"/>`;
    default:
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#adb5bd" stroke-dasharray="4 4"/>`;
  }
};

export const drawPicture = async (note, area) => {
  let elements = note.elements();
  const overlaps = (element) => {
    const [x1, y1, x2, y2] = boundsOf(element);
    return (
      x2 >= area.x &&
      x1 <= area.x + area.width &&
      y2 >= area.y &&
      y1 <= area.y + area.height
    );
  };
  if (area) {
    elements = elements.filter(overlaps);
  }
  if (!elements.length) {
    return null;
  }
  const bounds = elements.map(boundsOf);
  const [left, top] = [0, 1].map(
    (i) => Math.min(...bounds.map((b) => b[i])) - 20,
  );
  const [right, bottom] = [2, 3].map(
    (i) => Math.max(...bounds.map((b) => b[i])) + 20,
  );
  const { x, y, width, height } = area ?? {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
  const scale = Math.min(area ? 4 : 2, LONGEST / Math.max(width, height));

  const parts = [];
  for (const element of elements) {
    const picture =
      element.type === "image" && element.fileId
        ? await note.file(element.fileId).catch(() => null)
        : null;
    const turn = element.angle
      ? ` transform="rotate(${num((element.angle * 180) / Math.PI)} ${num(
          element.x + element.width / 2,
        )} ${num(element.y + element.height / 2)})"`
      : "";
    parts.push(
      `<g opacity="${num((element.opacity ?? 100) / 100)}"${turn}>${body(
        element,
        picture,
      )}</g>`,
    );
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(
    1,
    Math.round(width * scale),
  )}" height="${Math.max(1, Math.round(height * scale))}" viewBox="${num(
    x,
  )} ${num(y)} ${num(width)} ${num(
    height,
  )}" font-family="DejaVu Sans"><rect x="${num(x)}" y="${num(
    y,
  )}" width="100%" height="100%" fill="#fff"/>${parts.join("")}</svg>`;
  return {
    png: new Resvg(svg, { font: FONT }).render().asPng(),
    area: { x, y, width, height },
  };
};
