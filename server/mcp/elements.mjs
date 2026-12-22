/** Makes the editor's elements from what an agent asks for, and tells them. */
import { randomBytes } from "node:crypto";

import { z } from "zod";

const MAX_SIMULATION = 5 * 1024 * 1024;
const SIM_LINK = "https://sim.mmsnotes.invalid/";

const FONTS = { hand: 5, normal: 6, code: 8 };
/** line heights the editor has for them, and how wide a letter is on average */
const FONT_METRICS = {
  5: { lineHeight: 1.25, width: 0.55 },
  6: { lineHeight: 1.35, width: 0.55 },
  8: { lineHeight: 1.25, width: 0.6 },
};

export const newId = () => randomBytes(15).toString("base64url");

// Made anew for every use: a shared one becomes a `$ref` in the tool's schema,
// and a tuple a list of schemas, which clients on JSON Schema 2020-12 refuse.
const number = () => z.number().finite().min(-1e6).max(1e6);
const size = () => z.number().finite().min(1).max(1e5);
const color = () =>
  z
    .string()
    .regex(/^(#[0-9a-fA-F]{3,8}|transparent|[a-zA-Z]{3,24})$/)
    .describe('"#1971c2", "transparent" or a CSS name');
const arrowhead = () => z.enum(["arrow", "triangle", "dot", "bar"]).nullable();

const style = {
  strokeColor: color().optional(),
  backgroundColor: color().optional(),
  fillStyle: z.enum(["solid", "hachure", "cross-hatch"]).optional(),
  strokeWidth: z.number().min(0.1).max(50).optional().describe("2 by default"),
  strokeStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
  roughness: z
    .number()
    .int()
    .min(0)
    .max(2)
    .optional()
    .describe("0 clean, 1 hand-drawn (default), 2 rough"),
  opacity: z.number().min(0).max(100).optional(),
  rounded: z.boolean().optional().describe("rounded corners, or a curved line"),
  angle: z
    .number()
    .min(-360)
    .max(360)
    .optional()
    .describe("degrees, clockwise"),
  link: z
    .string()
    .url()
    .regex(/^https?:/i)
    .nullable()
    .optional(),
  locked: z.boolean().optional(),
  groupIds: z.array(z.string().max(64)).max(10).optional(),
};
const text = {
  text: z.string().max(50_000).optional(),
  fontSize: z.number().min(4).max(500).optional().describe("20 by default"),
  font: z.enum(["hand", "normal", "code"]).optional(),
  textAlign: z.enum(["left", "center", "right"]).optional(),
};
const line = {
  points: z
    .array(z.array(number()).length(2))
    .min(2)
    .max(20_000)
    .optional()
    .describe("lines, arrows and freehand strokes: [x, y] on the canvas"),
  startArrowhead: arrowhead().optional(),
  endArrowhead: arrowhead().optional(),
};

export const addShape = {
  type: z.enum([
    "rectangle",
    "ellipse",
    "diamond",
    "text",
    "line",
    "arrow",
    "freedraw",
  ]),
  x: number().optional(),
  y: number().optional(),
  width: size().optional(),
  height: size().optional(),
  ...style,
  ...text,
  ...line,
};
export const updateShape = {
  id: z.string(),
  x: number().optional(),
  y: number().optional(),
  width: size().optional(),
  height: size().optional(),
  ...style,
  ...text,
  ...line,
};

const base = (type, props) => ({
  id: newId(),
  type,
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  angle: 0,
  strokeColor: "#1e1e1e",
  backgroundColor: "transparent",
  fillStyle: "solid",
  strokeWidth: 2,
  strokeStyle: "solid",
  roughness: 1,
  opacity: 100,
  groupIds: [],
  frameId: null,
  roundness: null,
  isDeleted: false,
  boundElements: null,
  link: null,
  locked: false,
  ...props,
});

const defined = (props) =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  );

const styleProps = ({ angle, rounded, ...props }, type) =>
  defined({
    strokeColor: props.strokeColor,
    backgroundColor: props.backgroundColor,
    fillStyle: props.fillStyle,
    strokeWidth: props.strokeWidth,
    strokeStyle: props.strokeStyle,
    roughness: props.roughness,
    opacity: props.opacity,
    link: props.link,
    locked: props.locked,
    groupIds: props.groupIds,
    angle:
      angle === undefined ? undefined : (((angle + 360) % 360) * Math.PI) / 180,
    roundness:
      rounded === undefined
        ? undefined
        : rounded
        ? { type: type === "rectangle" ? 3 : 2 }
        : null,
  });

/** An estimate: the editor measures a text when somebody edits it. */
const textSize = (value, fontSize, fontFamily) => {
  const { lineHeight, width } = FONT_METRICS[fontFamily] ?? FONT_METRICS[5];
  const lines = value.split("\n");
  return {
    lineHeight,
    width: Math.max(...lines.map((l) => [...l].length), 1) * fontSize * width,
    height: lines.length * fontSize * lineHeight,
  };
};

const textProps = ({
  text: value,
  fontSize = 20,
  font,
  fontFamily,
  textAlign,
}) => {
  const family = font ? FONTS[font] : fontFamily ?? FONTS.hand;
  return {
    text: value,
    originalText: value,
    fontSize,
    fontFamily: family,
    textAlign: textAlign ?? "left",
    ...textSize(value, fontSize, family),
  };
};

const lineProps = (points) => {
  const [[x, y]] = points;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    x,
    y,
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    points: points.map((p) => [p[0] - x, p[1] - y]),
  };
};

