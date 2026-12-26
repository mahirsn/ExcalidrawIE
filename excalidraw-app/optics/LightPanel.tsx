/** Says of the selected things what they are for light. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useState } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { NumberField } from "../physics/Amount";
import { Switch } from "../physics/Switch";

import { arcOfLine, bentTo, isLine, turned } from "./edit";
import { anglesIcon, LIGHTS, PARTS, turnIcon } from "./icons";
import { useLightMessages } from "./messages";
import { amountOf, LIMITS, ownOptics, readOptics } from "./model";
import { surfaceOf } from "./surfaces";

import type { Scale } from "../physics/Amount";
import type { Arc } from "./edit";
import type { Amount, Optics, Role } from "./model";

/** glass is seen to be some, unless somebody gave it a color of their own */
const GLASS = "#d0ebff";
const SAME = [1, 0, 0, 1, 0, 0] as const;

type Light = keyof typeof LIGHTS;
const SHAPES: Record<Light, Partial<Optics>> = {
  ray: { rays: 1, spread: 0, beam: 0 },
  beam: { rays: 7, spread: 0, beam: 80 },
  fan: { rays: 9, spread: 40, beam: 0 },
  around: { rays: 36, spread: 360, beam: 0 },
};
const shapeOf = (optics: Optics): Light =>
  amountOf(optics, "spread") >= 360
    ? "around"
    : amountOf(optics, "rays") < 2
    ? "ray"
    : amountOf(optics, "beam") && !amountOf(optics, "spread")
    ? "beam"
    : "fan";
