/** Says of the selected things what they are for waves. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { PRESETS } from "../matter/presets";
import { surfaceOf } from "../optics/surfaces";

import { useWaveMessages } from "./messages";
import { amountOf, AMOUNTS, readWave, ROLES } from "./model";
import { ENDS } from "./string";

import type { Amount, Wave } from "./model";

const SAME = [1, 0, 0, 1, 0, 0] as const;
const CHOICES: Partial<Record<Amount, readonly number[]>> = {
  speed: [0.5, 1, 2],
  frequency: [1, 2, 4],
  damping: [0, 0.2, 1],
  swing: [0, 15, 30],
};

export const WavePanel = ({
  api,
  onMake,
}: {
  api: ExcalidrawImperativeAPI;
  /** absent when they are in a scene already */
  onMake?: (id: string) => void;
}) => {
  const m = useWaveMessages();
  const { selectedElementIds } = useUIAppState();
  const [, again] = useState(0);
  const chosen = api
    .getSceneElements()
    .filter(({ id, type }) => selectedElementIds[id] && type !== "frame");
  if (!chosen.length) {
    return null;
  }
  const now = readWave(chosen[0]);
  const isWhole = chosen.every(
    (element) => surfaceOf(element, SAME).holds !== null,
  );
  const isBox = chosen.every(({ type }) => type === "rectangle");
  const isLine = chosen.every(({ type }) => type === "line");

  const set = (wave: Wave | null) => {
    const wanted = new Set(chosen.map(({ id }) => id));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) => {
        if (!wanted.has(element.id)) {
          return element;
        }
        const { wave: _, ...rest } = element.customData ?? {};
        return newElementWith(element, {
          // water is seen to be water, unless it has a color of its own
          ...(wave?.is === "tank" &&
            now?.is !== "tank" &&
            element.backgroundColor === "transparent" && {
              ...{ backgroundColor: PRESETS.water.color },
              fillStyle: "solid" as const,
            }),
          customData: wave ? { ...rest, wave } : rest,
        });
      }),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    again((count) => count + 1);
  };
  const choice = (label: string, isOn: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      aria-pressed={isOn}
      onClick={() => !isOn && onClick()}
    >
      {label}
    </button>
  );
  const nameOf = (key: Amount, value: number) =>
    key === "speed"
      ? `${value} m/s`
      : key === "frequency"
      ? `${value} Hz`
      : key === "swing"
      ? value
        ? `${value} cm`
        : m.no
      : value
      ? value < 0.5
        ? m.slowly
        : m.quickly
      : m.no;
  return (
    <div className="mms-physics__rules">
      <div role="group" aria-label={m.is}>
        <span>{m.is}</span>
        {choice(m.nothing, !now, () => set(null))}
        {ROLES.filter((is) =>
          is === "tank"
            ? isBox
            : is === "string"
            ? isLine
            : is !== "medium" || isWhole,
        ).map((is) =>
          choice(m[is], now?.is === is, () =>
            set(is === "medium" ? { is, speed: 0.5 } : { is }),
          ),
        )}
      </div>
      {now &&
        AMOUNTS[now.is].map((key) => {
          const values = CHOICES[key];
          return (
            values && (
              <div key={key} role="group" aria-label={m[key as "speed"]}>
                <span>{m[key as "speed"]}</span>
                {values.map((value) =>
                  choice(nameOf(key, value), amountOf(now, key) === value, () =>
                    set({ ...now, [key]: value }),
                  ),
                )}
              </div>
            )
          );
        })}
      {now?.is === "string" && (
        <>
          <div role="group" aria-label={m.once}>
            <span>{m.once}</span>
            {choice(m.always, !now.once, () => set({ ...now, once: false }))}
            {choice(m.onlyOnce, !!now.once, () => set({ ...now, once: true }))}
          </div>
          <div role="group" aria-label={m.end}>
            <span>{m.end}</span>
            {ENDS.map((end) =>
              choice(m[end], (now.end ?? "fixed") === end, () =>
                set({ ...now, end }),
              ),
            )}
          </div>
        </>
      )}
      {onMake && (now?.is === "tank" || now?.is === "string") && (
        <div>
          <button type="button" data-make onClick={() => onMake(chosen[0].id)}>
            {m.make}
          </button>
        </div>
      )}
    </div>
  );
};
