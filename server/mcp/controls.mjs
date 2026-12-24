/**
 * Controls of a scene for agents: sliders, switches, displays and graphs that
 * lie on the canvas, and what each is tied to. What can be bound, and whether
 * a binding makes sense, is told by the app's own model (scene-model.mjs); so
 * an agent is told what is wrong before a person sees it.
 */
import { z } from "zod";

import { createElements, newId } from "./elements.mjs";
import {
  createSession,
  drawnKey,
  findProperty,
  GRAPH_COLORS,
  KINDS,
  layOut,
  propertiesOf,
  readControl,
  renamedPlaces,
  sizeOf,
  writeControl,
} from "./scene-model.mjs";

const number = () => z.number().finite().min(-1e9).max(1e9);
const value = () => z.union([z.number(), z.boolean(), z.string().max(200)]);
const place = () =>
  z.object({
    of: z
      .string()
      .describe('the id of an element or a control, or "scene" for the whole'),
    property: z.string().describe("an id from list_bindable_properties"),
  });
const bindingShape = () => ({
  id: z.string().max(40).optional(),
  to: z
    .array(place())
    .min(1)
    .max(50)
    .describe("all of these get the value; the same property of many things"),
  way: z
    .enum(["write", "read", "both"])
    .optional()
    .describe(
      "write: the control sets it (default); read: it shows it; both: it also shows what others set",
    ),
  range: z
    .array(number())
    .min(2)
    .max(2)
    .optional()
    .describe("from the range of the control to this one"),
  invert: z.boolean().optional().describe("the higher the lower; true is off"),
  formula: z
    .string()
    .max(1000)
    .optional()
    .describe(
      "with `value`, `t` (seconds) and the names of other controls: value * sin(theta)",
    ),
  when: z
    .string()
    .max(1000)
    .optional()
    .describe(
      "a formula: it counts only while that isn't 0, as in `mode == 1`",
    ),
  with: z
    .array(z.string())
    .max(100)
    .optional()
    .describe("ids of what turns along, for the property `tilt` or `angle`"),
  pivot: z
    .enum(["start", "end", "middle"])
    .optional()
    .describe("of a line: which end stays when it is tilted or made longer"),
  axis: z.enum(["x", "y"]).optional().describe("of an xy control"),
});
const controlShape = () => ({
  kind: z.enum(KINDS),
  name: z
    .string()
    .regex(/^[A-Za-z_][A-Za-z_\d]{0,30}$/)
    .optional()
    .describe("what formulas call it"),
  label: z.string().max(80).optional(),
  value: value()
    .optional()
    .describe(
      'at the start. Of a ruler: its two ends, of axes: their origin and the point whose x and y they tell, and of a protractor: its corner and the ends of both arms, each as "x,y" from the left top corner of its box or as "@id" of a body, on which it stays: "14,34 @ball"',
    ),
  valueY: number().optional(),
  min: number().optional(),
  max: number().optional(),
  minY: number().optional(),
  maxY: number().optional(),
  step: z
    .number()
    .min(0)
    .max(1e9)
    .optional()
    .describe("of a table: seconds from row to row, 0.5 by default"),
  unit: z.string().max(20).optional(),
  digits: z.number().int().min(0).max(8).optional().describe("decimals shown"),
  log: z.boolean().optional().describe("a logarithmic scale; min above 0"),
  vertical: z.boolean().optional(),
  snaps: z.array(number()).max(50).optional().describe("values it snaps to"),
  ticks: z.number().int().min(0).max(50).optional(),
  options: z
    .array(z.object({ label: z.string().max(60), value: value() }))
    .max(12)
    .optional()
    .describe("of radio and dropdown"),
  color: z
    .string()
    .regex(/^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,24})$/)
    .optional(),
  showValue: z.boolean().optional(),
  bindings: z.array(z.object(bindingShape())).max(20).optional(),
  formula: z
    .string()
    .max(1000)
    .optional()
    .describe("of a `value`: reckoned from other controls, as v / f"),
  rate: z
    .string()
    .max(1000)
    .optional()
    .describe(
      "it grows by so much in a second: a phase whose speed may change without a jump",
    ),
  across: place().optional().describe("of a graph: against what; time if none"),
  series: z
    .array(
      place().extend({
        label: z.string().max(60).optional(),
        color: z.string().max(24).optional(),
      }),
    )
    .max(4)
    .optional()
    .describe("of a graph or a table: what it shows, a line or a column each"),
  span: z.number().min(0.5).max(600).optional().describe("seconds of a graph"),
});

