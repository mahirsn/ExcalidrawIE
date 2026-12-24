/** Says of the selected things what they are for light. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useState } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useLightMessages } from "./messages";
import { amountOf, readOptics } from "./model";
import { surfaceOf } from "./surfaces";

import type { LightMessages } from "./messages";
import type { Optics, Role } from "./model";

/** glass is seen to be some, unless somebody gave it a color of their own */
const GLASS = "#d0ebff";
const SAME = [1, 0, 0, 1, 0, 0] as const;

type Choice = readonly [name: keyof LightMessages, change: Partial<Optics>];
/** By n and Abbe's number for the yellow of sodium. */
const ROWS: Record<Role, readonly (readonly [string, readonly Choice[]])[]> = {
  source: [
    [
      "shape",
      [
        ["ray", { rays: 1, spread: 0, beam: 0 }],
        ["beam", { rays: 7, spread: 0, beam: 80 }],
        ["fan", { rays: 9, spread: 40, beam: 0 }],
        ["around", { rays: 36, spread: 360, beam: 0 }],
      ],
    ],
    [
      "color",
      [
        ["white", { wavelength: 0 }],
        ["red", { wavelength: 650 }],
        ["green", { wavelength: 530 }],
        ["blue", { wavelength: 460 }],
      ],
    ],
  ],
  glass: [
    [
      "made",
      [
        ["water", { index: 1.333, abbe: 56 }],
        ["crown", { index: 1.5, abbe: 0 }],
        ["flint", { index: 1.62, abbe: 36 }],
        ["diamond", { index: 2.417, abbe: 55 }],
      ],
    ],
  ],
  mirror: [
    [
      "half",
      [
        ["all", { reflects: 1 }],
        ["part", { reflects: 0.5 }],
      ],
    ],
  ],
  lens: [],
  wall: [],
  screen: [],
};
const FOCAL = [75, 150, 300, -150];
const ROLES: readonly Role[] = [
  ...(["source", "mirror", "glass"] as const),
  ...(["lens", "screen", "wall"] as const),
];

export const LightPanel = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const m = useLightMessages();
  const { selectedElementIds } = useUIAppState();
  const [, again] = useState(0);
  const chosen = api
    .getSceneElements()
    .filter(({ id, type }) => selectedElementIds[id] && type !== "frame");
  if (!chosen.length) {
    return null;
  }
  const [first] = chosen;
  const now = readOptics(first);
  const hasInside = (element: ExcalidrawElement) =>
    surfaceOf(element, SAME).holds !== null;

  const set = (change: Optics | null) => {
    const wanted = new Set(chosen.map(({ id }) => id));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) => {
        if (!wanted.has(element.id)) {
          return element;
        }
        const { optics, ...rest } = element.customData ?? {};
        const isGlass = change?.is === "glass" || change?.is === "lens";
        const { backgroundColor: fill } = element;
        return newElementWith(element, {
          ...(isGlass && fill === "transparent"
            ? { backgroundColor: GLASS, fillStyle: "solid" }
            : !isGlass && fill === GLASS && { backgroundColor: "transparent" }),
          customData: change ? { ...rest, optics: change } : rest,
        } as any);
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
  return (
    <div className="mms-physics__rules">
      <div role="group" aria-label={m.is}>
        <span>{m.is}</span>
        {choice(m.nothing, !now, () => set(null))}
        {ROLES.filter((is) => is !== "glass" || chosen.every(hasInside)).map(
          (is) =>
            choice(m[is], now?.is === is, () =>
              set({
                ...{ is },
                ...(is === "source" && { rays: 1, spread: 0, beam: 0 }),
              }),
            ),
        )}
      </div>
      {now &&
        ROWS[now.is].map(([row, choices]) => (
          <div key={row} role="group" aria-label={m[row as "is"]}>
            <span>{m[row as "is"]}</span>
            {choices.map(([name, change]) =>
              choice(
                m[name],
                Object.entries(change).every(
                  ([key, value]) => amountOf(now, key as "rays") === value,
                ),
                () => set({ ...now, ...change }),
              ),
            )}
          </div>
        ))}
      {now?.is === "lens" && (
        <div role="group" aria-label={m.focus}>
          <span>{m.focus}</span>
          {FOCAL.map((focal) =>
            choice(
              focal < 0 ? m.spreads : `${focal} cm`,
              amountOf(now, "focal") === focal,
              () => set({ ...now, focal }),
            ),
          )}
        </div>
      )}
    </div>
  );
};
