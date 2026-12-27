/** Says of the selected things what they are in a circuit. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { written } from "../scenes/controls";

import { useCircuitMessages } from "./messages";
import { amountOf, PARTS, readCircuit } from "./model";
import { createCircuit } from "./scene";

import type { Amount, Circuit } from "./model";

const CHOICES: Partial<Record<Amount, readonly number[]>> = {
  volts: [1.5, 4.5, 9, 12],
  ohms: [1, 10, 100, 1000],
  farads: [0.01, 0.1, 1],
  turns: [100, 500, 2000],
  closed: [1, 0],
};
const UNITS: Partial<Record<Amount, string>> = {
  volts: "V",
  ohms: "Ω",
  farads: "F",
};
const SET: Partial<Record<Circuit["is"], Amount>> = {
  battery: "volts",
  resistor: "ohms",
  lamp: "ohms",
  capacitor: "farads",
  coil: "turns",
  switch: "closed",
};

export const CircuitPanel = ({
  api,
  onMake,
}: {
  api: ExcalidrawImperativeAPI;
  /** absent when they are in a scene already */
  onMake?: (id: string) => void;
}) => {
  const m = useCircuitMessages();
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
  const now = readCircuit(chosen[0]);
  const set = (circuit: Circuit | null) => {
    const wanted = new Set(chosen.map(({ id }) => id));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) => {
        if (!wanted.has(element.id)) {
          return element;
        }
        const { circuit: _, ...rest } = element.customData ?? {};
        return newElementWith(element, {
          customData: circuit ? { ...rest, circuit } : rest,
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
  const key = now && SET[now.is];
  // as it was drawn: why a lamp stays dark is asked before it is played
  const { id, frameId } = chosen[0];
  const told = now
    ? createCircuit(
        api.getSceneElements().filter((one) => one.frameId === frameId),
        () => undefined,
      )
        ?.tell()
        .parts.find((part) => part.id === id)
    : undefined;
  const flows =
    !!told && told.state === "works" && Math.abs(told.amperes) > 1e-4;
  return (
    <div className="mms-physics__rules mms-circuit">
      <div role="group" aria-label={m.is}>
        <span>{m.is}</span>
        {choice(m.nothing, !now, () => set(null))}
        {PARTS.map((is) => choice(m[is], now?.is === is, () => set({ is })))}
      </div>
      {now && key && (
        <div role="group" aria-label={m[key as "volts"]}>
          <span>{m[key as "volts"]}</span>
          {CHOICES[key]!.map((value) =>
            choice(
              key === "closed"
                ? value
                  ? m.isClosed
                  : m.isOpen
                : [value, UNITS[key]].join(" ").trim(),
              amountOf(now, key) === value,
              () => set({ ...now, [key]: value }),
            ),
          )}
        </div>
      )}
      {told && (
        <p className="mms-circuit__state" role="status" data-state={told.state}>
          {told.state !== "loose"
            ? m.states[told.state]
            : !told.touched.some(Boolean)
            ? m.bothLoose
            : told.is !== "battery"
            ? m.states.loose
            : told.touched[0]
            ? m.plus
            : m.minus}
          {flows && ` · ${written(Math.abs(told.amperes), 2, "A")}`}
        </p>
      )}
      {now && (
        <div>
          <span>{m.wires}</span>
          {onMake && (
            <button
              type="button"
              data-make
              onClick={() => onMake(chosen[0].id)}
            >
              {m.make}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