/** for add_elements */
export const controlSchema = () =>
  z
    .object(controlShape())
    .optional()
    .describe(
      "for a rectangle in a scene's frame: a slider, switch, button, display or graph, which is drawn in it. Ids of this call can be used in it.",
    );

const lookOf = ({ stroke, fill, thick, opacity }) => ({
  strokeColor: stroke ?? "transparent",
  backgroundColor: fill ?? "transparent",
  strokeWidth: thick || 1,
  opacity: opacity ?? 100,
  fillStyle: "solid",
  roughness: 0,
});
/** One element for one shape of the app's layout. */
const drawn = (shape) => {
  const look = lookOf(shape);
  if (shape.kind === "text") {
    const [text] = createElements({
      ...look,
      type: "text",
      text: shape.text,
      fontSize: shape.size,
      font: "normal",
      textAlign: shape.align,
    });
    const left = { left: 0, center: 0.5, right: 1 }[shape.align];
    return {
      ...text,
      x: shape.x - text.width * left,
      y: shape.y - text.height / 2,
      verticalAlign: "middle",
    };
  }
  const [element] = createElements(
    shape.kind === "line"
      ? {
          ...look,
          type: "line",
          points: shape.points,
          strokeStyle: shape.dashed ? "dashed" : "solid",
        }
      : shape.kind === "circle"
      ? {
          ...look,
          type: "ellipse",
          x: shape.x - shape.r,
          y: shape.y - shape.r,
          width: 2 * shape.r,
          height: 2 * shape.r,
        }
      : {
          ...look,
          type: "rectangle",
          x: shape.x,
          y: shape.y,
          width: shape.width,
          height: shape.height,
          rounded: !!shape.round,
        },
  );
  return element;
};

const isShapeOf = (box) => (element) =>
  element.customData?.controlShape === true &&
  !!box.groupIds[0] &&
  element.groupIds[0] === box.groupIds[0];

/** Draws a control anew, as what its data says. */
export const drawControl = (draft, id) => {
  const box = draft.get(id);
  const control = readControl(box.customData);
  if (!control) {
    return;
  }
  const groupIds = box.groupIds.length ? box.groupIds : [newId()];
  const old = draft.elements().filter(isShapeOf(box));
  if (old.length) {
    draft.delete(old.map((element) => element.id));
  }
  const isRead =
    control.formula || control.bindings.some(({ way }) => way === "read");
  const [own, ...shapes] = layOut(control, box, {
    value: isRead ? null : control.value,
    valueY: control.valueY,
  });
  draft.set(id, {
    ...lookOf(own),
    roundness: { type: 3, value: 12 },
    groupIds,
    customData: { ...box.customData, drawn: drawnKey(box, control) },
  });
  const made = shapes.map((shape) => {
    const element = drawn(shape);
    return {
      ...element,
      groupIds,
      customData: {
        controlShape: true,
        ...(box.customData.scenePart && { scenePart: element.id }),
      },
    };
  });
  draft.add(made);
  if (box.frameId) {
    draft.putInFrame(
      made.map((element) => element.id),
      box.frameId,
    );
  }
};

/** Puts the data of a control into a box; ids of this call become real. */
export const setControl = (draft, id, given, names = new Map()) => {
  const box = draft.get(id);
  if (box.type !== "rectangle") {
    throw new Error("A control is a rectangle.");
  }
  const control = readControl({ control: renamedPlaces(given, names) });
  if (!control) {
    throw new Error(`There is no kind of control "${given.kind}".`);
  }
  const frame =
    box.frameId && draft.has(box.frameId) ? draft.get(box.frameId) : null;
  draft.set(id, {
    customData: {
      ...box.customData,
      control: writeControl(control),
      ...(frame?.customData?.scene && { scenePart: id }),
    },
  });
  drawControl(draft, id);
};

