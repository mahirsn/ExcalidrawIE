/**
 * What an agent can do with scenes: simulations that are part of a drawing
 * (excalidraw-app/scenes). What a scene is, is written in the drawing here,
 * as one step that people can undo. What happens in it happens on a device
 * where the drawing is open: that is asked, and answers for itself.
 */
import { z } from "zod";

import { addControlTools } from "./controls.mjs";
import { createElements, newId } from "./elements.mjs";
import { mechanismOf, tellCapabilities, validateAll } from "./scene-model.mjs";

const isRecord = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isScene = (element) =>
  element.type === "frame" &&
  isRecord(element.customData?.scene) &&
  element.customData.scene.v === 1;
const isPart = ({ id, customData }) => customData?.scenePart === id;

const KINDS =
  "`kind` says what makes it go: `native_physics` is reckoned by the laws of motion, `native_animation` goes by the steps it was given, `native_optics` traces light by Snell's law and Fresnel's equations, `native_waves` solves the wave equation on water and strings, `native_circuit` solves Kirchhoff's laws, `native_gas` flies particles about, `native_heat` reckons heat, melting and boiling, `interactive_exercise` is dragged and tapped, `analytical_visualization` only follows formulas, `html_simulation` is a page nothing here can look into, `hybrid_simulation` is several of these, `drawing` none. A formula or a page is no proof that something is simulated.";

/** the limits are the app's own: see scenes/model.ts there */
const settings = {
  autoplay: z
    .boolean()
    .optional()
    .describe("plays as soon as it is seen; otherwise it waits, ready"),
  speed: z
    .number()
    .min(0.01)
    .max(4)
    .optional()
    .describe("how fast its time goes, 1 by default"),
  trails: z.boolean().optional().describe("shows where things went"),
  arrows: z.boolean().optional().describe("shows how fast things are"),
  walls: z
    .boolean()
    .optional()
    .describe("the edges of the frame stop bodies, so nothing gets lost"),
  fieldLines: z
    .boolean()
    .optional()
    .describe(
      "draws the field lines of what has a charge, and needles that point as the field of magnets and wires does",
    ),
  potentials: z
    .boolean()
    .optional()
    .describe("draws lines of equal potential around charges"),
  seed: z.number().int().min(0).optional().describe("of what is random"),
  loop: z
    .boolean()
    .optional()
    .describe("an animation begins again when it is over"),
  stages: z
    .array(
      z.object({
        at: z.number().min(0).max(3600).describe("s since the start"),
        name: z.string().max(80),
        waits: z
          .boolean()
          .optional()
          .describe("it stops there until somebody goes on"),
      }),
    )
    .max(40)
    .optional()
    .describe("the parts of an animation, which its bar names and goes to"),
};
const NUMBERS = {
  weight: [0.05, 50],
  mass: [0.001, 10_000],
  density: [0.01, 25_000],
  depth: [0.001, 10],
  resistance: [0, 5],
  calming: [0, 20],
  bounce: [0, 1],
  friction: [0, 2],
  staticFriction: [0, 3],
  gravity: [0, 50],
  stiffness: [1, 2000],
  damping: [0, 1000],
  drag: [0, 1000],
  dragSquared: [0, 1000],
  pulls: [0, 100_000],
  charge: [-1000, 1000],
  magnetic: [-1_000_000, 1_000_000],
  electricX: [-10_000_000, 10_000_000],
  electricY: [-10_000_000, 10_000_000],
  magneticX: [-1000, 1000],
  magneticY: [-1000, 1000],
  magnet: [-1_000_000, 1_000_000],
  current: [-1_000_000, 1_000_000],
  speedX: [-100, 100],
  speedY: [-100, 100],
  spin: [-100, 100],
  forceX: [-10_000, 10_000],
  forceY: [-10_000, 10_000],
  torque: [-10_000, 10_000],
  hingeFriction: [0, 10_000],
  hingeDamping: [0, 1000],
  motorSpeed: [-100, 100],
  motorTorque: [0, 10_000],
  teeth: [3, 500],
};
const BEHAVES = [
  "moves",
  "stays",
  "rod",
  "spring",
  "rope",
  "fluid",
  "hinge",
  "field",
];

