/** Says what the selected thing does when the drawing is used. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useState } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { readBehavior, writeBehavior } from "./model";
import { unitsOf } from "./play";

import type { Messages } from "./messages";
import type { Action, Behavior } from "./model";

const NOTHING: Behavior = {
  drag: false,
  target: null,
  step: 1,
  click: [],
  hidden: false,
  after: null,
};
/** more would need another kind of button */
const STEPS = [1, 2, 3, 4];
const TAPS = ["show", "hide", "toggle", "reset"] as const;

const unitOf = (
  elements: readonly ExcalidrawElement[],
  selected: Readonly<Record<string, boolean>>,
) => {
  const { keys, members } = unitsOf(elements);
  const chosen = new Set(
    Object.keys(selected).flatMap((id) => keys.get(id) ?? []),
  );
  if (chosen.size !== 1) {
    return null;
  }
  const own = members.get([...chosen][0])!;
  return {
    element: own.find((element) => readBehavior(element)) ?? own[0],
    ids: own.map(({ id }) => id),
  };
};

type Choosing<T> = {
  label: string;
  name: string;
  now: T;
  options: readonly (readonly [label: string, value: T])[];
  onChoose: (value: T) => void;
};

const Choice = <T,>({ label, name, now, options, onChoose }: Choosing<T>) => (
  <div role="group" aria-label={label} data-behavior={name}>
    <span>{label}</span>
    {options.map(([text, value]) => (
      <button
        key={text}
        type="button"
        aria-pressed={now === value}
        onClick={() => onChoose(value)}
      >
        {text}
      </button>
    ))}
  </div>
);

/** the same with more to choose from than fits in a row */
const Pick = <T,>({ label, name, now, options, onChoose }: Choosing<T>) => (
  <div data-behavior={name}>
    <span>{label}</span>
    <select
      className="dropdown-select"
      aria-label={label}
      value={options.findIndex(([, value]) => value === now)}
      onChange={({ target }) => onChoose(options[Number(target.value)][1])}
    >
      {options.map(([text], index) => (
        <option key={text} value={index}>
          {text}
        </option>
      ))}
    </select>
  </div>
);

export const BehaviorPanel = ({
  api,
  messages: m,
}: {
  api: ExcalidrawImperativeAPI;
  messages: Messages;
}) => {
  const { selectedElementIds } = useUIAppState();
  /** what the next thing that is selected is for */
  const [picking, setPicking] = useState<{
    what: "target" | "click";
    of: string;
    ids: string[];
    kind: Action["do"];
  } | null>(null);
  const [, setChanges] = useState(0);
  const elements = api.getSceneElements();
  const unit = unitOf(elements, selectedElementIds);

  const change = (id: string, props: Partial<Behavior>) => {
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) =>
        element.id === id
          ? newElementWith(element, {
              customData: {
                ...element.customData,
                behavior: writeBehavior({
                  ...(readBehavior(element) ?? NOTHING),
                  ...props,
                }),
              },
            })
          : element,
      ),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    setChanges((count) => count + 1);
  };

  useEffect(() => {
    const chosen = Object.keys(selectedElementIds);
    if (
      !picking ||
      !chosen.length ||
      chosen.some((id) => picking.ids.includes(id))
    ) {
      return;
    }
    const { keys, members } = unitsOf(api.getSceneElements());
    const units = new Set(chosen.flatMap((id) => keys.get(id) ?? []));
    const ids = [...units].map((key) => members.get(key)![0].id);
    if (picking.what === "target") {
      change(picking.of, { target: ids[0] });
    } else {
      change(picking.of, {
        click: [{ do: picking.kind, ids, dx: 0, dy: 0 }],
      });
      // a thing that is to be shown isn't there before
      if (picking.kind === "show") {
        for (const id of ids) {
          change(id, { hidden: true });
        }
      }
    }
    setPicking(null);
    api.selection.select(picking.ids);
    // it changes only what was selected
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedElementIds, picking, api]);

  if (picking) {
    return (
      <div className="mms-physics__rules" data-asks>
        <div>
          <span role="status">
            {picking.what === "target" ? m.pickTarget : m.pickIds}
          </span>
          <button
            type="button"
            onClick={() => {
              setPicking(null);
              api.selection.select(picking.ids);
            }}
          >
            {m.cancel}
          </button>
        </div>
      </div>
    );
  }
  if (!unit) {
    return (
      <div className="mms-physics__rules">
        <span>{Object.keys(selectedElementIds).length ? m.one : m.choose}</span>
      </div>
    );
  }

  const { id } = unit.element;
  const behavior = readBehavior(unit.element) ?? NOTHING;
  const [action] = behavior.click;
  const pick = (what: "target" | "click", kind: Action["do"] = "show") => {
    setPicking({ what, of: id, ids: unit.ids, kind });
    api.selection.clear();
  };
  return (
    <div className="mms-physics__rules">
      <Choice
        label={m.drag}
        name="drag"
        now={behavior.drag}
        options={[
          [m.no, false],
          [m.yes, true],
        ]}
        onChoose={(drag) => change(id, { drag })}
      />
      {behavior.drag && (
        <div role="group" aria-label={m.target} data-behavior="target">
          <span>{m.target}</span>
          {behavior.target ? (
            <button
              type="button"
              aria-pressed
              title={m.clear}
              onClick={() => change(id, { target: null })}
            >
              {m.chosen} ✕
            </button>
          ) : (
            <button type="button" onClick={() => pick("target")}>
              {m.pick}
            </button>
          )}
        </div>
      )}
      {behavior.drag && behavior.target && (
        <Choice
          label={m.step}
          name="step"
          now={behavior.step}
          options={STEPS.map((step) => [`${step}`, step] as const)}
          onChoose={(step) => change(id, { step })}
        />
      )}
      <Pick<Action["do"] | null>
        label={m.click}
        name="click"
        now={action?.do ?? null}
        options={[
          [m.nothing, null],
          ...TAPS.map((kind) => [m[kind], kind] as const),
        ]}
        onChoose={(kind) => {
          if (!kind) {
            change(id, { click: [] });
          } else if (kind === "reset") {
            change(id, { click: [{ do: kind, ids: [], dx: 0, dy: 0 }] });
          } else if (action?.ids.length) {
            change(id, { click: [{ ...action, do: kind }] });
          } else {
            pick("click", kind);
          }
        }}
      />
      {!!action?.ids.length && (
        <div role="group" aria-label={m.what} data-behavior="what">
          <span>{m.what}</span>
          <button type="button" onClick={() => pick("click", action.do)}>
            {m.things(action.ids.length)}
          </button>
        </div>
      )}
      <Pick<number | boolean>
        label={m.shown}
        name="shown"
        now={behavior.after ?? !behavior.hidden}
        options={[
          [m.always, true],
          [m.tapped, false],
          ...STEPS.map((step) => [m.after(step), step] as const),
        ]}
        onChoose={(when) =>
          change(id, {
            hidden: when !== true,
            after: typeof when === "number" ? when : null,
          })
        }
      />
    </div>
  );
};
