/**
 * Sliders, switches, buttons and displays that lie on the canvas. A control
 * is a rectangle of the drawing that says what it is in its data, and the
 * shapes it is drawn with, in a group with it: so the editor moves, copies,
 * frames and erases it like anything else. A document may come from
 * anywhere: only what is known here counts.
 */
import {
  ACCENT,
  FAINT,
  fitting,
  INK,
  PAPER,
  type Box,
  type Shape,
  type XY,
} from "./shapes";
import {
  drawTool,
  endsOfTool,
  isTool,
  isToolValue,
  measureOf,
  placeOf,
} from "./tools";

export const KINDS = [
  "slider",
  "toggle",
  "checkbox",
  "button",
  "radio",
  "dropdown",
  "number",
  "stepper",
  "xy",
  "knob",
  "value",
  "progress",
  "gauge",
  "graph",
  "table",
  "stopwatch",
  "field",
  "ruler",
  "protractor",
  "axes",
] as const;
export type Kind = typeof KINDS[number];
export type Value = number | boolean | string;

/** A property of something: an element, a variable of the scene, or itself. */
export type Place = {
  /** the id of an element, or "scene" */
  of: string;
  property: string;
};
export type Binding = {
  id: string;
  /** all of these get the value */
  to: Place[];
  /** `write`: the control sets it; `read`: it shows it; `both` */
  way: "write" | "read" | "both";
  /** from the range of the control to another one */
  range?: readonly [number, number];
  /** the higher the lower, or true for false */
  invert?: boolean;
  /** a formula with `value`, names of other controls and variables */
  formula?: string;
  /** a formula: only while it isn't 0 */
  when?: string;
  /** what turns along with it */
  with?: string[];
  /** what stays where it is when an angle or a length changes */
  pivot?: "start" | "end" | "middle";
  /** which part of an XY control: across or up */
  axis?: "x" | "y";
};
export type Series = Place & { color: string; label: string };
export type Control = {
  kind: Kind;
  /** what formulas call it */
  name: string;
  label: string;
  value: Value;
  /** the second value of an XY control */
  valueY: number;
  min: number;
  max: number;
  minY: number;
  maxY: number;
  step: number;
  unit: string;
  digits: number;
  log: boolean;
  vertical: boolean;
  snaps: number[];
  ticks: number;
  options: { label: string; value: Value }[];
  color: string;
  showValue: boolean;
  bindings: Binding[];
  /** what it is, reckoned from others: "v / f" */
  formula: string;
  /** by how much it grows in a second: "omega"; it goes on from its value */
  rate: string;
  /** what a graph shows, and against what: time if nothing is said */
  across: Place | null;
  series: Series[];
  /** how many seconds a graph shows */
  span: number;
};

/** What keeps what was: as lines, or as rows of numbers. */
export const isRecorder = (kind: Kind) => kind === "graph" || kind === "table";
export const NUMERIC: readonly Kind[] = [
  "slider",
  "knob",
  "number",
  "stepper",
  "xy",
];
export const DISPLAYS: readonly Kind[] = [
  "value",
  "progress",
  "gauge",
  "graph",
  "table",
  "stopwatch",
  "field",
];

export const SIZES: Record<Kind, readonly [number, number]> = {
  slider: [260, 60],
  toggle: [190, 40],
  checkbox: [190, 40],
  button: [140, 44],
  radio: [190, 120],
  dropdown: [200, 64],
  number: [180, 64],
  stepper: [200, 64],
  xy: [200, 224],
  knob: [120, 140],
  value: [210, 44],
  progress: [240, 52],
  gauge: [170, 130],
  graph: [340, 220],
  table: [320, 220],
  stopwatch: [170, 52],
  field: [400, 300],
  ruler: [228, 48],
  protractor: [180, 130],
  axes: [328, 228],
};
export const sizeOf = (
  kind: Kind,
  vertical: boolean,
): readonly [number, number] =>
  kind === "slider" && vertical ? [84, 220] : SIZES[kind];

