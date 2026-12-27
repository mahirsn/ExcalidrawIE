/** The steps of the selected thing: shown by hand, then timed. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useRef, useState } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { unitsOf } from "../behaviors/play";

import { useAnimationMessages } from "./messages";
import { LIMITS, MOST_STEPS, readAnimation, writeAnimation } from "./model";
import { atTheEnd, differenceOf } from "./record";
import { createTimeline } from "./timeline";

import type { AnimationMessages } from "./messages";
import type { Step } from "./model";

/** seconds that a new step takes, and that a tap adds */
const USUAL = 1;
const A_BIT = 0.5;

const nameOf = (step: Step, m: AnimationMessages) =>
  [
    step.along && m.along,
    step.hold && m.hold,
    (step.by || step.to) && m.move,
    step.turn && m.turn,
    step.scale !== undefined && m.size,
    step.opacity !== undefined && m.fade,
    (step.stroke || step.fill) && m.color,
  ]
    .filter(Boolean)
    .join(", ");

type Doing =
  | {
      what: "show";
      id: string;
      /** as the document has them */
      before: readonly ExcalidrawElement[];
      /** as they were when the hand began */
      from: readonly ExcalidrawElement[];
    }
  | { what: "along" | "hold"; id: string; ids: readonly string[] };

export const AnimationPanel = ({
  api,
  onMake,
}: {
  api: ExcalidrawImperativeAPI;
  /** makes a scene of what is around it; missing when it is in one */
  onMake?: (id: string) => void;
}) => {
  const m = useAnimationMessages();
  const { selectedElementIds } = useUIAppState();
  const [doing, setDoing] = useState<Doing | null>(null);
  const [adding, setAdding] = useState(false);
  const [, again] = useState(0);

  const elements = api.getSceneElements();
  const { keys, members } = unitsOf(elements);
  const [key, ...others] = new Set(
    Object.keys(selectedElementIds).flatMap((id) => keys.get(id) ?? []),
  );
  const unit = key !== undefined && !others.length ? members.get(key)! : null;
  /** only what is in the same frame plays together */
  const beside = (frame: string | null | undefined) =>
    elements.filter(({ frameId }) => (frameId ?? null) === (frame ?? null));

  /** Puts elements back as they were, except for `steps` of one of them. */
  const write = (
    id: string,
    steps: readonly Step[],
    back: readonly ExcalidrawElement[] = [],
  ) => {
    const old = new Map(back.map((element) => [element.id, element]));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) => {
        const was = old.get(element.id);
        if (!was && element.id !== id) {
          return element;
        }
        const { version, versionNonce, updated, index, ...values } =
          was ?? element;
        return newElementWith(element, {
          ...(was && values),
          ...(element.id === id && {
            customData: {
              ...values.customData,
              animation: writeAnimation(steps),
            },
          }),
        } as any);
      }),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    again((count) => count + 1);
  };
  const stepsOf = (id: string) =>
    readAnimation(elements.find((element) => element.id === id) ?? {});
  const add = (
    id: string,
    given: Partial<Step>,
    back?: readonly ExcalidrawElement[],
  ) => {
    const own = elements.find((element) => element.id === id);
    // after all that is there: what goes at the same time is put sooner
    const at = createTimeline(beside(own?.frameId))?.end ?? 0;
    write(
      id,
      [
        ...stepsOf(id),
        { ease: "smooth", times: 1, back: false, at, for: USUAL, ...given },
      ],
      back,
    );
  };

  // ---- shown by hand ----

  const restore = (before: readonly ExcalidrawElement[]) => {
    const old = new Map(before.map((element) => [element.id, element]));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) => {
        const was = old.get(element.id);
        if (!was) {
          return element;
        }
        const { version, versionNonce, updated, index, ...values } = was;
        return newElementWith(element, values as any);
      }),
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  };
  const beginShow = (id: string, own: readonly ExcalidrawElement[]) => {
    // the editor changes its own in place
    const before = own.map((element) => structuredClone(element));
    const from = atTheEnd(before, beside(own[0].frameId));
    restore(from);
    setAdding(false);
    setDoing({ what: "show", id, before, from });
  };
  const endShow = ({ id, before, from }: Extract<Doing, { what: "show" }>) => {
    const after = api
      .getSceneElements()
      .filter((element) => before.some((one) => one.id === element.id));
    const step = differenceOf(from, after);
    setDoing(null);
    if (step) {
      add(id, step, before);
    } else {
      restore(before);
      api.setToast({ message: m.nothing, duration: 2500 });
    }
    api.selection.select([id]);
  };
  const latest = useRef(doing);
  latest.current = doing;
  useEffect(
    () => () => {
      // closed in the middle of it: nothing stays moved
      if (latest.current?.what === "show") {
        restore(latest.current.before);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api],
  );

  // ---- chosen in the drawing ----

  useEffect(() => {
    const chosen = Object.keys(selectedElementIds);
    if (!doing || doing.what === "show" || !chosen.length) {
      return;
    }
    if (chosen.some((id) => doing.ids.includes(id))) {
      return;
    }
    const other = api.getSceneElements().find(({ id }) => id === chosen[0]);
    const isLine = !!other && "points" in other;
    if (!other || (doing.what === "along" && !isLine)) {
      return;
    }
    setDoing(null);
    add(
      doing.id,
      doing.what === "along"
        ? { along: other.id, for: 2 * USUAL }
        : { hold: other.id, at: 0, for: 0 },
    );
    api.selection.select([...doing.ids]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedElementIds, doing, api]);

  if (doing) {
    return (
      <div className="mms-physics__rules" data-asks>
        <span role="status">
          {doing.what === "show"
            ? m.recording
            : doing.what === "along"
            ? m.pickLine
            : m.pickCarrier}
        </span>
        <div>
          <button
            type="button"
            onClick={() => {
              if (doing.what === "show") {
                restore(doing.before);
              }
              setDoing(null);
              api.selection.select([doing.id]);
            }}
          >
            {m.cancel}
          </button>
          {doing.what === "show" && (
            <button type="button" aria-pressed onClick={() => endShow(doing)}>
              {m.done}
            </button>
          )}
        </div>
      </div>
    );
  }
  if (!unit) {
    return null;
  }

  const own = unit.find((element) => readAnimation(element).length) ?? unit[0];
  const steps = readAnimation(own);
  const change = (i: number, props: Partial<Step>) =>
    write(
      own.id,
      steps.map((step, k) => (k === i ? { ...step, ...props } : step)),
    );
  const number = (
    i: number,
    what: "at" | "for",
    label: string,
    less: string,
    more: string,
  ) => {
    const value = steps[i][what];
    const to = (next: number) => change(i, { [what]: Math.max(0, next) });
    return (
      <div role="group" aria-label={label} data-animation={what}>
        <span>{label}</span>
        <button
          type="button"
          title={less}
          aria-label={less}
          disabled={value <= 0}
          onClick={() => to(value - A_BIT)}
        >
          −
        </button>
        <output>{`${Number(value.toFixed(2))} s`}</output>
        <button
          type="button"
          title={more}
          aria-label={more}
          disabled={value >= LIMITS[what][1]}
          onClick={() => to(value + A_BIT)}
        >
          +
        </button>
      </div>
    );
  };

  return (
    <div className="mms-physics__rules mms-animation">
      {!steps.length && !adding && <span>{m.none}</span>}
      {steps.length > 0 && (
        <ol>
          {steps.map((step, i) => (
            <li key={i}>
              <span>{nameOf(step, m)}</span>
              {number(i, "at", m.begins, m.sooner, m.later)}
              {!(step.hold && !step.for) &&
                number(i, "for", m.takes, m.shorter, m.longer)}
              <button
                type="button"
                title={m.remove}
                aria-label={m.remove}
                onClick={() =>
                  write(
                    own.id,
                    steps.filter((_, k) => k !== i),
                  )
                }
              >
                ✕
              </button>
            </li>
          ))}
        </ol>
      )}
      {adding ? (
        <div role="group" aria-label={m.add}>
          <button type="button" onClick={() => beginShow(own.id, unit)}>
            {m.show}
          </button>
          {(["along", "hold"] as const).map((what) => (
            <button
              key={what}
              type="button"
              onClick={() => {
                setAdding(false);
                setDoing({ what, id: own.id, ids: unit.map(({ id }) => id) });
                api.selection.clear();
              }}
            >
              {what === "along" ? m.follow : m.carry}
            </button>
          ))}
        </div>
      ) : (
        <div>
          {onMake && steps.length > 0 && (
            <button type="button" data-make onClick={() => onMake(own.id)}>
              {m.make}
            </button>
          )}
          <button
            type="button"
            disabled={steps.length >= MOST_STEPS}
            onClick={() => setAdding(true)}
          >
            {m.add}
          </button>
        </div>
      )}
    </div>
  );
};
