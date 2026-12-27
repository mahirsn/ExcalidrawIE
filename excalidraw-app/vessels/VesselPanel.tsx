/** Says of the selected things that they hold a gas, or let it through. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { outlineOf } from "../eraser/outline";
import { NumberField } from "../physics/Amount";

import { useVesselMessages } from "./messages";
import { AMOUNTS, joinedIn, LIMITS, readVessel, volumeOf } from "./model";

import type { Scale } from "../physics/Amount";
import type { Amount, VesselPart } from "./model";

const SCALES: Record<Exclude<Amount, "open">, Scale> = {
  volume: { unit: "l", from: 0, to: 1000, step: 1 },
  pressure: { unit: "kPa", from: 0, to: 1000, step: 1 },
  temperature: { unit: "K", from: 100, to: 1000, step: 1 },
  takes: { unit: "s", from: 0.1, to: 20, step: 0.1 },
};

export const VesselPanel = ({
  api,
  onMake,
  children,
}: {
  api: ExcalidrawImperativeAPI;
  /** absent when they are in a scene already */
  onMake?: (id: string) => void;
  /** what else a gas can be, for what is neither of these */
  children: React.ReactNode;
}) => {
  const m = useVesselMessages();
  const { selectedElementIds } = useUIAppState();
  const [, again] = useState(0);
  const elements = api.getSceneElements();
  const chosen = elements.filter(
    ({ id, type }) =>
      selectedElementIds[id] &&
      ["rectangle", "ellipse", "diamond", "line", "arrow"].includes(type),
  );
  if (!chosen.length) {
    return null;
  }
  const [first] = chosen;
  const joined = joinedIn(elements);
  const now: VesselPart | null =
    readVessel(first) ??
    (joined.vessels.some(({ element }) => element === first)
      ? { is: "vessel" }
      : null);
  const set = (change: VesselPart | null) => {
    const wanted = new Set(chosen.map(({ id }) => id));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) => {
        if (!wanted.has(element.id)) {
          return element;
        }
        const { vessel: before, gas, ...rest } = element.customData ?? {};
        // of each only this changes, whatever else it is
        const vessel = change && {
          ...(before?.is === change.is && before),
          ...change,
        };
        return newElementWith(element, {
          customData: vessel ? { ...rest, vessel } : { ...rest, gas },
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
  const isOpen = (now?.open ?? 0) >= 0.5;
  const isLine = first.type === "line" || first.type === "arrow";
  const valueOf = (key: Exclude<Amount, "open">) =>
    now?.[key] ??
    (key === "volume" && now?.is === "vessel"
      ? volumeOf(first)
      : LIMITS[key][2]);
  return (
    <>
      <div className="mms-physics__rules mms-vessels">
        <div role="group" aria-label={m.title}>
          <span>{m.title}</span>
          {now && choice(m.nothing, false, () => set(null))}
          {isLine &&
            choice(m.role_pipe, now?.is === "pipe", () => set({ is: "pipe" }))}
          {first.type !== "arrow" &&
            !!outlineOf(first)?.isClosed &&
            choice(m.role_vessel, now?.is === "vessel", () =>
              set({ is: "vessel" }),
            )}
        </div>
        {now?.is === "pipe" && (
          <div role="group" aria-label={m.open}>
            <span>{m.open}</span>
            {choice(m.shut, !isOpen, () => set({ is: "pipe", open: 0 }))}
            {choice(m.opened, isOpen, () => set({ is: "pipe", open: 1 }))}
          </div>
        )}
        {now &&
          AMOUNTS[now.is].map(
            (key) =>
              key !== "open" && (
                <div key={key} role="group" aria-label={m[key]}>
                  <span>{m[key]}</span>
                  <NumberField
                    scale={SCALES[key]}
                    limits={[LIMITS[key][0], LIMITS[key][1]]}
                    value={valueOf(key)}
                    label={m[key]}
                    onChange={(value) => set({ is: now.is, [key]: value })}
                  />
                </div>
              ),
          )}
        {now && (
          <div>
            <span>{now.is === "pipe" ? m.hintPipe : m.hintVessel}</span>
            {onMake && !!joined.pipes.length && (
              <button type="button" data-make onClick={() => onMake(first.id)}>
                {m.make}
              </button>
            )}
          </div>
        )}
      </div>
      {!now && (
        <>
          <strong>{m.particles}</strong>
          {children}
        </>
      )}
    </>
  );
};