const labelOf = (container, props) => {
  const label = textProps({ textAlign: "center", ...props });
  return base("text", {
    ...label,
    x: container.x + (container.width - label.width) / 2,
    y: container.y + (container.height - label.height) / 2,
    strokeColor: props.strokeColor ?? "#1e1e1e",
    verticalAlign: "middle",
    containerId: container.id,
    autoResize: true,
  });
};

/** The elements a shape takes: a text in a box is one of its own. */
export const createElements = (shape) => {
  const { type, x = 0, y = 0 } = shape;
  const styled = styleProps(shape, type);
  if (type === "text") {
    if (!shape.text) {
      throw new Error("A text needs `text`.");
    }
    return [
      base("text", {
        ...textProps(shape),
        x,
        y,
        ...styled,
        verticalAlign: "top",
        containerId: null,
        autoResize: true,
      }),
    ];
  }
  if (type === "line" || type === "arrow" || type === "freedraw") {
    if (!shape.points) {
      throw new Error(`A ${type} needs \`points\`.`);
    }
    const placed = { ...lineProps(shape.points), ...styled };
    return [
      type === "freedraw"
        ? base(type, {
            strokeWidth: 1,
            ...placed,
            pressures: [],
            simulatePressure: true,
            strokeOptions: { variability: "constant", streamline: 0.35 },
          })
        : base(type, {
            ...placed,
            startBinding: null,
            endBinding: null,
            startArrowhead: shape.startArrowhead ?? null,
            endArrowhead:
              shape.endArrowhead === undefined
                ? type === "arrow"
                  ? "arrow"
                  : null
                : shape.endArrowhead,
            ...(type === "arrow" ? { elbowed: false } : { polygon: false }),
          }),
    ];
  }
  const { width = 160, height = 80 } = shape;
  const element = base(type, { x, y, width, height, ...styled });
  if (!shape.text) {
    return [element];
  }
  const label = labelOf(element, shape);
  return [
    { ...element, boundElements: [{ id: label.id, type: "text" }] },
    label,
  ];
};