/** what counts for each of them */
const NUMBERS: Record<Light, readonly Amount[]> = {
  ray: ["aim"],
  beam: ["rays", "beam", "aim"],
  fan: ["rays", "spread", "aim"],
  around: ["rays"],
};
/** nm; 0 is white */
const COLORS = [
  ["white", 0, "#ffffff"],
  ["red", 650, "#e03131"],
  ["green", 530, "#2f9e44"],
  ["blue", 460, "#1971c2"],
] as const;
/** By n and Abbe's number for the yellow of sodium. */
const GLASSES = [
  ["water", { index: 1.333, abbe: 56 }],
  ["crown", { index: 1.5, abbe: 0 }],
  ["flint", { index: 1.62, abbe: 36 }],
  ["diamond", { index: 2.417, abbe: 55 }],
] as const;
/** 100 units are a metre */
const SCALES: Partial<Record<Amount, Scale>> = {
  rays: { from: 1, to: 60, step: 1 },
  beam: { unit: "cm", from: 0, to: 500, step: 1 },
  spread: { unit: "°", from: -90, to: 180, step: 1 },
  aim: { unit: "°", from: -180, to: 180, step: 1 },
  wavelength: { unit: "nm", from: 400, to: 700, step: 1 },
  intensity: { from: 0, to: 1, step: 0.01 },
  index: { from: 1, to: 2.5, step: 0.001 },
  abbe: { from: 0, to: 100, step: 1 },
  absorbs: { from: 0, to: 1, step: 0.01 },
  focal: { unit: "cm", from: -400, to: 400, step: 1 },
  reflects: { from: 0, to: 1, step: 0.01 },
  passes: { from: 0, to: 1, step: 0.01 },
};
const ROLES: readonly Role[] = [
  ...(["source", "mirror", "glass"] as const),
  ...(["lens", "object", "screen", "wall"] as const),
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
  const isByMatter = !ownOptics(first) && !!first.customData?.matter;
  const hasInside = (element: ExcalidrawElement) =>
    surfaceOf(element, SAME).holds !== null;

  const change = (by: (element: ExcalidrawElement) => ExcalidrawElement) => {
    const wanted = new Set(chosen.map(({ id }) => id));
    api.updateScene({
      elements: api
        .getSceneElementsIncludingDeleted()
        .map((element) => (wanted.has(element.id) ? by(element) : element)),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    again((count) => count + 1);
  };
  /** Another role; what is said of another one is forgotten. */
  const be = (is: Role | null) =>
    change((element) => {
      const { optics, ...rest } = element.customData ?? {};
      const isGlass = is === "glass" || is === "lens";
      const { backgroundColor: fill } = element;
      return newElementWith(element, {
        ...(isGlass && fill === "transparent"
          ? { backgroundColor: GLASS, fillStyle: "solid" }
          : !isGlass && fill === GLASS && { backgroundColor: "transparent" }),
        customData: is
          ? {
              ...rest,
              optics: {
                is,
                ...(is === "source" && SHAPES.ray),
                ...(is === "object" && { rays: 9 }),
              },
            }
          : rest,
      } as any);
    });
  /** Of each only this changes, whatever else it is. */
  const set = (values: Partial<Optics>) =>
    change((element) => {
      const own = readOptics(element);
      return own && own.is === now?.is
        ? newElementWith(element, {
            customData: {
              ...element.customData,
              optics: { ...own, ...values },
            },
          } as any)
        : element;
    });

  const choice = (
    label: string,
    isOn: boolean,
    onClick: () => void,
    picture?: React.ReactNode,
  ) => (
    <button
      key={label}
      type="button"
      aria-pressed={isOn}
      onClick={() => !isOn && onClick()}
    >
      {picture}
      {label}
    </button>
  );
  const row = (label: string, children: React.ReactNode) => (
    <div key={label} role="group" aria-label={label}>
      <span>{label}</span>
      {children}
    </div>
  );
  const number = (key: Amount, of: Optics) => {
    const label = m[key === "beam" ? "beamWidth" : (key as "rays")];
    return row(
      label,
      <NumberField
        scale={SCALES[key]!}
        limits={LIMITS[key] as unknown as readonly [number, number]}
        isWhole={key === "rays"}
        value={amountOf(of, key)}
        label={label}
        onChange={(value) => set({ [key]: value })}
      />,
    );
  };
  const same = (values: Partial<Optics>) =>
    !!now &&
    Object.entries(values).every(
      ([key, value]) => amountOf(now, key as Amount) === value,
    );
  const turn = (
    <button
      type="button"
      className="mms-command"
      onClick={() => change(turned)}
    >
      {turnIcon}
      {m.turn}
    </button>
  );
  const arc = now?.is === "mirror" ? arcOfLine(first) : null;
  const bend = (key: keyof Arc, value: number) =>
    change((element) => {
      const own = arcOfLine(element);
      return own ? bentTo(element, { ...own, [key]: value }) : element;
    });
  const light = now?.is === "source" ? shapeOf(now) : null;
  const wavelength = now ? amountOf(now, "wavelength") : 0;
  const side = now ? Math.round(amountOf(now, "side")) : 0;

  return (
    <div className="mms-physics__rules mms-light">
      <div role="group" aria-label={m.is} data-pictures>
        <span>{m.is}</span>
        {choice(m.nothing, !now, () => be(null), PARTS.nothing)}
        {ROLES.filter(
          (is) =>
            is !== "glass" ||
            chosen.every(hasInside) ||
            // several lines may be the edge of one
            (chosen.length > 1 &&
              chosen.every((one) => "points" in one && one.groupIds.length)),
        ).map((is) => choice(m[is], now?.is === is, () => be(is), PARTS[is]))}
      </div>
      {now && light && (
        <>
          <Switch
            label={m.on}
            icon={PARTS.source}
            isOn={same({ on: 1 })}
            onChange={(isOn) => set({ on: isOn ? 1 : 0 })}
          />
          {turn}
          {row(
            m.shape,
            (Object.keys(LIGHTS) as Light[]).map((name) =>
              choice(
                m[name],
                light === name,
                () => set(SHAPES[name]),
                LIGHTS[name],
              ),
            ),
          )}
          {NUMBERS[light].map((key) => number(key, now))}
          {row(
            m.color,
            COLORS.map(([name, value, color]) =>
              choice(
                m[name],
                wavelength === value,
                () => set({ wavelength: value }),
                <i style={{ background: color }} />,
              ),
            ),
          )}
          {!!wavelength && number("wavelength", now)}
          {number("intensity", now)}
          <Switch
            label={m.tells}
            icon={anglesIcon}
            isOn={same({ tells: 1 })}
            onChange={(isOn) => set({ tells: isOn ? 1 : 0 })}
          />
        </>
      )}
      {now?.is === "mirror" && (
        <>
          {number("reflects", now)}
          {amountOf(now, "reflects") < 1 && number("passes", now)}
          {(isLine(first) || side) &&
            row(
              m.side,
              <>
                {choice(m.bothSides, !side, () => set({ side: 0 }))}
                {choice(m.oneSide, !!side, () => set({ side: 1 }))}
              </>,
            )}
          {!!side && turn}
          {arc &&
            row(
              m.radius,
              <NumberField
                scale={{ unit: "cm", from: -1000, to: 1000, step: 1 }}
                limits={[-100_000, 100_000]}
                value={arc.radius}
                label={m.radius}
                onChange={(value) => bend("radius", value)}
              />,
            )}
          {arc &&
            row(
              m.opening,
              <NumberField
                scale={{ unit: "cm", from: 10, to: 1000, step: 1 }}
                limits={[1, 10_000]}
                value={arc.opening}
                label={m.opening}
                onChange={(value) => bend("opening", value)}
              />,
            )}
        </>
      )}
      {now?.is === "lens" && number("focal", now)}
      {now?.is === "object" && (
        <>
          {row(
            m.rayKinds,
            (["hiddenRays", "principal", "marginal", "many"] as const).map(
              (name, shows) =>
                choice(m[name], same({ shows }), () => set({ shows })),
            ),
          )}
          {same({ shows: 3 }) && number("rays", now)}
          {row(
            m.marks,
            (
              [
                ...(["image", "axis", "foci"] as const),
                ...(["names", "extends", "foot"] as const),
              ] as const
            ).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={same({ [key]: 1 })}
                onClick={() => set({ [key]: same({ [key]: 1 }) ? 0 : 1 })}
              >
                {m[key]}
              </button>
            )),
          )}
          {isLine(first) && (
            <div>
              <span>{m.arrow}</span>
            </div>
          )}
        </>
      )}
      {now && isByMatter && (now.is === "glass" || now.is === "wall") && (
        <div>
          <span>{m.byMatter}</span>
        </div>
      )}
      {now?.is === "glass" && !isByMatter && (
        <>
          {row(
            m.made,
            GLASSES.map(([name, values]) =>
              choice(m[name], same(values), () => set(values)),
            ),
          )}
          {(["index", "abbe", "absorbs"] as const).map((key) =>
            number(key, now),
          )}
        </>
      )}
    </div>
  );
};
