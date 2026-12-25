/** Says of the selected things what they are for heat. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { NumberField } from "../physics/Amount";

import { useHeatMessages } from "./messages";
import { amountOf, LIMITS, NAMES, ownHeat, readHeat, ROLES } from "./model";

import type { Scale } from "../physics/Amount";
import type { HeatMessages } from "./messages";
import type { Amount, HeatPart } from "./model";

type Row = {
  key: Amount & keyof HeatMessages;
  choices: readonly (readonly [label: string, value: number])[];
  scale: Scale;
  /** what 0 of the scale is */
  zero?: number;
};

export const HeatPanel = ({
  api,
  onMake,
}: {
  api: ExcalidrawImperativeAPI;
  /** absent when they are in a scene already */
  onMake?: (id: string) => void;
}) => {
  const m = useHeatMessages();
  const { selectedElementIds } = useUIAppState();
  const [, again] = useState(0);
  const chosen = api
    .getSceneElements()
    .filter(
      ({ id, type }) =>
        selectedElementIds[id] &&
        ["rectangle", "ellipse", "diamond", "line"].includes(type),
    );
  if (!chosen.length) {
    return null;
  }
  const now = readHeat(chosen[0]);
  // what follows from its matter isn't written down
  const own = ownHeat(chosen[0]);
  const set = (heat: HeatPart | null) => {
    const wanted = new Set(chosen.map(({ id }) => id));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) => {
        if (!wanted.has(element.id)) {
          return element;
        }
        const { heat: _, ...rest } = element.customData ?? {};
        return newElementWith(element, {
          customData: heat ? { ...rest, heat } : rest,
        });
      }),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    again((count) => count + 1);
  };
  const rows: Record<HeatPart["is"], readonly Row[]> = {
    body: [
      {
        key: "warmth",
        choices: [-20, 20, 90, 200].map(
          (celsius) => [`${celsius} °C`, celsius + 273.15] as const,
        ),
        scale: { unit: "°C", from: -50, to: 300, step: 1 },
        zero: 273.15,
      },
      {
        key: "weight",
        choices: [],
        scale: { unit: "kg", from: 0.01, to: 1000, log: true },
      },
    ],
    heater: [
      {
        key: "watts",
        choices: [
          [m.off, 0],
          ...[500, 1000, 2000].map((watts) => [`${watts} W`, watts] as const),
        ],
        scale: { unit: "W", from: -2000, to: 5000, step: 10 },
      },
    ],
    rod: [
      {
        key: "conducts",
        choices: [10, 50, 200].map(
          (conducts) => [`${conducts} W/K`, conducts] as const,
        ),
        scale: { unit: "W/K", from: 0.1, to: 1000, log: true },
      },
    ],
    thermometer: [],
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
  return (
    <div className="mms-physics__rules mms-heat">
      <div role="group" aria-label={m.is}>
        <span>{m.is}</span>
        <div>
          {choice(m.nothing, !now, () => set(null))}
          {ROLES.map((is) =>
            choice(m[`role_${is}`], now?.is === is, () => set({ is })),
          )}
        </div>
      </div>
      {now?.is === "body" && !now.matter && (
        <div role="group" aria-label={m.substance}>
          <span>{m.substance}</span>
          {NAMES.map((name) =>
            choice(m[name], (now.substance ?? "water") === name, () =>
              set({ ...now, substance: name }),
            ),
          )}
        </div>
      )}
      {now &&
        rows[now.is].map(({ key, choices, scale, zero = 0 }) => (
          <div key={key} role="group" aria-label={m[key]}>
            <span>{m[key]}</span>
            {choices.map(([label, value]) =>
              choice(label, amountOf(now, key) === value, () =>
                set({ ...own, is: now.is, [key]: value }),
              ),
            )}
            <NumberField
              scale={scale}
              limits={[LIMITS[key][0] - zero, LIMITS[key][1] - zero]}
              value={amountOf(now, key) - zero}
              label={m[key]}
              onChange={(value) =>
                set({ ...own, is: now.is, [key]: value + zero })
              }
            />
          </div>
        ))}
      {now && onMake && (
        <div>
          <button type="button" onClick={() => onMake(chosen[0].id)}>
            {m.make}
          </button>
        </div>
      )}
    </div>
  );
};
