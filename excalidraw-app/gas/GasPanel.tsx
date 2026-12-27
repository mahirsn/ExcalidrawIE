/** Says of the selected things what they are for a gas. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useGasMessages } from "./messages";
import { amountOf, readGas, ROLES, SPECIES } from "./model";

import type { GasMessages } from "./messages";
import type { Amount, GasPart } from "./model";

type Row = {
  key: Amount & keyof GasMessages;
  choices: readonly (readonly [label: string, value: number])[];
};

export const GasPanel = ({
  api,
  onMake,
}: {
  api: ExcalidrawImperativeAPI;
  /** absent when they are in a scene already */
  onMake?: (id: string) => void;
}) => {
  const m = useGasMessages();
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
  const now = readGas(chosen[0]);
  const set = (gas: GasPart | null) => {
    const wanted = new Set(chosen.map(({ id }) => id));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) => {
        if (!wanted.has(element.id)) {
          return element;
        }
        const { gas: _, ...rest } = element.customData ?? {};
        return newElementWith(element, {
          customData: gas ? { ...rest, gas } : rest,
        });
      }),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    again((count) => count + 1);
  };
  const filled: readonly Row[] = [
    { key: "mass", choices: SPECIES.map(({ name, mass }) => [name, mass]) },
    {
      key: "count",
      choices: [20, 80, 200].map((count) => [`${count}`, count] as const),
    },
    {
      key: "temperature",
      choices: [150, 300, 600].map((value) => [`${value} K`, value] as const),
    },
  ];
  const rows: Record<GasPart["is"], readonly Row[]> = {
    chamber: filled,
    box: [
      {
        key: "sides",
        choices: [
          [m.plain, 0],
          ["150 K", 150],
          ["300 K", 300],
          ["600 K", 600],
        ],
      },
    ],
    gas: filled,
    wall: [
      {
        key: "open",
        choices: [
          [m.shut, 0],
          [m.opened, 1],
        ],
      },
    ],
    meter: [],
  };
  const hints = {
    ...{ box: m.hintBox, gas: "" },
    ...{ wall: m.hintWall, meter: m.hintMeter, chamber: m.hintChamber },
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
    <div className="mms-physics__rules mms-gas">
      <div role="group" aria-label={m.is}>
        <span>{m.is}</span>
        {choice(m.nothing, !now, () => set(null))}
        {ROLES.map((is) =>
          choice(m[`role_${is}` as "role_box"], now?.is === is, () =>
            set({ is }),
          ),
        )}
      </div>
      {now &&
        rows[now.is].map(({ key, choices }) => (
          <div key={key} role="group" aria-label={m[key]}>
            <span>{m[key]}</span>
            {choices.map(([label, value]) =>
              choice(label, amountOf(now, key) === value, () =>
                set({ ...now, [key]: value }),
              ),
            )}
          </div>
        ))}
      {now && (
        <div>
          {hints[now.is] && <span>{hints[now.is]}</span>}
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