const sceneOf = (note, id) => {
  const element = note.get(id);
  if (!isScene(element)) {
    throw new Error(
      `"${id}" is not a scene. list_scenes tells their ids; convert_to_scene makes one.`,
    );
  }
  return element;
};
const inside = (note, id) =>
  note.elements().filter((element) => element.frameId === id);

const summary = (note, frame) => {
  const {
    autoplay,
    speed,
    trails,
    arrows,
    walls = false,
    fieldLines = false,
    potentials = false,
    seed,
  } = frame.customData.scene;
  const { x, y, width, height } = frame;
  return {
    sceneId: frame.id,
    name: frame.name ?? "",
    area: { x, y, width, height },
    parts: inside(note, frame.id).filter(isPart).length,
    kind: mechanismOf(inside(note, frame.id).filter(isPart)).kind,
    ...{ autoplay, speed, trails, arrows, walls, seed },
    ...{ fieldLines, potentials },
  };
};

/** what the experiments gave: the same each time, so reckoned once */
const validated = new Map();

const without = (record, ...keys) =>
  Object.fromEntries(
    Object.entries(record ?? {}).filter(([key]) => !keys.includes(key)),
  );

/** Data that names ids of one scene, with those of its copy instead. */
export const renamed = (value, names) =>
  typeof value === "string"
    ? names.get(value) ?? value
    : Array.isArray(value)
    ? value.map((one) => renamed(one, names))
    : isRecord(value)
    ? Object.fromEntries(
        Object.entries(value).map(([key, one]) => [key, renamed(one, names)]),
      )
    : value;

export const copiedData = (customData, names) =>
  customData &&
  Object.fromEntries(
    Object.entries(customData).map(([key, value]) => [
      key,
      ["scene", "scenePart", "behavior", "control", "animation"].includes(key)
        ? renamed(value, names)
        : value,
    ]),
  );

