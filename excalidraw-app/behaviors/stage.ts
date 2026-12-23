/**
 * Lets a drawing be used. What is moved or hidden is so only on the screen:
 * the document, the history and other people never hear of it.
 */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { hearPointersFirst, keepEvent } from "../firstPointer";

import { readBehavior } from "./model";
import { createPlay } from "./play";

import type { Dropped, Unit } from "./play";

/** a finger may miss a thing by this much, in screen pixels */
const MISS = 8;
/** a tap moves less than this, in screen pixels */
const STILL = 6;
/** how much of the way is left after a frame of 1/60 s */
const LEFT = 0.75;
/** how long it says that something was right or wrong, in ms */
const SAYING = 900;

/** Nearer by all but a share of the way, and there when it is near. */
const toward = (from: number, to: number, share: number, near: number) => {
  const next = to + (from - to) * share;
  return Math.abs(next - to) <= near ? to : next;
};

export type BehaviorStage = {
  reset(): void;
  close(): void;
};

export const openBehaviors = (
  api: ExcalidrawImperativeAPI,
  container: HTMLElement,
  labels: { right: string; wrong: string },
  onStep: (done: number, all: number) => void,
): BehaviorStage => {
  const versionOf = () =>
    api
      .getSceneElements()
      .reduce(
        (sum, { versionNonce }) => (sum * 31 + versionNonce) % 2 ** 45,
        7,
      );
  let version = versionOf();
  let play = createPlay(api.getSceneElements());
  /** where each is on the screen, on its way to where it belongs */
  let seen = new Map<string, { dx: number; dy: number; opacity: number }>();
  let frame = 0;
  let last = 0;
  let held: {
    pointer: number;
    unit: Unit;
    from: { x: number; y: number };
    at: { dx: number; dy: number };
    moved: boolean;
  } | null = null;

  const count = () => {
    const steps = new Set(
      play.units.flatMap(({ behavior }) =>
        behavior?.target ? behavior.step : [],
      ),
    );
    onStep(play.done().length, steps.size);
  };

  const show = () => {
    const opacities = new Map(
      api.getSceneElements().map(({ id, opacity }) => [id, opacity]),
    );
    const overrides = new Map<
      string,
      { opacity?: number; offset?: { x: number; y: number } }
    >();
    for (const unit of play.units) {
      const now = seen.get(unit.id);
      if (!now || (!now.dx && !now.dy && now.opacity === 1)) {
        continue;
      }
      for (const id of unit.ids) {
        overrides.set(id, {
          offset: { x: now.dx, y: now.dy },
          ...(now.opacity < 1 && {
            opacity: (opacities.get(id) ?? 100) * now.opacity,
          }),
        });
      }
    }
    api.setElementRenderOverrides(overrides.size ? overrides : null);
  };

  const follow = (now: number) => {
    // after a rest the first step is that of one frame
    const left = LEFT ** Math.min(4, last ? (now - last) / (1000 / 60) : 1);
    last = now;
    let going = false;
    for (const unit of play.units) {
      const at = seen.get(unit.id) ?? { dx: 0, dy: 0, opacity: 1 };
      const wanted = {
        dx: unit.dx,
        dy: unit.dy,
        opacity: unit.shown ? 1 : 0,
      };
      // what is held is where the finger is
      const share = held?.unit === unit && held.moved ? 0 : left;
      const next = {
        dx: toward(at.dx, wanted.dx, share, 0.3),
        dy: toward(at.dy, wanted.dy, share, 0.3),
        opacity: toward(at.opacity, wanted.opacity, share, 0.02),
      };
      going ||=
        next.dx !== wanted.dx ||
        next.dy !== wanted.dy ||
        next.opacity !== wanted.opacity;
      seen.set(unit.id, next);
    }
    show();
    frame = going ? requestAnimationFrame(follow) : 0;
    if (!going) {
      last = 0;
    }
  };
  const animate = () => {
    frame ||= requestAnimationFrame(follow);
  };
  /** Hidden things are never seen, not even for a moment. */
  const begin = () => {
    seen = new Map(
      play.units.map(({ id, dx, dy, shown }) => [
        id,
        { dx, dy, opacity: shown ? 1 : 0 },
      ]),
    );
    show();
    count();
  };

  const say = (unit: Unit, how: Dropped, at: { dx: number; dy: number }) => {
    if (how === "free") {
      return;
    }
    const { scrollX, scrollY, zoom } = api.getAppState();
    const { x1, y1, x2, y2 } = unit.box;
    const mark = document.createElement("div");
    mark.className = `mms-behavior-mark is-${how}`;
    mark.setAttribute("role", "status");
    mark.textContent = how === "right" ? "✓" : "✕";
    mark.setAttribute("aria-label", labels[how]);
    mark.style.left = `${(x1 + at.dx + scrollX) * zoom.value}px`;
    mark.style.top = `${(y1 + at.dy + scrollY) * zoom.value}px`;
    mark.style.width = `${(x2 - x1) * zoom.value}px`;
    mark.style.height = `${(y2 - y1) * zoom.value}px`;
    container.append(mark);
    window.setTimeout(() => mark.remove(), SAYING);
  };

  const pointOf = ({ clientX, clientY }: PointerEvent) => {
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    return {
      x: (clientX - offsetLeft) / zoom.value - scrollX,
      y: (clientY - offsetTop) / zoom.value - scrollY,
    };
  };
  const unhear = hearPointersFirst({
    onDown: (event) => {
      if (
        !(event.target instanceof HTMLCanvasElement) ||
        !container.contains(event.target)
      ) {
        return;
      }
      if (held) {
        // another finger, while one has something
        keepEvent(event);
        return;
      }
      const { x, y } = pointOf(event);
      const unit =
        event.button === 0
          ? play.at([x, y], MISS / api.getAppState().zoom.value)
          : null;
      if (unit) {
        keepEvent(event);
        held = {
          pointer: event.pointerId,
          unit,
          from: { x: event.clientX, y: event.clientY },
          at: { dx: unit.dx, dy: unit.dy },
          moved: false,
        };
      }
    },
    onMove: (event) => {
      if (held?.pointer !== event.pointerId) {
        return;
      }
      keepEvent(event);
      const { unit, from, at } = held;
      const [x, y] = [event.clientX - from.x, event.clientY - from.y];
      if (unit.behavior?.drag && (held.moved || Math.hypot(x, y) > STILL)) {
        held.moved = true;
        const { zoom } = api.getAppState();
        play.move(unit, at.dx + x / zoom.value, at.dy + y / zoom.value);
        animate();
      }
    },
    onUp: (event) => {
      if (held?.pointer !== event.pointerId) {
        return;
      }
      keepEvent(event);
      const { unit, moved, at, from } = held;
      held = null;
      if (event.type !== "pointerup") {
        play.move(unit, at.dx, at.dy);
      } else if (moved) {
        const dropped = { dx: unit.dx, dy: unit.dy };
        const how = play.drop(unit);
        say(unit, how, how === "right" ? unit : dropped);
      } else if (
        Math.hypot(event.clientX - from.x, event.clientY - from.y) <= STILL
      ) {
        play.tap(unit);
      }
      count();
      animate();
    },
    onOther: (event) => {
      if (held) {
        keepEvent(event);
      }
    },
  });

  const unwatch = api.onChange(() => {
    const next = versionOf();
    if (next === version) {
      return;
    }
    version = next;
    // somebody draws on: what they didn't touch stays as it is
    const before = new Map(play.units.map((unit) => [unit.id, unit]));
    const rules = (unit: Unit) => JSON.stringify(unit.behavior);
    play = createPlay(api.getSceneElements());
    for (const unit of play.units) {
      const old = before.get(unit.id);
      if (old && rules(old) === rules(unit)) {
        const { dx, dy, shown, placed } = old;
        Object.assign(unit, { dx, dy, shown, placed });
      }
    }
    held = null;
    begin();
  });
  begin();

  return {
    reset: () => {
      held = null;
      play.reset();
      count();
      animate();
    },
    close: () => {
      cancelAnimationFrame(frame);
      unhear();
      unwatch();
      api.setElementRenderOverrides(null);
    },
  };
};

export const hasBehaviors = (api: ExcalidrawImperativeAPI) =>
  api.getSceneElements().some((element) => readBehavior(element));
