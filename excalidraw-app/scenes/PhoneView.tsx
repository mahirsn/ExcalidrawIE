/**
 * A simulation on a phone: its drawing as large as the screen lets it be, and
 * its controls below, in a size for fingers. The document stays as it is.
 */
import { CaptureUpdateAction, getCommonBounds } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useRef, useState } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  clock,
  isRecorder,
  layOut,
  shareOf,
  valueAt,
  written,
} from "./controls";
import { isOfControl, paintShapes } from "./look";
import { useSceneMessages } from "./messages";
import { partsOf } from "./model";
import { HIGH, toolsHigh } from "./place";

import type { CSSProperties } from "react";

import type { Control, Now, Value } from "./controls";
import type { Host } from "./host";
import type { Session } from "./session";

/** how often what is shown is looked at, in ms */
const EVERY = 80;
/** of the screen for the controls */
export const PART = 0.5;
const GAP = 12;
/** a slider goes in so many steps from its least to its most */
const FINE = 1000;
const GRAPH = 170;
/** what is set, not read */
const SET: readonly Control["kind"][] = [
  ...(["slider", "knob", "number", "stepper", "xy"] as const),
  ...(["toggle", "checkbox", "radio", "dropdown", "button"] as const),
];

/** The drawing itself, and the notes that lie beside it. */
const drawingOf = (parts: readonly ExcalidrawElement[]) => {
  const things = parts.filter((part) => !isOfControl(part));
  const drawn = things.filter(({ type }) => type !== "text");
  const texts = things.filter(({ type }) => type === "text");
  if (!drawn.length) {
    return { shown: things, notes: [] };
  }
  const [left, top, right, bottom] = getCommonBounds(drawn);
  const notes = texts.filter(
    ({ x, y, width, height }) =>
      x > right || y > bottom || x + width < left || y + height < top,
  );
  return { shown: things.filter((part) => !notes.includes(part)), notes };
};

/** Brings the drawing into the room above the controls, or beside them. */
const showDrawing = (
  api: ExcalidrawImperativeAPI,
  shown: readonly ExcalidrawElement[],
) => {
  if (!shown.length) {
    return;
  }
  const [left, top, right, bottom] = getCommonBounds(shown);
  const { width, height, zoom } = api.getAppState();
  const wide = width > height;
  const tools = toolsHigh();
  const room = {
    x: GAP,
    y: tools + HIGH,
    width: (wide ? width * (1 - PART) : width) - 2 * GAP,
    height: (wide ? height : height * (1 - PART)) - tools - HIGH - GAP,
  };
  const value = Math.min(
    4,
    Math.max(
      0.1,
      Math.min(
        room.width / Math.max(1, right - left),
        room.height / Math.max(1, bottom - top),
      ),
    ),
  ) as typeof zoom.value;
  api.updateScene({
    appState: {
      zoom: { value },
      scrollX: (room.x + room.width / 2) / value - (left + right) / 2,
      scrollY: (room.y + room.height / 2) / value - (top + bottom) / 2,
    },
    captureUpdate: CaptureUpdateAction.NEVER,
  });
};

const Graph = ({ control, now }: { control: Control; now: Now }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { theme } = useUIAppState();
  useEffect(() => {
    const canvas = ref.current;
    const painter = canvas?.getContext("2d");
    if (!canvas || !painter) {
      return;
    }
    const { clientWidth: width, clientHeight: height } = canvas;
    const ratio = window.devicePixelRatio;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    painter.scale(ratio, ratio);
    const box = { x: 1, y: 1, width: width - 2, height: height - 2 };
    paintShapes(painter, layOut(control, box, now), theme === "dark");
  });
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={control.label}
      style={{ height: GRAPH }}
    />
  );
};