/** What changes, as [id, props] each: a box takes the text in it along. */
export const changeElement = (note, { id, ...shape }) => {
  const element = note.get(id);
  const place = defined({
    x: shape.x,
    y: shape.y,
    width: shape.width,
    height: shape.height,
  });
  const props = { ...place, ...styleProps(shape, element.type) };

  if (shape.points) {
    if (!element.points) {
      throw new Error(`"${id}" is a ${element.type}: it has no points.`);
    }
    Object.assign(props, lineProps(shape.points));
    if (element.type === "freedraw") {
      Object.assign(props, { pressures: [], simulatePressure: true });
    }
  } else if (element.points && (shape.width || shape.height)) {
    const scaleX = element.width
      ? (shape.width ?? element.width) / element.width
      : 1;
    const scaleY = element.height
      ? (shape.height ?? element.height) / element.height
      : 1;
    props.points = element.points.map(([x, y]) => [x * scaleX, y * scaleY]);
  }
  for (const end of ["startArrowhead", "endArrowhead"]) {
    if (shape[end] !== undefined && end in element) {
      props[end] = shape[end];
    }
  }

  const isWriting =
    shape.text !== undefined || shape.fontSize || shape.font || shape.textAlign;
  if (element.type === "text") {
    if (isWriting) {
      const { width, height, ...written } = textProps({
        text: element.originalText,
        fontSize: element.fontSize,
        fontFamily: element.fontFamily,
        textAlign: element.textAlign,
        ...defined(shape),
      });
      Object.assign(props, written, { width, height, ...place });
    }
    return [[id, props]];
  }

  const changes = [[id, props]];
  const labelId = element.boundElements?.find((el) => el.type === "text")?.id;
  const moved = { ...element, ...props };
  if (labelId) {
    const label = note.get(labelId);
    changes.push([
      labelId,
      isWriting
        ? { ...labelOf(moved, { ...label, ...defined(shape) }), id: labelId }
        : {
            x:
              label.x +
              moved.x +
              moved.width / 2 -
              element.x -
              element.width / 2,
            y:
              label.y +
              moved.y +
              moved.height / 2 -
              element.y -
              element.height / 2,
          },
    ]);
  } else if (shape.text) {
    throw new Error(`"${id}" has no text: add one on top of it.`);
  }
  return changes;
};

// ---- simulations (excalidraw-app/simulations/model.ts) ----

const titleOf = (source) =>
  source
    .match(/<title[^>]*>([^<]{1,120})<\/title>/i)?.[1]
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

const checkSource = (source) => {
  if (Buffer.byteLength(source) > MAX_SIMULATION) {
    throw new Error("The simulation is too large (5 MB at most).");
  }
  return source;
};

export const isSimulation = (element) =>
  element.type === "embeddable" &&
  element.customData?.simulation?.kind === "simulation";

export const createSimulation = ({ source, title, x, y, width, height }) =>
  base("embeddable", {
    x,
    y,
    width,
    height,
    strokeColor: "transparent",
    link: `${SIM_LINK}${newId()}`,
    customData: {
      simulation: {
        kind: "simulation",
        v: 1,
        title: title || titleOf(source) || "Simulation",
        format: /^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(source)
          ? "svg"
          : "html",
        source: checkSource(source),
      },
    },
  });

export const changeSimulation = (element, { source, title, running }) => {
  if (!isSimulation(element)) {
    throw new Error(`"${element.id}" is not a simulation.`);
  }
  const { simulation, paused, ...customData } = element.customData;
  const isPaused = running === undefined ? paused : !running;
  return {
    customData: {
      ...customData,
      simulation: {
        ...simulation,
        ...defined({ title, source: source && checkSource(source) }),
      },
      ...(isPaused ? { paused: true } : {}),
    },
  };
};

export const createImage = ({ fileId, x, y, width, height }) =>
  base("image", {
    x,
    y,
    width,
    height,
    strokeColor: "transparent",
    status: "saved",
    fileId,
    scale: [1, 1],
    crop: null,
  });

// ---- telling ----

const round = (value) => Math.round(value * 10) / 10;

/** Where an element is; lines may go left of and above their start. */
export const boundsOf = ({ x, y, width, height, points }) => {
  if (!points?.length) {
    return [x, y, x + width, y + height];
  }
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [
    x + Math.min(...xs),
    y + Math.min(...ys),
    x + Math.max(...xs),
    y + Math.max(...ys),
  ];
};

export const describe = (element) => {
  const [x1, y1, x2, y2] = boundsOf(element);
  const simulation = isSimulation(element) && element.customData;
  return defined({
    id: element.id,
    type: simulation
      ? "simulation"
      : element.customData?.mmsPage
      ? "pdf page"
      : element.type,
    x: round(x1),
    y: round(y1),
    width: round(x2 - x1),
    height: round(y2 - y1),
    text:
      element.type === "text"
        ? element.originalText ?? element.text
        : undefined,
    in: element.containerId ?? undefined,
    title: simulation ? simulation.simulation.title : undefined,
    running: simulation ? !simulation.paused : undefined,
    strokeColor:
      element.strokeColor === "transparent" ? undefined : element.strokeColor,
    backgroundColor:
      element.backgroundColor === "transparent"
        ? undefined
        : element.backgroundColor,
    groupIds: element.groupIds?.length ? element.groupIds : undefined,
    locked: element.locked || undefined,
  });
};
