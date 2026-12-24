/**
 * What an agent may do with the scenes on this device: see how they are,
 * play them, and test copies of them. It changes nothing in the document;
 * that is done where the agent is, as one step that a person can undo.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { answerAgents } from "../agents/channel";
import { readRules } from "../physics/rules";

import { isScene, partsOf, readDefinition } from "./model";

import type { AgentCommand } from "../agents/channel";
import type { Value } from "./controls";
import type { Host, TrialEnd } from "./host";
import type { Expected } from "./measure";
import type { Order } from "./rehearse";

const MOST_STEPS = 120 * 120;
const MOST_SAMPLES = 60;
/** a sample tells about every body: so many in all */
const MOST_TOLD = 2000;
/** what takes longer than this is stopped, in ms */
const LONGEST = 60_000;
const MOST_TESTS = 2;
/** results are kept until so many others came */
const KEPT = 20;

type Test = {
  id: string;
  sceneId: string;
  /** `stopped`: before its end, `by` whom */
  status: "running" | "done" | "failed" | "cancelled" | "stopped";
  /** on the screen, where people see it */
  live?: true;
  by?: TrialEnd;
  measured?: unknown;
  error?: string;
  stop?: () => void;
};

const numberOf = (value: unknown, least: number, most: number, usual: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(most, Math.max(least, Math.round(value)))
    : usual;
const short = (value: unknown): unknown =>
  typeof value === "number"
    ? Number(value.toFixed(4))
    : Array.isArray(value)
    ? value.map(short)
    : value && typeof value === "object"
    ? Object.fromEntries(
        Object.entries(value).map(([key, one]) => [key, short(one)]),
      )
    : value;

export const serveAgents = (api: ExcalidrawImperativeAPI, host: Host) => {
  const tests = new Map<string, Test>();

  const sceneOf = (values: Record<string, unknown>) => {
    const element = api
      .getSceneElements()
      .find((candidate) => candidate.id === values.sceneId);
    if (!element || !isScene(element)) {
      throw new Error(`There is no scene "${values.sceneId}" on this device.`);
    }
    return element;
  };
  const infoOf = (id: string) => {
    const { definition, status, trial, ...info } = host.info(id)!;
    return {
      ...info,
      ...{ now: status, speed: definition.speed },
      ...(trial && { testing: trial.title }),
    };
  };
  const stateOf = async (id: string) => {
    const now = host.state(id);
    if (now) {
      return now;
    }
    if (host.info(id)?.changed) {
      // its controls were set, and it is away from the screen since
      return (await host.open(id))?.state();
    }
    const { createSession } = await import("./session");
    return createSession(partsOf(api.getSceneElements(), id)).state();
  };

  const controlsNow = async (id: string) => {
    const session = await host.open(id);
    return Object.fromEntries(
      [...(session?.controls ?? [])].map(([control, { name }]) => {
        const { value, points } = session!.nowOf(control);
        return [
          control,
          short({
            name,
            value,
            ...(points && {
              // the last of them: a graph has up to 1800
              points: points.map((line) => line.slice(-20)),
            }),
          }),
        ];
      }),
    );
  };

  const told = ({ stop, ...test }: Test) => ({
    ...test,
    ...(test.live &&
      test.status === "running" && {
        progress: host.tested(test.sceneId),
        // then it waits until somebody sees it
        waiting: !host.seen(test.sceneId) || document.hidden,
      }),
  });
  const keepTest = (test: Test) => {
    tests.set(test.id, test);
    for (const old of [...tests.keys()].slice(0, -KEPT)) {
      if (tests.get(old)!.status !== "running") {
        tests.delete(old);
      }
    }
    return told(test);
  };
  /** The one with that id if it was asked for twice; or the new id. */
  const idOf = ({ values }: AgentCommand): string | Test => {
    const id = String(values.testId ?? "").slice(0, 80);
    if (!id) {
      throw new Error("A test needs an id.");
    }
    return tests.get(id) ?? id;
  };
  const taskOf = (
    values: Record<string, unknown>,
    scene: ExcalidrawElement,
    parts: number,
  ) => {
    const steps = numberOf(values.steps, 1, MOST_STEPS, 240);
    const samples = Math.max(
      2,
      Math.min(MOST_SAMPLES, Math.floor(MOST_TOLD / Math.max(1, parts))),
    );
    return {
      steps,
      every: Math.max(
        numberOf(values.every, 1, MOST_STEPS, steps),
        Math.ceil(steps / samples),
      ),
      controls: (values.controls ?? {}) as Record<string, unknown>,
      frame: [scene.x, scene.y, scene.width, scene.height] as const,
      walls: !!readDefinition(scene)?.walls,
      expect: (Array.isArray(values.expect) ? values.expect : []) as Expected[],
      script: (Array.isArray(values.script) ? values.script : []) as Order[],
    };
  };

  /** Plays a test where people see it, and can stop it. */
  const startLive = async (command: AgentCommand) => {
    const id = idOf(command);
    if (typeof id !== "string") {
      return told(id);
    }
    const { values } = command;
    const scene = sceneOf(values);
    if (host.info(scene.id)?.trial) {
      throw new Error("Another test is running in this scene.");
    }
    if (values.focus !== false) {
      host.focus(scene.id);
    }
    const task = taskOf(
      values,
      scene,
      partsOf(api.getSceneElements(), scene.id).length,
    );
    const begun = await host.test(scene.id, {
      task,
      title: String(values.title || "").slice(0, 40),
      speed: Math.min(4, Math.max(0.1, Number(values.speed) || 1)),
      back: values.back !== false,
      onEnd: (measured, by) => {
        const now = tests.get(id);
        if (now) {
          const rest = short({ ...measured, every: task.every }) as object;
          tests.set(id, {
            ...now,
            ...(by === "done"
              ? { status: "done", measured: rest }
              : {
                  ...{ status: "stopped", by },
                  measured: {
                    ...rest,
                    outcome: "interrupted",
                    reasons: ["It was stopped before its end."],
                  },
                }),
          });
        }
      },
    });
    if (!begun) {
      throw new Error("The scene couldn't be opened.");
    }
    return keepTest({
      ...{ id, sceneId: scene.id, status: "running", live: true },
      stop: () => host.stopTest(scene.id, "agent"),
    });
  };

  const startTest = (command: AgentCommand) => {
    const id = idOf(command);
    if (typeof id !== "string") {
      return told(id);
    }
    const { values } = command;
    if (
      [...tests.values()].filter(
        ({ status, live }) => status === "running" && !live,
      ).length >= MOST_TESTS
    ) {
      throw new Error("Other tests are still running.");
    }
    if (command.do === "validate") {
      return runApart(id, "", { validate: values.fine }, 0);
    }
    const scene = sceneOf(values);
    const changes = (values.changes ?? {}) as Record<string, any>;
    // a copy: neither the note nor what is played there hears of it
    const parts = structuredClone(partsOf(api.getSceneElements(), scene.id));
    for (const part of parts as any[]) {
      if (Object.hasOwn(changes, part.id)) {
        part.customData = {
          ...part.customData,
          physics: {
            ...readRules(part),
            ...readRules({ customData: { physics: changes[part.id] } }),
          },
        };
      }
    }
    const task = taskOf(values, scene, parts.length);
    return runApart(id, scene.id, { parts, ...task }, task.every);
  };

  const runApart = (
    id: string,
    sceneId: string,
    message: unknown,
    every: number,
  ) => {
    const worker = new Worker(new URL("./test.worker.ts", import.meta.url), {
      type: "module",
    });
    const end = (change: Partial<Test>) => {
      window.clearTimeout(timer);
      worker.terminate();
      const now = tests.get(id);
      if (now?.status === "running") {
        tests.set(id, { ...now, stop: undefined, ...change });
      }
    };
    const timer = window.setTimeout(
      () => end({ status: "failed", error: "It took too long." }),
      LONGEST,
    );
    worker.onmessage = ({ data }) => {
      const measured = data.measured as object | undefined;
      end(
        measured
          ? {
              status: "done",
              measured: short(every ? { ...measured, every } : measured),
            }
          : { status: "failed", error: data.error },
      );
    };
    worker.onerror = ({ message }) => end({ status: "failed", error: message });
    worker.postMessage(message);
    return keepTest({
      ...{ id, sceneId, status: "running" },
      stop: () => end({ status: "cancelled" }),
    });
  };

  /** What the agent changed just before may still be on its way. */
  const catchUp = async (needs: unknown) => {
    const wanted = (Array.isArray(needs) ? needs.slice(0, 500) : []).filter(
      (need): need is [id: string, version: number, nonce?: number] =>
        Array.isArray(need) &&
        typeof need[0] === "string" &&
        typeof need[1] === "number",
    );
    const isThere = () => {
      const versions = new Map(
        api
          .getSceneElementsIncludingDeleted()
          .map((element) => [element.id, element]),
      );
      return wanted.every(([id, version, nonce]) => {
        const own = versions.get(id);
        // as new, but another one: what the agent changed was not taken
        return (
          !!own &&
          (own.version > version ||
            (own.version === version &&
              (nonce === undefined || own.versionNonce === nonce)))
        );
      });
    };
    for (let i = 0; wanted.length && !isThere(); i++) {
      if (i > 60) {
        throw new Error("The last changes haven't arrived on this device yet.");
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };

  const run = async (command: AgentCommand): Promise<unknown> => {
    const { values } = command;
    await catchUp(values.needs);
    if (
      [
        ...["play", "pause", "reset", "step", "seek"],
        ...["set", "press", "defaults"],
      ].includes(command.do) &&
      host.info(sceneOf(values).id)?.trial
    ) {
      throw new Error(
        "A test is running in this scene. Stop it first (stop_live_test), or wait for its end.",
      );
    }
    switch (command.do) {
      case "hello":
        return { scenes: host.list().length };
      case "list":
        return host.list().map(({ id }) => infoOf(id));
      case "play": {
        const { id } = sceneOf(values);
        await host.play(id);
        return infoOf(id);
      }
      case "pause": {
        const { id } = sceneOf(values);
        host.pause(id);
        return infoOf(id);
      }
      case "reset": {
        const { id } = sceneOf(values);
        host.reset(id);
        return infoOf(id);
      }
      case "step": {
        const { id } = sceneOf(values);
        await host.step(id, numberOf(values.count, 1, 1200, 1));
        return { ...infoOf(id), state: short(await stateOf(id)) };
      }
      case "seek": {
        const { id } = sceneOf(values);
        // a moment lies between whole seconds, too
        const time = Number(values.time);
        await host.seek(
          id,
          Number.isFinite(time) ? Math.min(600, Math.max(0, time)) : 0,
        );
        return { ...infoOf(id), state: short(await stateOf(id)) };
      }
      case "state": {
        const { id } = sceneOf(values);
        return { ...infoOf(id), state: short(await stateOf(id)) };
      }
      case "set": {
        const { id } = sceneOf(values);
        const control = String(values.control);
        const { value } = values;
        if (
          !["number", "boolean", "string"].includes(typeof value) ||
          !(await host.setControl(
            id,
            control,
            value as Value,
            values.axis === "y" ? "y" : "x",
          ))
        ) {
          throw new Error(`There is no control "${control}" in this scene.`);
        }
        return { ...infoOf(id), controls: await controlsNow(id) };
      }
      case "press": {
        const { id } = sceneOf(values);
        const control = String(values.control);
        if (!(await host.press(id, control))) {
          throw new Error(`There is no control "${control}" in this scene.`);
        }
        return { ...infoOf(id), controls: await controlsNow(id) };
      }
      case "defaults": {
        const { id } = sceneOf(values);
        host.defaults(id);
        return { ...infoOf(id), controls: await controlsNow(id) };
      }
      case "controls": {
        const { id } = sceneOf(values);
        return { ...infoOf(id), controls: await controlsNow(id) };
      }
      case "property": {
        const { id } = sceneOf(values);
        const session = await host.open(id);
        return {
          ...infoOf(id),
          value: short(
            session?.current({
              of: String(values.of),
              property: String(values.property),
            }) ?? null,
          ),
        };
      }
      case "snapshot": {
        const { id } = sceneOf(values);
        const taken = await host.picture(
          id,
          numberOf(values.size, 100, 1000, 700),
        );
        // no step comes between the picture and this
        return {
          ...infoOf(id),
          ...taken,
          state: short(await stateOf(id)),
          controls: await controlsNow(id),
        };
      }
      case "test":
      case "validate":
        return startTest(command);
      case "live":
        return startLive(command);
      case "focus": {
        const { id } = sceneOf(values);
        return { ...infoOf(id), focused: host.focus(id) };
      }
      case "active": {
        const scenes = host
          .list()
          .map(({ id }) => ({ ...infoOf(id), seen: short(host.seen(id)) }))
          .sort((a, b) => Number(b.seen) - Number(a.seen));
        return {
          active: scenes[0]?.seen ? scenes[0].id : null,
          onScreen: !document.hidden,
          scenes: scenes.filter(({ seen }) => seen),
        };
      }
      case "result": {
        const test = tests.get(String(values.testId));
        if (!test) {
          throw new Error(`This device knows no test "${values.testId}".`);
        }
        return told(test);
      }
      case "cancel": {
        const test = tests.get(String(values.testId));
        test?.stop?.();
        return test ? told(tests.get(test.id)!) : null;
      }
      default:
        throw new Error(
          `This version of the app doesn't know "${command.do}".`,
        );
    }
  };

  const end = answerAgents(run);
  return () => {
    end();
    tests.forEach((test) => test.stop?.());
  };
};
