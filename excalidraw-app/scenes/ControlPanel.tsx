/** What a control is called, how far it goes, and what it is tied to. */
import { LinkIcon, TrashIcon } from "@excalidraw/excalidraw/components/icons";
import clsx from "clsx";
import { useEffect, useState } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  bound,
  changeControl,
  choicesFor,
  removeControl,
  sessionOf,
  takesMany,
} from "./bind";
import { DISPLAYS, NUMERIC, readControl } from "./controls";
import { unlinkIcon } from "./icons";
import { useSceneMessages } from "./messages";
import { findProperty } from "./properties";
import { isTool } from "./tools";

import type { Control, Value } from "./controls";
import type { Property } from "./properties";
import type { Session } from "./session";

const COLORS = ["#4263eb", "#e03131", "#2f9e44", "#e8590c", "#9c36b5"];

/** Written while it is typed, meant when it is left. */
const Field = ({
  label,
  value,
  isNumber,
  onChange,
}: {
  label: string;
  value: string | number;
  isNumber?: boolean;
  onChange: (value: string) => void;
}) => {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const done = () => {
    if (text !== String(value)) {
      onChange(text);
    }
  };
  return (
    <label>
      <span>{label}</span>
      <input
        value={text}
        inputMode={isNumber ? "decimal" : "text"}
        onChange={(event) => setText(event.target.value)}
        onBlur={done}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") {
            done();
          }
        }}
      />
    </label>
  );
};

const optionsText = ({ options }: Control) =>
  options
    .map(({ label, value }) =>
      String(value) === label ? label : `${label}=${value}`,
    )
    .join(", ");
const optionsFrom = (text: string) =>
  text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [label, value = label] = part.split("=").map((one) => one.trim());
      const number = Number(value.replace(",", "."));
      return {
        label,
        value: value && Number.isFinite(number) ? number : value,
      };
    });

/** What is to be bound next: things somebody taps, then a property of them. */
export type Picking = {
  control: string;
  of: readonly string[];
  /** the binding, or the number of the series, that it takes the place of */
  instead?: string | number;
};