export const GRAPH_COLORS = ["#1971c2", "#e03131", "#2f9e44", "#e8590c"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const listOf = (value: unknown, most: number): unknown[] =>
  Array.isArray(value) ? value.slice(0, most) : [];
const textOf = (value: unknown, most: number) =>
  typeof value === "string" ? value.slice(0, most) : "";
const within = (value: unknown, least: number, most: number, usual: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(most, Math.max(least, value))
    : usual;
const COLOR = /^(#[0-9a-f]{3,8}|transparent|[a-z]{3,24})$/i;
const NAME = /^[A-Za-z_][A-Za-z_\d]{0,30}$/;

export const readPlace = (value: unknown): Place | null =>
  isRecord(value) &&
  typeof value.of === "string" &&
  typeof value.property === "string" &&
  value.of.length <= 100 &&
  value.property.length <= 60 &&
  value.of &&
  value.property
    ? { of: value.of, property: value.property }
    : null;

const readBinding = (value: unknown, index: number): Binding | null => {
  if (!isRecord(value)) {
    return null;
  }
  const to = listOf(value.to, 50).flatMap((place) => readPlace(place) ?? []);
  if (!to.length) {
    return null;
  }
  const { range } = value;
  return {
    id: textOf(value.id, 40) || `b${index + 1}`,
    to,
    way: value.way === "read" || value.way === "both" ? value.way : "write",
    ...(Array.isArray(range) &&
      range.length === 2 &&
      range.every(
        (part) => typeof part === "number" && Number.isFinite(part),
      ) && {
        range: [range[0], range[1]] as const,
      }),
    ...(value.invert === true && { invert: true }),
    ...(typeof value.formula === "string" &&
      value.formula.trim() && { formula: value.formula.slice(0, 1000) }),
    ...(typeof value.when === "string" &&
      value.when.trim() && { when: value.when.slice(0, 1000) }),
    ...((value.pivot === "end" || value.pivot === "middle") && {
      pivot: value.pivot,
    }),
    ...(value.axis === "y" && { axis: "y" as const }),
    ...(Array.isArray(value.with) && {
      with: listOf(value.with, 100).filter(
        (id): id is string => typeof id === "string",
      ),
    }),
  };
};

const valueOf = (value: unknown, usual: Value): Value =>
  typeof value === "boolean" ||
  (typeof value === "number" && Number.isFinite(value))
    ? value
    : typeof value === "string"
    ? value.slice(0, 200)
    : usual;

export const readControl = (customData: unknown): Control | null => {
  const given = isRecord(customData) ? customData.control : null;
  if (!isRecord(given)) {
    return null;
  }
  const kind = KINDS.find((one) => one === given.kind);
  if (!kind) {
    return null;
  }
  const min = within(given.min, -1e9, 1e9, 0);
  // apart by as much as numbers of that size can tell
  const above = (one: number) => one + Math.max(1e-9, Math.abs(one) * 1e-9);
  const max = Math.max(above(min), within(given.max, -1e9, 1e9, min + 1));
  const minY = within(given.minY, -1e9, 1e9, min);
  const maxY = Math.max(above(minY), within(given.maxY, -1e9, 1e9, max));
  const numeric = NUMERIC.includes(kind);
  const step =
    kind === "table"
      ? within(given.step, 0.05, 60, 0.5)
      : within(given.step, 0, 1e9, (max - min) / 100);
  const options = listOf(given.options, 12).flatMap((option) =>
    isRecord(option)
      ? {
          label: textOf(option.label, 60),
          value: valueOf(option.value, textOf(option.label, 60)),
        }
      : typeof option === "string"
      ? { label: option.slice(0, 60), value: option.slice(0, 60) }
      : [],
  );
  const isOn = kind === "toggle" || kind === "checkbox";
  const value = numeric
    ? within(given.value, min, max, min)
    : isOn
    ? given.value === true
    : kind === "radio" || kind === "dropdown"
    ? valueOf(given.value, options[0]?.value ?? "")
    : kind === "value"
    ? within(given.value, -1e9, 1e9, 0)
    : isTool(kind)
    ? isToolValue(kind, given.value)
      ? (given.value as string)
      : ""
    : 0;
  return {
    kind,
    name:
      typeof given.name === "string" && NAME.test(given.name) ? given.name : "",
    label: textOf(given.label, 80),
    value,
    valueY: within(given.valueY, minY, maxY, minY),
    min,
    max,
    minY,
    maxY,
    step,
    unit:
      textOf(given.unit, 20) ||
      (kind === "ruler" || kind === "axes"
        ? "m"
        : kind === "protractor"
        ? "°"
        : ""),
    digits: Math.round(
      within(
        given.digits,
        0,
        8,
        step > 0 && numeric
          ? Math.max(0, Math.min(4, Math.ceil(-Math.log10(step) - 1e-9)))
          : kind === "protractor"
          ? 1
          : 2,
      ),
    ),
    log: given.log === true && min > 0,
    vertical: given.vertical === true,
    snaps: listOf(given.snaps, 50).filter(
      (snap): snap is number =>
        typeof snap === "number" && Number.isFinite(snap),
    ),
    ticks: Math.round(within(given.ticks, 0, 50, 0)),
    options,
    color:
      typeof given.color === "string" && COLOR.test(given.color)
        ? given.color
        : ACCENT,
    showValue: given.showValue !== false,
    bindings: listOf(given.bindings, 20).flatMap(
      (binding, i) => readBinding(binding, i) ?? [],
    ),
    formula: textOf(given.formula, 1000).trim(),
    rate: textOf(given.rate, 1000).trim(),
    across: readPlace(given.across),
    series: listOf(given.series, 4).flatMap((one, i) => {
      const place = readPlace(one);
      return place
        ? {
            ...place,
            label: textOf((one as any).label, 60),
            color:
              typeof (one as any).color === "string" &&
              COLOR.test((one as any).color)
                ? (one as any).color
                : GRAPH_COLORS[i % GRAPH_COLORS.length],
          }
        : [];
    }),
    span: within(given.span, 0.5, 600, 10),
  };
};

/** As it is stored: without what is as usual anyway. */
export const writeControl = (control: Control) => {
  const usual = readControl({
    control: {
      kind: control.kind,
      min: control.min,
      max: control.max,
      step: control.step,
    },
  })!;
  return Object.fromEntries(
    Object.entries(control).filter(
      ([key, value]) =>
        ["kind", "value", "label"].includes(key) ||
        (NUMERIC.includes(control.kind) &&
          ["min", "max", "step"].includes(key)) ||
        (control.kind === "table" && key === "step") ||
        (["gauge", "progress"].includes(control.kind) &&
          ["min", "max"].includes(key)) ||
        JSON.stringify(value) !== JSON.stringify(usual[key as keyof Control]),
    ),
  );
};

/** Shapes that were drawn for another size or other data are drawn anew. */
export const drawnKey = (
  { width, height }: Pick<Box, "width" | "height">,
  control: Control,
) =>
  `1 ${width.toFixed(1)} ${height.toFixed(1)} ${JSON.stringify(
    writeControl(control),
  )}`;

/**
 * What it is tied to, by other ids. A control may be called like a thing, and
 * a label like a control: only what names a thing is changed.
 */
export const renamedPlaces = (
  given: Record<string, any>,
  names: ReadonlyMap<string, string>,
) => {
  const idOf = (id: any) => names.get(id) ?? id;
  const place = (one: any) =>
    isRecord(one) ? { ...one, of: idOf(one.of) } : one;
  const { bindings, series, across } = given;
  return {
    ...given,
    // the ends of a tool that are on things
    ...(isTool(given.kind) &&
      typeof given.value === "string" && {
        value: given.value.replace(
          /@([\w-]+)/g,
          (_, id: string) => `@${idOf(id)}`,
        ),
      }),
    ...(Array.isArray(bindings) && {
      bindings: bindings.map((binding) =>
        isRecord(binding)
          ? {
              ...binding,
              ...(Array.isArray(binding.to) && { to: binding.to.map(place) }),
              ...(Array.isArray(binding.with) && {
                with: binding.with.map(idOf),
              }),
            }
          : binding,
      ),
    }),
    ...(Array.isArray(series) && { series: series.map(place) }),
    ...(across && { across: place(across) }),
  };
};

// ---- values ----

export const shareOf = (
  value: number,
  min: number,
  max: number,
  log = false,
) => {
  const share = log
    ? Math.log(Math.max(value, min) / min) / Math.log(max / min)
    : (value - min) / (max - min);
  return Math.min(1, Math.max(0, share));
};

/** The value at a share of the way, on a step or a point it snaps to. */
export const valueAt = (
  {
    min,
    max,
    step,
    log,
    snaps,
  }: Pick<Control, "min" | "max" | "step" | "log" | "snaps">,
  share: number,
) => {
  const part = Math.min(1, Math.max(0, share));
  const near = snaps.find(
    (snap) =>
      snap >= min &&
      snap <= max &&
      Math.abs(shareOf(snap, min, max, log) - part) < 0.02,
  );
  if (near !== undefined) {
    return near;
  }
  const raw = log ? min * (max / min) ** part : min + (max - min) * part;
  return onStep(raw, min, max, step);
};

export const onStep = (
  value: number,
  min: number,
  max: number,
  step: number,
) => {
  const stepped =
    step > 0 ? min + Math.round((value - min) / step) * step : value;
  // 0.1 + 0.2 is to be 0.3
  return Number(Math.min(max, Math.max(min, stepped)).toPrecision(12));
};

export const written = (
  value: Value | null | undefined,
  digits: number,
  unit = "",
) => {
  const text =
    typeof value === "number"
      ? Number.isFinite(value)
        ? (Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value).toFixed(digits)
        : "—"
      : value === null || value === undefined
      ? "—"
      : String(value);
  return unit ? `${text} ${unit}` : text;
};

export const clock = (seconds: number) => {
  const whole = Math.max(0, seconds);
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${(whole % 60)
    .toFixed(2)
    .padStart(5, "0")}`;
};

// ---- how they look ----

/** What a control shows besides its own value. */
export type Now = {
  value: Value | null;
  valueY?: number;
  /** a list that is open, a button that is held */
  open?: boolean;
  /** of a graph: points of each series, in the units of its axes */
  points?: readonly (readonly XY[])[];
  /** of a tool to measure with */
  ends?: readonly { at: XY; on: string | null }[];
  /** what a display shows isn't there */
  broken?: boolean;
};

const PAD = 12;

const nice = (least: number, most: number): [number, number] => {
  // what is left of rounding is nothing to look at closely
  if (!(most - least > 1e-6 * Math.max(1, Math.abs(least)))) {
    const by = Math.max(1, Math.abs(least) * 0.1);
    return [least - by, most + by];
  }
  const step = 10 ** Math.floor(Math.log10(most - least)) / 2;
  return [Math.floor(least / step) * step, Math.ceil(most / step) * step];
};

/** The part of a line from there on, beginning right at its edge. */
const since = (points: readonly XY[], from: number): readonly XY[] => {
  const first = points.findIndex((point) => point[0] >= from);
  if (first < 1) {
    return first ? [] : points;
  }
  const [[ax, ay], [bx, by]] = [points[first - 1], points[first]];
  return [
    [from, ay + ((by - ay) * (from - ax)) / (bx - ax)],
    ...points.slice(first),
  ];
};

/**
 * Rows of a table, the last ones that there is room for: what was there when
 * a new step of time began.
 */
export const rowsOf = (
  lines: readonly (readonly XY[])[],
  step: number,
  most: number,
) => {
  const [first = []] = lines;
  const starts = first.flatMap(([time], i) =>
    !i ||
    Math.floor(time / step + 1e-6) > Math.floor(first[i - 1][0] / step + 1e-6)
      ? [i]
      : [],
  );
  return starts.slice(-most).map((start) => {
    const [time] = first[start];
    return [
      time,
      // one of them may have had no number for a while
      ...lines.map((line) => {
        const own = line.find(([when]) => Math.abs(when - time) < 1e-6);
        return own ? own[1] : NaN;
      }),
    ];
  });
};

const short = (value: number) =>
  Math.abs(value) >= 1000 || (value && Math.abs(value) < 0.01)
    ? value.toExponential(0)
    : String(Number(value.toPrecision(3)));

/** Where a point of a slider's way is, 0 at its beginning. */
export const trackOf = ({ kind, vertical }: Control, box: Box): [XY, XY] => {
  const { x, y, width, height } = box;
  if (kind === "slider" && vertical) {
    const middle = x + width / 2;
    return [
      [middle, y + height - 30],
      [middle, y + 38],
    ];
  }
  const level = y + height - Math.min(18, height * 0.32);
  return [
    [x + PAD + 8, level],
    [x + width - PAD - 8, level],
  ];
};

/** The square an XY control or a graph has for itself. */
export const fieldOf = ({ kind }: Control, box: Box): Box =>
  kind === "field"
    ? {
        x: box.x + PAD,
        y: box.y + 28,
        width: box.width - 2 * PAD,
        height: box.height - 28 - PAD,
      }
    : kind === "graph"
    ? {
        x: box.x + 44,
        y: box.y + 30,
        width: Math.max(20, box.width - 56),
        height: Math.max(20, box.height - 54),
      }
    : {
        x: box.x + PAD,
        y: box.y + 32,
        width: Math.max(20, box.width - 2 * PAD),
        height: Math.max(20, box.height - 32 - PAD),
      };

export const rowOf = (
  box: Box,
  count: number,
  index: number,
  top: number,
): Box => {
  const height = (box.height - top - 6) / Math.max(1, count);
  return {
    x: box.x,
    y: box.y + top + index * height,
    width: box.width,
    height,
  };
};
/** The rows of an open list lie below it. */
export const listRowOf = (box: Box, index: number): Box => ({
  x: box.x + PAD,
  y: box.y + box.height + 2 + index * 34,
  width: box.width - 2 * PAD,
  height: 34,
});

export const layOut = (control: Control, box: Box, now: Now): Shape[] => {
  const { kind, label, color, unit, digits, min, max, log, options } = control;
  const { x, y, width, height } = box;
  if (isTool(kind)) {
    const ends = now.ends ?? endsOfTool(kind, control.value, box);
    const words =
      kind === "axes"
        ? placeOf(ends)
            .map((part) => written(part, digits, unit))
            .join(" ; ")
        : written(measureOf(kind, ends), digits, unit);
    return [
      // only to have hold of it in the drawing
      { kind: "box", ...box, round: true, thick: 0 },
      ...drawTool(kind, ends, words, color, box),
    ];
  }
  const shapes: Shape[] = [
    {
      kind: "box",
      ...box,
      round: true,
      stroke: kind === "button" ? color : FAINT,
      fill: kind === "button" ? color : PAPER,
      thick: 1,
      ...(kind === "button" && now.open && { opacity: 70 }),
    },
  ];
  const text = (
    words: string,
    at: XY,
    align: "left" | "center" | "right",
    size = 14,
    stroke = INK,
  ) => {
    if (words) {
      shapes.push({
        kind: "text",
        x: at[0],
        y: at[1],
        text: words,
        size,
        align,
        stroke,
      });
    }
  };
  const line = (points: XY[], stroke: string, thick: number) =>
    shapes.push({ kind: "line", points, stroke, thick });
  const right = x + width - PAD;
  const top = y + Math.min(16, height / 3);
  const value = typeof now.value === "number" ? now.value : null;
  const said = now.broken ? "?" : written(now.value, digits, unit);
  const half = width / 2;
  const heading = () => {
    const room = control.showValue ? width * 0.58 : width - 2 * PAD;
    text(fitting(label, 14, room), [x + PAD, top], "left");
    if (control.showValue) {
      text(said, [right, top], "right", 14, color);
    }
  };
  const knob = (at: XY, r = 9) =>
    shapes.push({
      kind: "circle",
      x: at[0],
      y: at[1],
      r,
      fill: color,
      stroke: PAPER,
      thick: 2,
    });

  switch (kind) {
    case "slider": {
      const [from, to] = trackOf(control, box);
      const share = shareOf(value ?? min, min, max, log);
      const at: XY = [
        from[0] + (to[0] - from[0]) * share,
        from[1] + (to[1] - from[1]) * share,
      ];
      if (control.vertical) {
        text(fitting(label, 13, width - 8), [x + half, y + 14], "center", 13);
        if (control.showValue) {
          text(said, [x + half, y + height - 12], "center", 13, color);
        }
      } else {
        heading();
      }
      for (let i = 0; i <= control.ticks && control.ticks; i++) {
        const part = i / control.ticks;
        const [tx, ty] = [
          from[0] + (to[0] - from[0]) * part,
          from[1] + (to[1] - from[1]) * part,
        ];
        line(
          control.vertical
            ? [
                [tx + 8, ty],
                [tx + 14, ty],
              ]
            : [
                [tx, ty + 6],
                [tx, ty + 11],
              ],
          FAINT,
          1,
        );
      }
      line([from, to], FAINT, 4);
      if (share > 0) {
        line([from, at], color, 4);
      }
      knob(at);
      break;
    }
    case "toggle":
    case "checkbox": {
      const on = now.value === true;
      const middle = y + height / 2;
      if (kind === "toggle") {
        const left = right - 40;
        shapes.push({
          kind: "box",
          x: left,
          y: middle - 11,
          width: 40,
          height: 22,
          round: true,
          fill: on ? color : FAINT,
          stroke: on ? color : FAINT,
          thick: 1,
        });
        shapes.push({
          kind: "circle",
          x: on ? right - 11 : left + 11,
          y: middle,
          r: 8,
          fill: PAPER,
          stroke: PAPER,
          thick: 1,
        });
        text(
          fitting(label, 14, width - 2 * PAD - 48),
          [x + PAD, middle],
          "left",
        );
      } else {
        shapes.push({
          kind: "box",
          x: x + PAD,
          y: middle - 10,
          width: 20,
          height: 20,
          round: true,
          fill: on ? color : PAPER,
          stroke: on ? color : INK,
          thick: 1.5,
        });
        if (on) {
          line(
            [
              [x + PAD + 5, middle],
              [x + PAD + 9, middle + 4],
              [x + PAD + 15, middle - 5],
            ],
            PAPER,
            2,
          );
        }
        text(
          fitting(label, 14, width - 2 * PAD - 30),
          [x + PAD + 30, middle],
          "left",
        );
      }
      break;
    }
    case "button":
      text(
        fitting(label, 15, width - 2 * PAD),
        [x + half, y + height / 2],
        "center",
        15,
        PAPER,
      );
      break;
    case "radio":
      text(fitting(label, 14, width - 2 * PAD), [x + PAD, top], "left");
      options.forEach((option, i) => {
        const row = rowOf(box, options.length, i, 28);
        const middle = row.y + row.height / 2;
        const on = option.value === now.value;
        shapes.push({
          kind: "circle",
          x: x + PAD + 8,
          y: middle,
          r: 8,
          stroke: on ? color : INK,
          fill: PAPER,
          thick: 1.5,
        });
        if (on) {
          shapes.push({
            kind: "circle",
            x: x + PAD + 8,
            y: middle,
            r: 4,
            fill: color,
            stroke: color,
            thick: 1,
          });
        }
        text(
          fitting(option.label, 14, width - 50),
          [x + PAD + 26, middle],
          "left",
        );
      });
      break;
    case "dropdown": {
      const level = y + height - 20;
      text(fitting(label, 13, width - 2 * PAD), [x + PAD, y + 14], "left", 13);
      const chosen = options.find((option) => option.value === now.value);
      text(
        fitting(chosen?.label ?? "—", 15, width - 50),
        [x + PAD, level],
        "left",
        15,
        color,
      );
      line(
        [
          [right - 12, level - 3],
          [right - 6, level + 3],
          [right, level - 3],
        ],
        INK,
        1.5,
      );
      if (now.open) {
        const last = listRowOf(box, options.length - 1);
        const first = listRowOf(box, 0);
        shapes.push({
          kind: "box",
          x: first.x,
          y: first.y,
          width: first.width,
          height: last.y + last.height - first.y,
          fill: PAPER,
          stroke: INK,
          thick: 1,
          round: true,
        });
        options.forEach((option, i) => {
          const row = listRowOf(box, i);
          text(
            fitting(option.label, 14, row.width - 16),
            [row.x + 10, row.y + row.height / 2],
            "left",
            14,
            option.value === now.value ? color : INK,
          );
        });
      }
      break;
    }
    case "number":
    case "stepper": {
      const level = y + height - 20;
      text(fitting(label, 13, width - 2 * PAD), [x + PAD, y + 14], "left", 13);
      if (kind === "number") {
        text(said, [x + PAD, level], "left", 18, color);
        line(
          [
            [x + PAD, level + 13],
            [right, level + 13],
          ],
          FAINT,
          1,
        );
      } else {
        for (const [at, sign] of [
          [x + PAD + 14, "−"],
          [right - 14, "+"],
        ] as const) {
          shapes.push({
            kind: "circle",
            x: at,
            y: level,
            r: 14,
            stroke: color,
            fill: PAPER,
            thick: 1.5,
          });
          text(sign, [at, level], "center", 18, color);
        }
        text(said, [x + half, level], "center", 17);
      }
      break;
    }
    case "xy": {
      const field = fieldOf(control, box);
      heading();
      shapes.push({
        kind: "box",
        ...field,
        stroke: FAINT,
        fill: PAPER,
        thick: 1,
      });
      const at: XY = [
        field.x + field.width * shareOf(value ?? min, min, max),
        field.y +
          field.height *
            (1 -
              shareOf(
                now.valueY ?? control.valueY,
                control.minY,
                control.maxY,
              )),
      ];
      line(
        [
          [at[0], field.y],
          [at[0], field.y + field.height],
        ],
        FAINT,
        1,
      );
      line(
        [
          [field.x, at[1]],
          [field.x + field.width, at[1]],
        ],
        FAINT,
        1,
      );
      knob(at, 10);
      break;
    }
    case "knob":
    case "gauge": {
      const isGauge = kind === "gauge";
      const radius = Math.max(
        12,
        Math.min(
          width / 2 - 14,
          (height - (isGauge ? 52 : 56)) / (isGauge ? 1.35 : 1.7),
        ),
      );
      const middle: XY = [x + half, y + 30 + radius];
      const at = (share: number, far: number): XY => {
        const angle = (0.75 + 1.5 * share) * Math.PI;
        return [
          middle[0] + far * Math.cos(angle),
          middle[1] + far * Math.sin(angle),
        ];
      };
      const arc = (until: number) =>
        Array.from({ length: 25 }, (_, i) => at((until * i) / 24, radius));
      const share = shareOf(value ?? min, min, max, log);
      text(fitting(label, 13, width - 12), [x + half, y + 14], "center", 13);
      line(arc(1), FAINT, 4);
      if (share > 0) {
        line(arc(share), color, 4);
      }
      if (isGauge) {
        line([middle, at(share, radius * 0.8)], INK, 2.5);
      } else {
        const spot = at(share, radius * 0.62);
        shapes.push({
          kind: "circle",
          x: middle[0],
          y: middle[1],
          r: radius * 0.8,
          fill: PAPER,
          stroke: INK,
          thick: 1.5,
        });
        shapes.push({
          kind: "circle",
          x: spot[0],
          y: spot[1],
          r: 4,
          fill: color,
          stroke: color,
          thick: 1,
        });
      }
      text(said, [x + half, y + height - 13], "center", 14, color);
      break;
    }
    case "value":
      text(fitting(label, 14, width * 0.5), [x + PAD, y + height / 2], "left");
      text(said, [right, y + height / 2], "right", 16, color);
      break;
    case "progress": {
      heading();
      const [from, to] = trackOf(control, box);
      const share = shareOf(value ?? min, min, max);
      line([from, to], FAINT, 8);
      if (share > 0) {
        line([from, [from[0] + (to[0] - from[0]) * share, from[1]]], color, 8);
      }
      break;
    }
    case "stopwatch":
      text(
        fitting(label, 13, width * 0.4),
        [x + PAD, y + height / 2],
        "left",
        13,
      );
      text(clock(value ?? 0), [right, y + height / 2], "right", 18, color);
      break;
    case "field":
      // what it shows is painted in it, from its formula
      text(fitting(label, 13, width - 2 * PAD), [x + PAD, y + 14], "left", 13);
      break;
    case "table": {
      const { series } = control;
      const wide = (width - 2 * PAD) / (series.length + 1);
      const at = (column: number) => x + PAD + (column + 1) * wide;
      const top = y + (label ? 44 : 20);
      text(fitting(label, 14, width - 2 * PAD), [x + PAD, y + 15], "left");
      ["t (s)", ...series.map((one) => one.label)].forEach((words, i) =>
        text(
          fitting(words, 12, wide - 8),
          [at(i), top],
          "right",
          12,
          i ? series[i - 1].color : INK,
        ),
      );
      line(
        [
          [x + PAD, top + 11],
          [x + width - PAD, top + 11],
        ],
        FAINT,
        1,
      );
      const most = Math.max(1, Math.floor((y + height - top - 16) / 20));
      rowsOf(now.points ?? [], control.step, most).forEach((row, i) =>
        row.forEach((cell, column) =>
          text(
            written(cell, column ? digits : (control.step * 10) % 1 ? 2 : 1),
            [at(column), top + 24 + i * 20],
            "right",
            13,
          ),
        ),
      );
      break;
    }
    case "graph": {
      const field = fieldOf(control, box);
      const given = now.points ?? [];
      // against time only the last while is shown
      const from = control.across
        ? -Infinity
        : given.flat().reduce((a, [px]) => Math.max(a, px), 0) - control.span;
      const lines = given.map((points) => since(points, from));
      const all = lines.flat();
      const xs = all.map((point) => point[0]);
      // of all there was: else the axis would jump as something comes to rest
      const ys = given.flat().map((point) => point[1]);
      const least = (values: number[]) =>
        values.reduce((a, b) => Math.min(a, b), Infinity);
      const most = (values: number[]) =>
        values.reduce((a, b) => Math.max(a, b), -Infinity);
      const [x1, x2] = !control.across
        ? all.length
          ? [
              Math.max(0, most(xs) - control.span),
              Math.max(control.span, most(xs)),
            ]
          : [0, control.span]
        : all.length
        ? nice(least(xs), most(xs))
        : [0, 1];
      const [y1, y2] = all.length
        ? nice(Math.min(0, least(ys)), Math.max(0, most(ys)))
        : [0, 1];
      const place = ([px, py]: XY): XY => [
        field.x + (field.width * (px - x1)) / (x2 - x1),
        field.y + field.height * (1 - (py - y1) / (y2 - y1)),
      ];
      text(fitting(label, 14, width - 2 * PAD), [x + PAD, y + 15], "left");
      shapes.push({
        kind: "box",
        ...field,
        stroke: FAINT,
        fill: "transparent",
        thick: 1,
      });
      if (y1 < 0 && y2 > 0) {
        line([place([x1, 0]), place([x2, 0])], FAINT, 1);
      }
      for (const part of [0, 0.5, 1]) {
        text(
          short(y1 + (y2 - y1) * part),
          [field.x - 5, field.y + field.height * (1 - part)],
          "right",
          12,
        );
        text(
          short(x1 + (x2 - x1) * part),
          [field.x + field.width * part, field.y + field.height + 11],
          part === 1 ? "right" : part ? "center" : "left",
          12,
        );
      }
      if (!control.across) {
        // what it goes along with, in the corner that lines seldom reach
        text(
          "t (s)",
          [field.x + field.width - 6, field.y + field.height - 9],
          "right",
          12,
          FAINT,
        );
      }
      lines.forEach((points, i) => {
        if (points.length > 1) {
          line(points.map(place), control.series[i]?.color ?? color, 2);
        }
      });
      control.series.forEach(({ label: own, color: its }, i) => {
        if (own && control.series.length > 1) {
          text(
            own,
            [field.x + field.width - 6, field.y + 10 + i * 15],
            "right",
            12,
            its,
          );
        }
      });
      break;
    }
  }
  return shapes;
};