const Row = ({
  id,
  control,
  now,
  onSet,
  onPress,
}: {
  id: string;
  control: Control;
  now: Now;
  onSet: (value: Value, axis?: "x" | "y") => void;
  onPress: () => void;
}) => {
  const { kind, label, unit, digits, min, max, step, log, color } = control;
  const style = { accentColor: color };
  /** a slider in this color, filled up to where it is */
  const filled = (share: number) =>
    ({ "--own": color, "--share": `${share * 100}%` } as CSSProperties);
  const named = (value: Value | null | undefined) =>
    control.options.find((option) => option.value === value)?.label ??
    written(value, digits, unit);
  if (isRecorder(kind)) {
    return <Graph control={control} now={now} />;
  }
  if (kind === "button") {
    return (
      <button type="button" data-phone-control={id} onClick={onPress}>
        {label}
      </button>
    );
  }
  if (kind === "toggle" || kind === "checkbox") {
    return (
      <label>
        <span>{label}</span>
        <input
          type="checkbox"
          data-phone-control={id}
          style={style}
          checked={now.value === true}
          onChange={({ target }) => onSet(target.checked)}
        />
      </label>
    );
  }
  if (kind === "radio" || kind === "dropdown") {
    return (
      <label>
        <span>{label}</span>
        <select
          className="dropdown-select"
          data-phone-control={id}
          value={control.options.findIndex(({ value }) => value === now.value)}
          onChange={({ target }) =>
            onSet(control.options[Number(target.value)].value)
          }
        >
          {control.options.map((option, index) => (
            <option key={option.label} value={index}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  if (kind === "stepper") {
    const by = (sign: number) =>
      onSet(Math.min(max, Math.max(min, Number(now.value) + sign * step)));
    return (
      <div role="group" aria-label={label}>
        <span>{label}</span>
        <button type="button" aria-label={`${label} −`} onClick={() => by(-1)}>
          −
        </button>
        <output>{named(now.value)}</output>
        <button type="button" aria-label={`${label} +`} onClick={() => by(1)}>
          +
        </button>
      </div>
    );
  }
  if (kind === "slider" || kind === "knob" || kind === "number") {
    return (
      // an <output> would be what the label is for
      <label className="is-wide">
        <span>{label}</span>
        <b>{named(now.value)}</b>
        <input
          type="range"
          aria-label={label}
          aria-valuetext={named(now.value)}
          data-phone-control={id}
          style={filled(shareOf(Number(now.value), min, max, log))}
          max={FINE}
          value={Math.round(shareOf(Number(now.value), min, max, log) * FINE)}
          onChange={({ target }) =>
            onSet(valueAt(control, Number(target.value) / FINE))
          }
        />
      </label>
    );
  }
  if (kind === "xy") {
    const { minY, maxY } = control;
    return (
      <>
        {(["x", "y"] as const).map((axis) => {
          const [least, most] = axis === "x" ? [min, max] : [minY, maxY];
          const value = Number(axis === "x" ? now.value : now.valueY);
          return (
            <label key={axis} className="is-wide">
              <span>{`${label} ${axis}`}</span>
              <b>{written(value, digits, unit)}</b>
              <input
                type="range"
                aria-label={`${label} ${axis}`}
                aria-valuetext={written(value, digits, unit)}
                style={filled(shareOf(value, least, most))}
                max={FINE}
                value={Math.round(shareOf(value, least, most) * FINE)}
                onChange={({ target }) =>
                  onSet(
                    least + ((most - least) * Number(target.value)) / FINE,
                    axis,
                  )
                }
              />
            </label>
          );
        })}
      </>
    );
  }
  return (
    <div>
      <span>{label}</span>
      <output data-phone-value={id}>
        {now.broken
          ? "—"
          : kind === "stopwatch"
          ? clock(Number(now.value))
          : named(now.value)}
      </output>
    </div>
  );
};

export const PhoneView = ({
  api,
  host,
  frame,
}: {
  api: ExcalidrawImperativeAPI;
  host: Host;
  frame: string;
}) => {
  const m = useSceneMessages();
  const { width, height } = useUIAppState();
  const session = useRef<Session | null>(null);
  const [, again] = useState(0);
  const [reading, setReading] = useState(false);
  const { shown, notes } = drawingOf(partsOf(api.getSceneElements(), frame));

  // where one was, to go back there
  useEffect(() => {
    const { scrollX, scrollY, zoom } = api.getAppState();
    return () => {
      if (!api.isDestroyed) {
        api.updateScene({
          appState: { scrollX, scrollY, zoom },
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      }
    };
  }, [api]);

  const latest = useRef(shown);
  latest.current = shown;
  useEffect(() => {
    showDrawing(api, latest.current);
  }, [api, width, height]);

  useEffect(() => {
    let wanted = true;
    let next = 0;
    const look = async () => {
      const opened = await host.open(frame);
      if (wanted) {
        session.current = opened;
        again((count) => count + 1);
        next = window.setTimeout(look, EVERY);
      }
    };
    void look();
    return () => {
      wanted = false;
      window.clearTimeout(next);
    };
  }, [host, frame]);

  const now = session.current;
  // a field is part of the drawing
  const all = [...(now?.controls ?? [])].filter(
    ([, { kind }]) => kind !== "field",
  );
  const set = all.filter(([, { kind }]) => SET.includes(kind));
  const read = all.filter(([, { kind }]) => !SET.includes(kind));
  // both at once don't fit: what is measured would be far below
  const hasTabs = set.length > 2 && read.length > 0;
  const rows = !hasTabs ? all : reading ? read : set;
  return (
    <div
      className="mms-phone-view Island"
      role="dialog"
      aria-label={m.enlarge}
      style={{
        [width > height ? "width" : "height"]: `${PART * 100}%`,
        ...(width > height && { top: 0 }),
        ...(width <= height && { left: 0 }),
      }}
    >
      {hasTabs && (
        <div className="mms-phone-view__tabs" role="tablist">
          {[false, true].map((of) => (
            <button
              key={String(of)}
              type="button"
              role="tab"
              aria-selected={reading === of}
              onClick={() => setReading(of)}
            >
              {of ? m.measured : m.controls}
            </button>
          ))}
        </div>
      )}
      {now &&
        rows.map(([id, control]) => (
          <Row
            key={id}
            id={id}
            control={control}
            now={now.nowOf(id)}
            onSet={(value, axis) => {
              void host.setControl(frame, id, value, axis);
            }}
            onPress={() => void host.press(frame, id)}
          />
        ))}
      {notes.map((note) => (
        <p key={note.id}>{note.type === "text" && note.text}</p>
      ))}
    </div>
  );
};