export const addControlTools = ({
  tool,
  json,
  READ,
  CHANGE,
  ifRevision,
  sceneOf,
  partsIn,
  ask,
  once,
}) => {
  const sceneId = z.string().describe("the id of the scene, from list_scenes");
  const controlId = z.string().describe("the id of a control, or its name");
  const idempotencyKey = z.string().max(80).optional();
  const sessionOf = (note, id) => {
    const { x, y } = sceneOf(note, id);
    return createSession(partsIn(note, id), { origin: [x, y] });
  };
  const controlOf = (note, scene, wanted) => {
    sceneOf(note, scene);
    const boxes = partsIn(note, scene).filter(({ customData }) =>
      readControl(customData),
    );
    const box =
      boxes.find(({ id }) => id === wanted) ??
      boxes.find(({ customData }) => customData.control.name === wanted);
    if (!box) {
      throw new Error(
        `There is no control "${wanted}" in this scene. list_controls tells them.`,
      );
    }
    return box;
  };
  const problemsOf = (note, scene, control) =>
    sessionOf(note, scene).problems.filter(
      (problem) => !control || problem.control === control,
    );
  const told = (note, scene, id, more = {}) =>
    json({
      controlId: id,
      ...more,
      problems: problemsOf(note, scene, id),
      revision: note.revision,
    });

  /** Where there is room: below the other controls, or at the right. */
  const roomFor = (note, frame, [width, height]) => {
    const boxes = partsIn(note, frame.id).filter(({ customData }) =>
      readControl(customData),
    );
    if (!boxes.length) {
      return [frame.x + frame.width + 12, frame.y + 24];
    }
    const x = Math.min(...boxes.map((box) => box.x));
    const column = boxes.filter(
      (box) => box.x < x + width && box.x + box.width > x,
    );
    const y = Math.max(...column.map((box) => box.y + box.height)) + 8;
    return y + height < frame.y + Math.max(frame.height, 700)
      ? [x, y]
      : [Math.max(...boxes.map((box) => box.x + box.width)) + 12, frame.y + 24];
  };
  const create = async (note, scene, control, at, options) => {
    const frame = sceneOf(note, scene);
    const [usualWidth, usualHeight] = sizeOf(
      control.kind,
      control.vertical === true,
    );
    const { width = usualWidth, height = usualHeight } = at;
    const [freeX, freeY] = roomFor(note, frame, [width, height]);
    const { x = freeX, y = freeY } = at;
    return note.edit((draft) => {
      const [box] = createElements({
        ...{ type: "rectangle", x, y, width, height },
        roughness: 0,
      });
      draft.add([box]);
      draft.set(scene, {
        width: Math.max(frame.width, x + width + 24 - frame.x),
        height: Math.max(frame.height, y + height + 24 - frame.y),
      });
      draft.putInFrame([box.id], scene);
      setControl(draft, box.id, control);
      return box.id;
    }, options);
  };
  const change = (note, box, make, options) =>
    note.edit((draft) => {
      const control = readControl(draft.get(box.id).customData);
      setControl(draft, box.id, make(control));
    }, options);

  const at = {
    x: z.number().optional().describe("where there is room, if left out"),
    y: z.number().optional(),
    width: z.number().min(40).max(4000).optional(),
    height: z.number().min(24).max(4000).optional(),
  };
  const FAILS =
    " `problems` tells what is wrong with what it is tied to; such a binding does nothing.";

  tool(
    "create_control",
    `Puts a control into a scene: a slider, switch, button, number, knob, XY pad, display or graph, drawn on the canvas. People use it in the interaction mode; while the scene plays, what it sets changes at once, except for how things begin (tilt, length, start speed), which puts the scene back to its start.${FAILS}`,
    { sceneId, ...controlShape(), ...at, ifRevision, idempotencyKey },
    (note, { sceneId, x, y, width, height, ifRevision, ...control }) =>
      once(note, control.idempotencyKey, async () => {
        const id = await create(
          note,
          sceneId,
          control,
          { x, y, width, height },
          { ifRevision },
        );
        return told(note, sceneId, id);
      }),
  );
  tool(
    "update_control",
    `Changes what is given of a control, and keeps the rest.${FAILS}`,
    {
      sceneId,
      controlId,
      ...Object.fromEntries(
        Object.entries(controlShape()).map(([key, schema]) => [
          key,
          schema.optional(),
        ]),
      ),
      ifRevision,
    },
    async (note, { sceneId, controlId, ifRevision, ...changes }) => {
      const box = controlOf(note, sceneId, controlId);
      await change(note, box, (control) => ({ ...control, ...changes }), {
        ifRevision,
      });
      return told(note, sceneId, box.id);
    },
    CHANGE,
  );
  tool(
    "list_controls",
    "The controls of a scene as the document has them, with what each is tied to.",
    { sceneId },
    (note, { sceneId }) => {
      sceneOf(note, sceneId);
      return json({
        controls: partsIn(note, sceneId).flatMap(
          ({ id, x, y, width, height, customData }) => {
            const control = readControl(customData);
            return control
              ? { controlId: id, x, y, width, height, ...writeControl(control) }
              : [];
          },
        ),
        problems: problemsOf(note, sceneId),
        revision: note.revision,
      });
    },
    READ,
  );
  tool(
    "list_bindable_properties",
    'What of a thing can be set or shown by a control: its name, unit, limits, what it is as drawn, whether it can be written and read, whether it may change while the scene plays (`live`; else the scene goes back to its start), and which controls suit it. For several ids: what they have in common. "scene" is the whole scene.',
    { sceneId, of: z.array(z.string()).min(1).max(50) },
    (note, { sceneId, of }) => {
      const { context } = sessionOf(note, sceneId);
      const all = of.map((id) => {
        const found = propertiesOf(context, id);
        if (!found.length) {
          throw new Error(`"${id}" is no part of this scene.`);
        }
        return found;
      });
      const common = all[0].filter((property) =>
        all.every((others) => others.includes(property)),
      );
      return json({
        properties: common.map((property) => ({
          property: property.id,
          name: property.name.en,
          group: property.group,
          type: property.type,
          ...(property.unit && { unit: property.unit }),
          ...(property.type === "number" && {
            min: property.min,
            max: property.max,
            step: property.step,
          }),
          default: property.usual(context, of[0]),
          writable: !!property.write,
          readable: property.type !== "action",
          live: property.live || !of.some((id) => context.inPhysics(id)),
          controls: property.controls,
        })),
      });
    },
    READ,
  );

  tool(
    "create_binding",
    `Ties a control to a property of a thing, or of many.${FAILS}`,
    { sceneId, controlId, ...bindingShape(), ifRevision },
    async (note, { sceneId, controlId, ifRevision, ...binding }) => {
      const box = controlOf(note, sceneId, controlId);
      const bindingId = binding.id ?? newId().slice(0, 8);
      await change(
        note,
        box,
        (control) => {
          if (control.bindings.some(({ id }) => id === bindingId)) {
            throw new Error(`There is a binding "${bindingId}" already.`);
          }
          return {
            ...control,
            bindings: [...control.bindings, { ...binding, id: bindingId }],
          };
        },
        { ifRevision },
      );
      return told(note, sceneId, box.id, { bindingId });
    },
  );
  const bindingId = z.string().max(40);
  tool(
    "update_binding",
    `Changes what is given of a binding, and keeps the rest.${FAILS}`,
    {
      sceneId,
      controlId,
      bindingId,
      ...bindingShape(),
      id: z.undefined().optional(),
      to: bindingShape().to.optional(),
      ifRevision,
    },
    async (note, input) => {
      const { sceneId, controlId, bindingId, ifRevision, ...changes } = input;
      const box = controlOf(note, sceneId, controlId);
      await change(
        note,
        box,
        (control) => {
          if (!control.bindings.some(({ id }) => id === bindingId)) {
            throw new Error(`There is no binding "${bindingId}".`);
          }
          return {
            ...control,
            bindings: control.bindings.map((binding) =>
              binding.id === bindingId ? { ...binding, ...changes } : binding,
            ),
          };
        },
        { ifRevision },
      );
      return told(note, sceneId, box.id, { bindingId });
    },
    CHANGE,
  );
  tool(
    "remove_binding",
    "Unties a control from what a binding named.",
    { sceneId, controlId, bindingId, ifRevision },
    async (note, { sceneId, controlId, bindingId, ifRevision }) => {
      const box = controlOf(note, sceneId, controlId);
      await change(
        note,
        box,
        (control) => {
          const bindings = control.bindings.filter(
            ({ id }) => id !== bindingId,
          );
          if (bindings.length === control.bindings.length) {
            throw new Error(`There is no binding "${bindingId}".`);
          }
          return { ...control, bindings };
        },
        { ifRevision },
      );
      return told(note, sceneId, box.id, { removed: bindingId });
    },
    CHANGE,
  );
  tool(
    "list_bindings",
    "What the controls of a scene are tied to, and what is wrong with it.",
    { sceneId, controlId: controlId.optional() },
    (note, { sceneId, controlId }) => {
      const session = sessionOf(note, sceneId);
      const only = controlId && controlOf(note, sceneId, controlId).id;
      return json({
        bindings: [...session.controls].flatMap(([id, control]) =>
          only && id !== only
            ? []
            : control.bindings.map((binding) => ({
                controlId: id,
                name: control.name,
                ...binding,
                problem: session.problems.find(
                  (problem) =>
                    problem.control === id && problem.binding === binding.id,
                ),
              })),
        ),
      });
    },
    READ,
  );
  tool(
    "validate_bindings",
    "Tells what is wrong with the controls of a scene: things that are gone (missing), properties they don't have (property), kinds of value that don't fit (type), what can't be set or shown (way), formulas that can't be read (formula), controls that depend on themselves (cycle), and starts that would change all the time (start).",
    { sceneId },
    (note, { sceneId }) => {
      const problems = problemsOf(note, sceneId);
      return json({ valid: !problems.length, problems });
    },
    READ,
  );

  // ---- displays ----

  tool(
    "create_measurement",
    `Puts a display into a scene that shows a property while it plays: speed, energy, a force.${FAILS}`,
    {
      sceneId,
      ...place().shape,
      kind: z.enum(["value", "gauge", "progress"]).default("value"),
      ...{ label: controlShape().label, name: controlShape().name },
      ...{ digits: controlShape().digits, color: controlShape().color },
      ...{ min: number().optional(), max: number().optional() },
      ...at,
      ifRevision,
    },
    async (note, { sceneId, of, property, ifRevision, ...given }) => {
      const { context } = sessionOf(note, sceneId);
      const found = findProperty(context, of, property);
      const { x, y, width, height, ...control } = given;
      const id = await create(
        note,
        sceneId,
        {
          label: found?.name.tr,
          unit: found?.unit,
          min: found?.min,
          max: found?.max,
          ...control,
          bindings: [
            { id: newId().slice(0, 8), way: "read", to: [{ of, property }] },
          ],
        },
        { x, y, width, height },
        { ifRevision },
      );
      return told(note, sceneId, id);
    },
  );
  tool(
    "create_live_graph",
    `Puts a graph into a scene that is drawn while it plays, stops with it and is cleared with its reset. \`across\` makes it a phase portrait; else it is against time.${FAILS}`,
    {
      sceneId,
      label: controlShape().label,
      series: controlShape().series.unwrap(),
      across: controlShape().across,
      span: controlShape().span,
      ...at,
      ifRevision,
    },
    async (
      note,
      { sceneId, label, series, across, span, ifRevision, ...at },
    ) => {
      const id = await create(
        note,
        sceneId,
        { kind: "graph", label, series, across, span },
        at,
        { ifRevision },
      );
      return told(note, sceneId, id);
    },
  );
  tool(
    "bind_graph_axis",
    `Says what a graph shows: x is against what (time without \`of\`), y adds a line, or replaces them all.${FAILS}`,
    {
      sceneId,
      controlId,
      axis: z.enum(["x", "y"]),
      of: z.string().optional(),
      property: z.string().optional(),
      label: z.string().max(60).optional(),
      replace: z.boolean().optional(),
      ifRevision,
    },
    async (note, input) => {
      const { sceneId, controlId, axis, of, property, label, replace } = input;
      const box = controlOf(note, sceneId, controlId);
      await change(
        note,
        box,
        (control) => {
          if (control.kind !== "graph") {
            throw new Error("That control is no graph.");
          }
          if (axis === "x") {
            return { ...control, across: of ? { of, property } : null };
          }
          const series = replace ? [] : control.series;
          return {
            ...control,
            series: [
              ...series,
              {
                ...{ of, property, label },
                color: GRAPH_COLORS[series.length % GRAPH_COLORS.length],
              },
            ],
          };
        },
        { ifRevision: input.ifRevision },
      );
      return told(note, sceneId, box.id);
    },
    CHANGE,
  );

  // ---- values ----

  const ASKED =
    " It is done on a device where the drawing is open; `status` is `client_closed` when there is none.";
  tool(
    "set_control_value",
    `Moves a control as a hand would, or presses it when \`value\` is left out. The document stays as it is, unless \`keep\`: then it is what the control has at the start.${ASKED}`,
    {
      sceneId,
      controlId,
      value: value().optional(),
      axis: z.enum(["x", "y"]).optional(),
      keep: z.boolean().optional(),
      ifRevision,
    },
    async (note, { sceneId, controlId, value, axis, keep, ifRevision }) => {
      const box = controlOf(note, sceneId, controlId);
      if (keep) {
        if (value === undefined) {
          throw new Error("Say which `value` to keep.");
        }
        await change(
          note,
          box,
          (control) => ({
            ...control,
            [axis === "y" ? "valueY" : "value"]: value,
          }),
          { ifRevision },
        );
        return told(note, sceneId, box.id, { kept: true });
      }
      const values = { sceneId, control: box.id, value, axis };
      const done = await ask(
        note,
        value === undefined ? "press" : "set",
        values,
      );
      const { controls, ...rest } = done;
      return json({ controlId: box.id, ...rest, ...controls?.[box.id] });
    },
  );
  tool(
    "get_control_value",
    "What a control shows now. `source` is `live` on a device where the drawing is open, else `document`: what it has at the start.",
    { sceneId, controlId },
    async (note, { sceneId, controlId }) => {
      const box = controlOf(note, sceneId, controlId);
      const { status, controls } = await ask(note, "controls", { sceneId });
      return json(
        controls?.[box.id]
          ? { controlId: box.id, source: "live", ...controls[box.id] }
          : {
              controlId: box.id,
              source: "document",
              status,
              value: sessionOf(note, sceneId).nowOf(box.id).value,
            },
      );
    },
    READ,
  );
  tool(
    "get_property_value",
    "What a property is now, whether or not a control shows it. `source` is `live` on a device where the drawing is open, else `document`: at the start.",
    { sceneId, ...place().shape },
    async (note, { sceneId, of, property }) => {
      const session = sessionOf(note, sceneId);
      const found = findProperty(session.context, of, property);
      if (!found) {
        throw new Error(
          `"${of}" has no property "${property}": see list_bindable_properties.`,
        );
      }
      const { status, value } = await ask(note, "property", {
        ...{ sceneId, of, property },
      });
      return json({
        ...{ of, property, unit: found.unit },
        ...(status === "done"
          ? { source: "live", value }
          : {
              source: "document",
              status,
              value: session.current({ of, property }),
            }),
      });
    },
    READ,
  );
};