export const ControlPanel = ({
  api,
  frame,
  box,
  picking,
  onPick,
}: {
  api: ExcalidrawImperativeAPI;
  frame: string;
  box: ExcalidrawElement;
  picking: Picking | null;
  onPick: (picking: Picking | null) => void;
}) => {
  const m = useSceneMessages();
  const isTurkish = m.scene === "Simülasyon";
  const control = readControl(box.customData)!;
  const { kind, bindings, series } = control;
  const [session, setSession] = useState<Session | null>(null);
  /** what is seldom needed is asked for */
  const [more, setMore] = useState(false);
  const key = JSON.stringify(box.customData);
  useEffect(() => {
    let isWanted = true;
    void sessionOf(api, frame).then((made) => {
      if (isWanted) {
        setSession(made);
      }
    });
    return () => {
      isWanted = false;
    };
  }, [api, frame, key]);

  const change = (changes: Partial<Control>) =>
    changeControl(api, box.id, changes);
  const number = (text: string) => Number(text.trim().replace(",", "."));
  const numberField = (
    what: "min" | "max" | "step" | "value" | "digits" | "span",
  ) => (
    <Field
      label={m[`control_${what}`]}
      value={control[what] as number}
      isNumber
      onChange={(text) => {
        if (text.trim() && Number.isFinite(number(text))) {
          change({ [what]: number(text) });
        }
      }}
    />
  );
  const nameOf = (id: string) => {
    if (id === "scene") {
      return m.wholeScene;
    }
    const other = session?.controls.get(id);
    if (other) {
      return other.label || other.name;
    }
    const type = session?.context.elements.get(id)?.type;
    return type ? m[`thing_${type}` as "thing_line"] ?? m.thing : m.gone;
  };
  const propertyName = (of: string, id: string) =>
    (session &&
      findProperty(session.context, of, id)?.name[isTurkish ? "tr" : "en"]) ??
    id;

  if (picking && !picking.of.length) {
    return (
      <div className="mms-control Island" role="dialog" aria-label={m.pick}>
        <p>{m.pickHint}</p>
        <div>
          <button
            type="button"
            onClick={() => onPick({ ...picking, of: ["scene"] })}
          >
            {m.wholeScene}
          </button>
          <button type="button" onClick={() => onPick(null)}>
            {m.cancel}
          </button>
        </div>
      </div>
    );
  }
  if (picking && session) {
    const choices = choicesFor(session, kind, picking.of);
    const { instead } = picking;
    const without = {
      ...session,
      controls: new Map(session.controls).set(box.id, {
        ...session.controls.get(box.id)!,
        bindings: bindings.filter(({ id }) => id !== instead),
        series: series.filter((_, i) => i !== instead),
      }),
    };
    const choose = (property: Property) => {
      change(bound(without, box.id, picking.of, property, isTurkish));
      onPick(null);
      // how far it goes, and from where, is what is set next
      setMore(NUMERIC.includes(kind));
    };
    return (
      <div className="mms-control Island" role="dialog" aria-label={m.pick}>
        <p>{picking.of.map(nameOf).join(", ")}</p>
        {takesMany(kind) && picking.of[0] !== "scene" && (
          <p>
            <small>{m.pickMore}</small>
          </p>
        )}
        <div className="mms-control__choices">
          {choices.map((property) => (
            <button
              key={`${property.group}-${property.id}`}
              type="button"
              onClick={() => choose(property)}
            >
              {property.name[isTurkish ? "tr" : "en"]}
              {property.unit && <small>{property.unit}</small>}
            </button>
          ))}
          {!choices.length && (
            <p>{picking.of.length > 1 ? m.nothingShared : m.nothingToBind}</p>
          )}
        </div>
        <div>
          <button type="button" onClick={() => onPick({ ...picking, of: [] })}>
            {m.others}
          </button>
          <button type="button" onClick={() => onPick(null)}>
            {m.cancel}
          </button>
        </div>
      </div>
    );
  }

  const isRow =
    NUMERIC.includes(kind) || kind === "gauge" || kind === "progress";
  const isWrong = (id: string) =>
    session?.problems.find(
      (problem) => problem.control === box.id && problem.binding === id,
    );
  return (
    <div className="mms-control Island" role="dialog" aria-label={m.control}>
      <div className="mms-control__fields">
        <Field
          label={m.control_label}
          value={control.label}
          onChange={(label) => change({ label })}
        />
        {isRow && numberField("min")}
        {isRow && numberField("max")}
        {more && NUMERIC.includes(kind) && numberField("step")}
        {more && NUMERIC.includes(kind) && numberField("value")}
        {more && (isRow || kind === "value") && (
          <Field
            label={m.control_unit}
            value={control.unit}
            onChange={(unit) => change({ unit })}
          />
        )}
        {more &&
          (DISPLAYS.includes(kind) || isTool(kind)) &&
          kind !== "graph" &&
          kind !== "stopwatch" &&
          numberField("digits")}
        {kind === "graph" && numberField("span")}
        {kind === "table" && numberField("step")}
        {(kind === "radio" || kind === "dropdown") && (
          <Field
            label={m.control_options}
            value={optionsText(control)}
            onChange={(text) => {
              const options = optionsFrom(text);
              const value: Value = options[0]?.value ?? "";
              change({ options, value });
            }}
          />
        )}
      </div>
      {more && (
        <div>
          {COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className="mms-control__color"
              aria-label={color}
              aria-pressed={control.color === color}
              style={{ color }}
              onClick={() => change({ color })}
            />
          ))}
          {(kind === "toggle" || kind === "checkbox") && (
            <button
              type="button"
              aria-pressed={control.value === true}
              onClick={() => change({ value: control.value !== true })}
            >
              {m.onAtStart}
            </button>
          )}
          {kind === "slider" && (
            <button
              type="button"
              aria-pressed={control.vertical}
              onClick={() => change({ vertical: !control.vertical })}
            >
              {m.vertical}
            </button>
          )}
        </div>
      )}
      {bindings.map((binding) => (
        <div key={binding.id} className="mms-control__bound">
          <button
            type="button"
            className={clsx("mms-control__to", {
              "is-wrong": isWrong(binding.id),
            })}
            title={m.rebind}
            onClick={() =>
              onPick({ control: box.id, of: [], instead: binding.id })
            }
          >
            {LinkIcon}
            <span>{`${binding.to
              .map(({ of }) => nameOf(of))
              .join(", ")} · ${propertyName(
              binding.to[0].of,
              binding.to[0].property,
            )}`}</span>
          </button>
          {NUMERIC.includes(kind) && (
            <button
              type="button"
              aria-pressed={!!binding.invert}
              onClick={() =>
                change({
                  bindings: bindings.map((one) =>
                    one === binding ? { ...one, invert: !one.invert } : one,
                  ),
                })
              }
            >
              {m.invert}
            </button>
          )}
          <button
            type="button"
            aria-label={m.unbind}
            title={m.unbind}
            onClick={() =>
              change({ bindings: bindings.filter((one) => one !== binding) })
            }
          >
            {unlinkIcon}
          </button>
        </div>
      ))}
      {series.map((one, i) => (
        <div key={i} className="mms-control__bound">
          <button
            type="button"
            className="mms-control__to"
            style={{ color: one.color }}
            title={m.rebind}
            onClick={() => onPick({ control: box.id, of: [], instead: i })}
          >
            {LinkIcon}
            <span>
              {`${nameOf(one.of)} · ${propertyName(one.of, one.property)}`}
            </span>
          </button>
          <button
            type="button"
            aria-label={m.unbind}
            title={m.unbind}
            onClick={() => change({ series: series.filter((_, k) => k !== i) })}
          >
            {unlinkIcon}
          </button>
        </div>
      ))}
      <div>
        {!isTool(kind) && (
          <button
            type="button"
            className="is-main"
            onClick={() => onPick({ control: box.id, of: [] })}
          >
            {LinkIcon}
            {bindings.length || series.length ? m.another : m.pick}
          </button>
        )}
        <button
          type="button"
          aria-expanded={more}
          onClick={() => setMore(!more)}
        >
          {more ? m.less : m.moreOf}
        </button>
        <button
          type="button"
          className="is-danger"
          title={m.remove}
          aria-label={m.remove}
          onClick={() => removeControl(api, box.id)}
        >
          {TrashIcon}
        </button>
      </div>
    </div>
  );
};