export const addSceneTools = ({
  tool,
  json,
  drawPicture,
  READ,
  CHANGE,
  ifRevision,
}) => {
  const sceneId = z.string().describe("the id of the scene, from list_scenes");
  const idempotencyKey = z
    .string()
    .max(80)
    .optional()
    .describe(
      "a name of your own for this call: sent again after a timeout, it is done only once",
    );
  /** The same call twice is done once, and answered alike. */
  const once = (note, key, work) => {
    if (!key) {
      return work();
    }
    const known = note.calls.get(key);
    if (known) {
      return known;
    }
    const doing = work();
    note.calls.set(key, doing);
    doing.catch(() => note.calls.delete(key));
    for (const old of [...note.calls.keys()].slice(0, -200)) {
      note.calls.delete(old);
    }
    return doing;
  };
  const answer = (note, result) => json({ ...result, revision: note.revision });
  /** Asks the device; `status` says how that went. */
  const ask = async (note, what, values, options) => {
    const { status, value, error, device } = await note.ask(
      what,
      values,
      options,
    );
    return status === "done"
      ? {
          status,
          device,
          ...(Array.isArray(value) ? { scenes: value } : value),
        }
      : { status, ...(error && { error }) };
  };
  const ASKED =
    " It is done on a device where the drawing is open, and `now` tells how the scene is there. `status` is `client_closed` when there is none, and `timeout` when none answered; nothing has happened then.";

  tool(
    "list_scenes",
    `Lists the scenes of the note: simulations that are part of the drawing, each in a frame. ${KINDS} \`live\` tells how they are on a device where the drawing is open now, if there is one.`,
    {},
    async (note) => {
      const scenes = note.elements().filter(isScene);
      const live = scenes.length ? await ask(note, "list", {}) : null;
      return answer(note, {
        scenes: scenes.map((frame) => summary(note, frame)),
        live,
      });
    },
    READ,
  );

  tool(
    "get_scene",
    "Everything the document says about a scene: its settings and its parts, how each behaves, and what in the frame is no part of it (notes that somebody wrote).",
    { sceneId },
    (note, { sceneId }) => {
      const frame = sceneOf(note, sceneId);
      const all = inside(note, sceneId);
      return answer(note, {
        ...summary(note, frame),
        definition: frame.customData.scene,
        parts: all
          .filter(isPart)
          .map(({ id, type, x, y, width, height, angle, ...rest }) => ({
            ...{ id, type, x, y, width, height, angle },
            ...(rest.points && { points: rest.points }),
            ...(rest.text && { text: rest.text }),
            ...(rest.locked && { locked: true }),
            physics: rest.customData?.physics,
            behavior: rest.customData?.behavior,
            animation: rest.customData?.animation,
            optics: rest.customData?.optics,
            wave: rest.customData?.wave,
            circuit: rest.customData?.circuit,
            gas: rest.customData?.gas,
            heat: rest.customData?.heat,
            matter: rest.customData?.matter,
            vessel: rest.customData?.vessel,
            control: rest.customData?.control,
          })),
        others: all.filter((element) => !isPart(element)).map(({ id }) => id),
      });
    },
    READ,
  );

  tool(
    "convert_to_scene",
    "Makes a lasting simulation of a frame, or of elements (a frame is put around them). It waits in the drawing, ready, with a bar to play, stop, step and put it back; it is still there when the note is opened again. One step to undo. `mechanism` tells what was found in it: `bodies` that will move, and of these `automatic` ones, which do so only because they are circles or boxes. Set `behaves` to `stays`, and `collides` to false, for those that are only drawn.",
    {
      frameId: z.string().optional().describe("everything in this frame"),
      ids: z.array(z.string()).min(1).max(400).optional(),
      name: z.string().max(80).optional().describe("the title of the frame"),
      ...settings,
      ifRevision,
      idempotencyKey,
    },
    (note, { frameId, ids, name, ifRevision, idempotencyKey, ...given }) =>
      once(note, idempotencyKey, async () => {
        if (!frameId === !ids) {
          throw new Error("Give either `frameId` or `ids`.");
        }
        // also when this server was started anew since
        const before =
          idempotencyKey &&
          note
            .elements()
            .find(({ customData }) => customData?.sceneCall === idempotencyKey);
        if (before) {
          return answer(note, { sceneId: before.id, already: true });
        }
        const sceneId = await note.edit(
          (draft) => {
            let frame = frameId && draft.get(frameId);
            if (frame && frame.type !== "frame") {
              throw new Error(`"${frameId}" is not a frame.`);
            }
            if (frame && isScene(frame)) {
              throw new Error(`"${frameId}" is a scene already.`);
            }
            const parts = (
              ids
                ? draft.whole(ids)
                : draft
                    .elements()
                    .filter((element) => element.frameId === frameId)
            ).filter(({ type }) => type !== "frame");
            if (!parts.length) {
              throw new Error("There is nothing in it.");
            }
            if (
              parts.some(
                (part) =>
                  isPart(part) &&
                  part.frameId &&
                  draft.has(part.frameId) &&
                  isScene(draft.get(part.frameId)),
              )
            ) {
              throw new Error("Some of it is part of another scene.");
            }
            if (!frame) {
              const [x1, y1, x2, y2] = draft.bounds(parts.map(({ id }) => id));
              const id = newId();
              draft.add([
                {
                  ...createElements({
                    type: "frame",
                    x: x1 - 40,
                    y: y1 - 40,
                    width: x2 - x1 + 80,
                    height: y2 - y1 + 80,
                    name,
                  })[0],
                  id,
                },
              ]);
              draft.putInFrame(
                parts.map(({ id: own }) => own),
                id,
              );
              frame = draft.get(id);
            }
            draft.set(frame.id, {
              ...(name !== undefined && { name }),
              customData: {
                ...frame.customData,
                scene: {
                  v: 1,
                  autoplay: false,
                  speed: 1,
                  trails: false,
                  arrows: false,
                  walls: false,
                  seed: 1,
                  ...given,
                  frame: frame.id,
                },
                ...(idempotencyKey && { sceneCall: idempotencyKey }),
              },
            });
            for (const { id } of parts) {
              draft.set(id, {
                customData: { ...draft.get(id).customData, scenePart: id },
              });
            }
            return frame.id;
          },
          { ifRevision },
        );
        return answer(note, {
          sceneId,
          status: "ready",
          mechanism: mechanismOf(inside(note, sceneId).filter(isPart)),
        });
      }),
  );

  tool(
    "update_scene",
    "Changes the settings of a scene, or which elements are its parts. The start of a scene is how its elements are drawn: update_elements changes that.",
    {
      sceneId,
      name: z.string().max(80).optional(),
      ...settings,
      addParts: z.array(z.string()).max(400).optional(),
      removeParts: z.array(z.string()).max(400).optional(),
      ifRevision,
      idempotencyKey,
    },
    (note, { sceneId, name, addParts, removeParts, ...input }) =>
      once(note, input.idempotencyKey, async () => {
        const { ifRevision } = input;
        const given = without(input, "ifRevision", "idempotencyKey");
        sceneOf(note, sceneId);
        await note.edit(
          (draft) => {
            const { customData } = draft.get(sceneId);
            draft.set(sceneId, {
              ...(name !== undefined && { name }),
              customData: {
                ...customData,
                scene: { ...customData.scene, ...given },
              },
            });
            if (addParts?.length) {
              draft.putInFrame(addParts, sceneId);
            }
            for (const id of addParts ?? []) {
              draft.set(id, {
                customData: { ...draft.get(id).customData, scenePart: id },
              });
            }
            for (const id of removeParts ?? []) {
              draft.set(id, {
                customData: without(draft.get(id).customData, "scenePart"),
              });
            }
          },
          { ifRevision },
        );
        return answer(note, { updated: sceneId });
      }),
    CHANGE,
  );

  tool(
    "detach_scene",
    "Turns a scene back into an ordinary drawing in a frame. How its things behave stays with them.",
    { sceneId, ifRevision, idempotencyKey },
    (note, { sceneId, ifRevision, idempotencyKey }) =>
      once(note, idempotencyKey, async () => {
        sceneOf(note, sceneId);
        await note.edit(
          (draft) => {
            const own = draft
              .elements()
              .filter(
                ({ id, frameId }) => frameId === sceneId || id === sceneId,
              );
            for (const { id, customData } of own) {
              draft.set(id, {
                customData: without(
                  customData,
                  "scene",
                  "scenePart",
                  "sceneCall",
                ),
              });
            }
          },
          { ifRevision },
        );
        return answer(note, { detached: sceneId });
      }),
    CHANGE,
  );

  tool(
    "set_scene_parameter",
    `Sets how a part behaves at the start, in the document: ${Object.keys(
      NUMBERS,
    ).join(", ")} (numbers, SI units; weight is kg/m²), behaves (${BEHAVES.join(
      ", ",
    )}) or collides (true or false). gravity without elementId is set for all that moves. A scene that plays goes back to its start.`,
    {
      sceneId,
      elementId: z.string().optional(),
      parameter: z.enum([...Object.keys(NUMBERS), "behaves", "collides"]),
      value: z.union([z.number(), z.boolean(), z.string()]).nullable(),
      ifRevision,
      idempotencyKey,
    },
    (note, input) =>
      once(note, input.idempotencyKey, async () => {
        const { sceneId, elementId, parameter, value, ifRevision } = input;
        sceneOf(note, sceneId);
        const limits = NUMBERS[parameter];
        if (value !== null) {
          const isRight = limits
            ? typeof value === "number" &&
              value >= limits[0] &&
              value <= limits[1]
            : parameter === "behaves"
            ? BEHAVES.includes(value)
            : typeof value === "boolean";
          if (!isRight) {
            throw new Error(
              limits
                ? `${parameter} is a number from ${limits[0]} to ${limits[1]}.`
                : `${parameter} can't be ${JSON.stringify(value)}.`,
            );
          }
        }
        const parts = inside(note, sceneId).filter(isPart);
        const wanted = elementId
          ? parts.filter(({ id }) => id === elementId)
          : // what stays and what controls are drawn with know no gravity
            parts.filter(({ id }) => mechanismOf(parts).bodies.includes(id));
        if (!elementId && parameter === "gravity" && !wanted.length) {
          throw new Error("Nothing in this scene moves by the laws of motion.");
        }
        if (!wanted.length || (!elementId && parameter !== "gravity")) {
          throw new Error(
            elementId
              ? `"${elementId}" is no part of this scene.`
              : "Say which part: `elementId`.",
          );
        }
        await note.edit(
          (draft) => {
            for (const { id, customData } of wanted) {
              const rest = without(customData?.physics, parameter);
              draft.set(id, {
                customData: {
                  ...customData,
                  physics:
                    value === null ? rest : { ...rest, [parameter]: value },
                },
              });
            }
          },
          { ifRevision },
        );
        return answer(note, { changed: wanted.map(({ id }) => id) });
      }),
    CHANGE,
  );

  // ---- what happens ----

  for (const [name, what, description] of [
    ["play_scene", "play", "Plays a scene, or goes on with it."],
    ["pause_scene", "pause", "Stops a scene where it is."],
    ["reset_scene", "reset", "Puts a scene back to its start."],
  ]) {
    tool(name, description + ASKED, { sceneId }, async (note, input) => {
      sceneOf(note, input.sceneId);
      return json(await ask(note, what, input));
    });
  }
  tool(
    "step_scene",
    `Goes on by so many steps of 1/120 s and stops there, and tells where everything is then.${ASKED}`,
    { sceneId, count: z.number().int().min(1).max(1200).default(1) },
    async (note, input) => {
      sceneOf(note, input.sceneId);
      return json(await ask(note, "step", input));
    },
  );
  tool(
    "seek_scene",
    `Goes to a moment of a scene, forward or back, and stops there; tells where everything is then.${ASKED}`,
    { sceneId, time: z.number().min(0).max(600).describe("s since the start") },
    async (note, input) => {
      sceneOf(note, input.sceneId);
      return json(await ask(note, "seek", input));
    },
  );
  tool(
    "get_scene_state",
    `Where everything in a scene is now: x and y in units of the canvas, speeds in m/s (vy up), forces in N, energies in J.${ASKED}`,
    { sceneId },
    async (note, input) => {
      sceneOf(note, input.sceneId);
      return json(await ask(note, "state", input));
    },
    READ,
  );
  tool(
    "snapshot_scene",
    "A picture of a scene as it is at this moment on the device where it is open, with the state and the controls at the same step. `source` says what it is: `live` is the scene itself; `partial` is that, but pages of HTML in it can't be seen from outside, so a box with the title is drawn in the place of each (`unseen`); `placeholder` shows nothing of what goes on: there is only HTML in it, or no device answered.",
    { sceneId, size: z.number().int().min(100).max(1000).default(700) },
    async (note, input) => {
      const { x, y, width, height } = sceneOf(note, input.sceneId);
      const { picture, coverage, ...live } = await ask(note, "snapshot", input);
      const match = /^data:image\/png;base64,([A-Za-z\d+/]+=*)$/.exec(picture);
      const data =
        match?.[1] ??
        (await drawPicture(note, { x, y, width, height }))?.png.toString(
          "base64",
        );
      return {
        content: [
          ...(data ? [{ type: "image", data, mimeType: "image/png" }] : []),
          {
            type: "text",
            text: JSON.stringify({
              source: !match
                ? "placeholder"
                : { partial: "partial", placeholder: "placeholder" }[
                    coverage
                  ] ?? "live",
              ...live,
            }),
          },
        ],
      };
    },
    READ,
  );

  // ---- tests ----

  const RESULT =
    "`status` only says that the test has run. `measured.outcome` says how it went: `passed` or `failed` by what was `expect`ed, `measured` when nothing was, `unsupported_mechanism` (all of it is HTML, which can't be measured), `no_simulatable_parts`, `invalid_configuration`; `reasons` say why. `sound` only means that no number became infinite. `left`: when a body was out of the frame (s); `gone`: when it was so far away (500 m) that it was stopped there. `measured` also has samples of every body, when each first touched something (s), the most it turned (rad/s), energies (J), the worst gap in a joint (m), and what a step cost on that device (ms).";
  const told = (note, test) => json({ testId: test.id, ...test.answer });
  /** Waits a while, then says how far it is. */
  const follow = async (note, test, seconds) => {
    const end = Date.now() + seconds * 1000;
    while (test.answer.status === "running" && Date.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      const now = await note.ask(
        "result",
        { testId: test.id },
        { device: test.device },
      );
      if (now.status === "done") {
        test.answer = without(now.value, "id");
      } else {
        // the device went away with it
        test.answer = { status: now.status, error: now.error };
      }
    }
  };

  const steps = z.number().int().min(1).max(14_400).default(240);
  const every = z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("steps between two samples; 60 samples at most");
  const controls = z
    .record(z.string(), z.union([z.number(), z.boolean(), z.string()]))
    .optional()
    .describe(
      "what controls are set to before it begins, by their names or ids",
    );
  const expect = z
    .array(
      z.object({
        of: z.string().describe('id of a part or control, or "scene"'),
        property: z.string().describe("from list_bindable_properties"),
        value: z.union([z.number(), z.boolean()]),
        tolerance: z.number().min(0).describe("how far off it may be"),
        at: z.number().min(0).optional().describe("s; else at the end"),
      }),
    )
    .max(50)
    .optional()
    .describe(
      "what should be measured, reckoned by you beforehand: without it nothing is proved",
    );
  const script = z
    .array(
      z.object({
        at: z.number().min(0).optional().describe("s"),
        drag: z.string().optional().describe("id of what is dragged"),
        to: z
          .union([z.string(), z.array(z.number()).min(2).max(2)])
          .optional()
          .describe("id of a place, or [x, y] on the canvas"),
        tap: z.string().optional().describe("id of what is tapped"),
        set: z.string().optional().describe("a control, to `value`"),
        value: z.union([z.number(), z.boolean(), z.string()]).optional(),
        press: z.string().optional().describe("a button"),
        reset: z.boolean().optional(),
      }),
    )
    .max(200)
    .optional()
    .describe(
      "what somebody does meanwhile, for exercises and controls. `measured.script` tells how each went (right, wrong and back, free, tapped, hidden, placed, fixed, covered), `measured.exercise` what is where and which steps are done",
    );
  /** Has a test begin on a device; what it was asked for is kept with it. */
  const begin = async (note, what, input, wait) => {
    const id = newId();
    const begun = await note.ask(what, { ...input, testId: id });
    if (begun.status !== "done") {
      return json({ status: begun.status, error: begun.error });
    }
    const test = {
      ...{ id, what, input, device: begun.device },
      answer: { status: "running", sceneId: input.sceneId },
    };
    note.tests.set(id, test);
    for (const old of [...note.tests.keys()].slice(0, -50)) {
      note.tests.delete(old);
    }
    await follow(note, test, wait);
    return told(note, test);
  };

  tool(
    "run_scene_test",
    `Plays a copy of a scene, apart from the drawing, for a fixed number of steps of 1/120 s, and measures it. Neither the note nor what is played there changes. The same scene gives the same result. ${RESULT} When it takes longer, \`status\` is \`running\`: ask get_test_result.${ASKED}`,
    {
      sceneId,
      steps,
      every,
      changes: z
        .record(z.string(), z.object({}).passthrough())
        .optional()
        .describe(
          'physics of parts, only for this test: {"id of a part": {"friction": 0.1}}',
        ),
      controls,
      expect,
      script,
      idempotencyKey,
    },
    (note, { idempotencyKey, ...input }) => {
      sceneOf(note, input.sceneId);
      return once(note, idempotencyKey, () => begin(note, "test", input, 8));
    },
    READ,
  );
  const testId = z
    .string()
    .describe("from run_scene_test, start_live_test or replay_test");
  const testOf = (note, id) => {
    const test = note.tests.get(id);
    if (!test) {
      throw new Error(`There is no test "${id}".`);
    }
    return test;
  };
  tool(
    "get_test_result",
    `How a test went. ${RESULT}`,
    { testId, cancel: z.boolean().optional().describe("stops it instead") },
    async (note, { testId, cancel }) => {
      const test = testOf(note, testId);
      if (cancel && test.answer.status === "running") {
        await note.ask("cancel", { testId }, { device: test.device });
      }
      await follow(note, test, 8);
      return told(note, test);
    },
    READ,
  );

  // ---- tests that people see ----

  const LIVE = {
    title: z
      .string()
      .max(40)
      .optional()
      .describe("what is tested: people read it at the scene meanwhile"),
    speed: z
      .number()
      .min(0.1)
      .max(4)
      .default(1)
      .describe("of the clock; what is measured doesn't depend on it"),
    focus: z
      .boolean()
      .default(true)
      .describe("brings the scene on the screen, unless somebody draws there"),
    back: z
      .boolean()
      .default(true)
      .describe(
        "afterwards the scene is at its start again, with its controls as they were; false: it stands where the test ended, for a snapshot",
      ),
  };
  const SEEN =
    "It is the scene itself that plays, not a copy; the drawing doesn't change. `stopped` by `person` means that somebody ended it or took something in it: don't start it again unasked. It only goes on while the scene is on a screen (`waiting`).";
  tool(
    "start_live_test",
    `Like run_scene_test, with the same steps and the same result, but played on the screen where the drawing is open, so that people can watch it. ${SEEN} It answers at once: ask get_test_progress, then get_test_result.${ASKED}`,
    {
      sceneId,
      steps,
      every,
      controls,
      expect,
      script,
      ...LIVE,
      idempotencyKey,
    },
    (note, { idempotencyKey, ...input }) => {
      sceneOf(note, input.sceneId);
      return once(note, idempotencyKey, () => begin(note, "live", input, 0));
    },
    READ,
  );
  tool(
    "stop_live_test",
    "Ends a test on the screen before its end; what was measured until then is told.",
    { testId },
    async (note, input) => {
      const test = testOf(note, input.testId);
      if (test.answer.status === "running") {
        await note.ask("cancel", input, { device: test.device });
      }
      await follow(note, test, 3);
      return told(note, test);
    },
    READ,
  );
  tool(
    "get_test_progress",
    "How far a test is: steps made, of how many, or its `outcome` once it is over.",
    { testId },
    async (note, input) => {
      const test = testOf(note, input.testId);
      await follow(note, test, 0.3);
      const { measured, ...answer } = test.answer;
      return json({ testId: test.id, ...answer, outcome: measured?.outcome });
    },
    READ,
  );
  tool(
    "replay_test",
    `Plays a test again with all it was given, on the screen. ${SEEN}`,
    { testId, ...LIVE },
    async (note, { testId, ...how }) => {
      const { input } = testOf(note, testId);
      if (!input?.sceneId) {
        throw new Error("That was no test of a scene.");
      }
      if (input.changes) {
        throw new Error(
          "That test changed parts of its copy (`changes`). On the screen the scene stays as it is in the drawing: set controls instead.",
        );
      }
      sceneOf(note, input.sceneId);
      return begin(note, "live", { ...input, ...how }, 0);
    },
    READ,
  );
  tool(
    "focus_scene",
    `Brings a scene on the screen, unless somebody is drawing there.${ASKED}`,
    { sceneId },
    async (note, input) => {
      sceneOf(note, input.sceneId);
      return json(await ask(note, "focus", input));
    },
    READ,
  );
  tool(
    "get_active_scene",
    `Which scenes are on the screen where the drawing is open, the largest first (\`active\`), and how they are.${ASKED}`,
    {},
    async (note) => json(await ask(note, "active", {})),
    READ,
  );

  // ---- what the engine can do ----

  tool(
    "get_engine_capabilities",
    "What is really simulated here and what isn't: every mechanism with its solver, whether it is there, checked against known results (`validated`), and its limits. With `mechanism`: its properties, measurements and experiments in full. Ask this before you build a scene; what is `not_implemented` can only be drawn or shown by formulas, and has to be called that.",
    { mechanism: z.string().optional() },
    async (_, { mechanism }) => json(tellCapabilities(mechanism)),
    READ,
  );
  tool(
    "get_validation_results",
    "Experiments with a known outcome (free fall, friction, pendulums, springs, collisions and so on), played by the same engine now: the value of the formula, the measured one, errors, tolerance, and what a step cost (ms). `fine` makes the steps of the engine coarser (0.5) or finer (2): results have to agree. On `device` it runs where the drawing is open; it answers with a testId when that takes longer.",
    {
      mechanism: z.string().optional().describe("only on the server"),
      fine: z.union([z.literal(0.5), z.literal(1), z.literal(2)]).default(1),
      where: z.enum(["server", "device"]).default("server"),
    },
    async (note, { mechanism, fine, where }) => {
      if (where === "device") {
        return begin(note, "validate", { fine }, 20);
      }
      // it is the same each time: reckoned once
      const key = `${fine} ${mechanism ?? ""}`;
      if (mechanism) {
        tellCapabilities(mechanism);
      }
      const result = validated.get(key) ?? validateAll(fine, mechanism);
      validated.set(key, result);
      return json({ ranOn: "server", ...result });
    },
    READ,
  );

  addControlTools({
    ...{ tool, json, READ, CHANGE, ifRevision },
    ...{ sceneOf, ask, once },
    partsIn: (note, id) => inside(note, id).filter(isPart),
  });
};
