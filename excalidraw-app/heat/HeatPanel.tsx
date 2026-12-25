/** Says of the selected things what they are for heat. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import { useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { matterNameOf } from "../matter/nameOf";
import { useMatterMessages } from "../matter/messages";
import { NumberField } from "../physics/Amount";

import { useHeatMessages } from "./messages";
import { amountOf, LIMITS, NAMES, ownHeat, readHeat, ROLES } from "./model";
import { targetsOf } from "./scene";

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
  const matters = useMatterMessages();
  const isTurkish = useI18n().langCode.startsWith("tr");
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
  /** Of each only this changes; what follows from its matter isn't written. */
  const set = (change: Partial<HeatPart> | null) => {
    const wanted = new Set(chosen.map(({ id }) => id));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) => {
        if (!wanted.has(element.id)) {
          return element;
        }
        const { heat: _, ...rest } = element.customData ?? {};
        const own = ownHeat(element);
        const is = change?.is ?? readHeat(element)?.is;
        if (change && !change.is && is !== now?.is) {
          return element;
        }
        const heat = change && is && { ...(!change.is && own), ...change, is };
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
    room: [],
  };
  const isLiquid =
    now?.is === "body" &&
    (now.matter
      ? now.matter.state === "liquid"
      : (now.substance ?? "water") === "water");
  const heater = now?.is === "heater" && chosen[0];
  const targets =
    heater &&
    (targetsOf(
      heater,
      api
        .getSceneElements()
        .filter(({ frameId }) => frameId === heater.frameId),
    )
      .map(({ element, share }) => {
        const { substance = "water" } = readHeat(element)!;
        const name = matterNameOf(element, matters, isTurkish) ?? m[substance];
        const watts = Math.round(amountOf(now!, "watts") * share);
        return `${name} (${watts} W)`;
      })
      .join(", ") ||
      m.nobody);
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
              set({ substance: name }),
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
                set({ [key]: value }),
              ),
            )}
            <NumberField
              scale={scale}
              limits={[LIMITS[key][0] - zero, LIMITS[key][1] - zero]}
              value={amountOf(now, key) - zero}
              label={m[key]}
              onChange={(value) => set({ [key]: value + zero })}
            />
          </div>
        ))}
      {now && isLiquid && (
        <>
          <div role="group" aria-label={m.steamsTo}>
            <span>{m.steamsTo}</span>
            {choice(m.leaves, amountOf(now, "steams") >= 0.5, () =>
              set({ steams: 1 }),
            )}
            {choice(m.stays, amountOf(now, "steams") < 0.5, () =>
              set({ steams: 0 }),
            )}
          </div>
          {amountOf(now, "steams") >= 0.5 && (
            <div role="group" aria-label={m.dries}>
              <span>{m.dries}</span>
              <NumberField
                scale={{ unit: "mm/s", from: 0, to: 50, step: 1 }}
                limits={[0, 1000]}
                value={amountOf(now, "dries") * 1000}
                label={m.dries}
                onChange={(value) => set({ dries: value / 1000 })}
              />
            </div>
          )}
        </>
      )}
      {now?.is === "room" && (
        <div>
          <span>{m.roomHint}</span>
        </div>
      )}
      {now?.is === "heater" && (
        <>
          <div role="group" aria-label={m.works}>
            <span>{m.works}</span>
            {choice(m.on, amountOf(now, "on") >= 0.5, () => set({ on: 1 }))}
            {choice(m.off, amountOf(now, "on") < 0.5, () => set({ on: 0 }))}
          </div>
          <div>
            <span>{m.heats}</span>
            <output>{targets}</output>
          </div>
        </>
      )}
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
