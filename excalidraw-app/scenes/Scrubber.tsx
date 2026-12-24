/**
 * Where an animation is, to go to any moment of it. It follows the scene by
 * itself: nothing else is rendered for that.
 */
import { useEffect, useRef } from "react";

import { useSceneMessages } from "./messages";

import type { Host, SceneInfo } from "./host";

/** pressed this soon after a part began, `back` goes to the one before */
const SOON = 0.7;

export const Scrubber = ({ host, info }: { host: Host; info: SceneInfo }) => {
  const m = useSceneMessages();
  const { id, length, status, definition } = info;
  const { stages } = definition;
  const range = useRef<HTMLInputElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  /** a finger is on it: it plays on when that is gone, if it did before */
  const held = useRef<boolean | null>(null);

  useEffect(() => {
    let frame = 0;
    const show = () => {
      const time = host.timeOf(id);
      const stage = stages.filter(({ at }) => at <= time + 0.01).pop();
      const part = stage?.name ?? "";
      if (range.current && held.current === null) {
        range.current.value = String(time);
      }
      range.current?.setAttribute(
        "aria-valuetext",
        `${time.toFixed(1)} s${part && `, ${part}`}`,
      );
      if (name.current && name.current.textContent !== part) {
        name.current.textContent = part;
        name.current.title = part;
      }
    };
    const follow = () => {
      show();
      frame = requestAnimationFrame(follow);
    };
    if (status === "playing") {
      follow();
    } else {
      show();
    }
    const unwatch = host.watch(show);
    return () => {
      cancelAnimationFrame(frame);
      unwatch();
    };
  }, [host, id, stages, status]);

  const go = (way: 1 | -1) => {
    const time = host.timeOf(id);
    const next =
      way > 0
        ? stages.find(({ at }) => at > time + 0.01)
        : stages.filter(({ at }) => at < time - SOON).pop();
    void host.seek(id, next?.at ?? (way > 0 ? length : 0), !!next && way > 0);
  };
  const letGo = () => {
    if (held.current) {
      void host.play(id);
    }
    held.current = null;
  };

  return (
    <div className="mms-scene-bar__time">
      {stages.length > 1 && (
        <button
          type="button"
          title={m.stageBefore}
          aria-label={m.stageBefore}
          onClick={() => go(-1)}
        >
          ‹
        </button>
      )}
      <label>
        {stages.length > 0 && <span ref={name} />}
        <input
          ref={range}
          type="range"
          min={0}
          // whole steps, or else its end isn't one that can be chosen
          max={Math.round(length * 100) / 100}
          step={0.01}
          defaultValue={0}
          aria-label={m.time}
          onPointerDown={() => {
            held.current = status === "playing";
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onChange={(event) =>
            void host.seek(id, Number(event.currentTarget.value))
          }
        />
      </label>
      {stages.length > 1 && (
        <button
          type="button"
          title={m.stageNext}
          aria-label={m.stageNext}
          onClick={() => go(1)}
        >
          ›
        </button>
      )}
    </div>
  );
};
