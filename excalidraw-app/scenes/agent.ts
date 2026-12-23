/**
 * What an agent may do with the scenes on this device: see how they are,
 * play them, and test copies of them. It changes nothing in the document;
 * that is done where the agent is, as one step that a person can undo.
 */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { answerAgents } from "../agents/channel";
import { readRules } from "../physics/rules";

import { isScene, partsOf } from "./model";

import type { AgentCommand } from "../agents/channel";
import type { Value } from "./controls";
import type { Host } from "./host";
import type { Measured } from "./measure";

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
  status: "running" | "done" | "failed" | "cancelled";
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
    const { definition, status, ...info } = host.info(id)!;
    return { ...info, now: status, speed: definition.speed };
  };
  const stateOf = async (id: string) => {
    const now = host.state(id);
    if (now) {
      return now;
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

  const told = ({ stop, ...test }: Test) => test;

  const startTest = ({ values }: AgentCommand) => {
    const id = String(values.testId ?? "").slice(0, 80);
    const before = tests.get(id);
    if (before) {
      // asked twice: it is still the one test
      return told(before);
    }
    if (!id) {
      throw new Error("A test needs an id.");
    }
    if (
      [...tests.values()].filter(({ status }) => status === "running").length >=
      MOST_TESTS
    ) {
      throw new Error("Other tests are still running.");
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
    const steps = numberOf(values.steps, 1, MOST_STEPS, 240);
    const samples = Math.max(
      2,
      Math.min(MOST_SAMPLES, Math.floor(MOST_TOLD / Math.max(1, parts.length))),
    );
    const every = Math.max(
      numberOf(values.every, 1, MOST_STEPS, steps),
      Math.ceil(steps / samples),
    );
    const worker = new Worker(new URL("./test.worker.ts", import.meta.url), {
      type: "module",
    });
    const end = (change: Partial<Test>) => {
      window.clearTimeout(timer);
      worker.terminate();
      const now = tests.get(id);
      if (now?.status === "running") {
        tests.set(id, { ...told(now), ...change });
      }
    };
    const timer = window.setTimeout(
      () => end({ status: "failed", error: "It took too long." }),
      LONGEST,
    );
    worker.onmessage = ({ data }) => {
      const measured = data.measured as Measured | undefined;
      end(
        measured
          ? { status: "done", measured: short({ ...measured, every }) }
          : { status: "failed", error: data.error },
      );
    };
    worker.onerror = ({ message }) => end({ status: "failed", error: message });
    worker.postMessage({
      parts,
      steps,
      every,
      controls: values.controls,
      origin: [scene.x, scene.y],
    });
    const test: Test = {
      id,
      sceneId: scene.id,
      status: "running",
      stop: () => end({ status: "cancelled" }),
    };
    tests.set(id, test);
    for (const old of [...tests.keys()].slice(0, -KEPT)) {
      if (tests.get(old)!.status !== "running") {
        tests.delete(old);
      }
    }
    return told(test);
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
        return {
          ...infoOf(id),
          picture: await host.picture(
            id,
            numberOf(values.size, 100, 1000, 700),
          ),
        };
      }
      case "test":
        return startTest(command);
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
