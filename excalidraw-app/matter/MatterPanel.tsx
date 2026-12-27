/** Says what the selected things are made of: one of many, or of one's own. */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import {
  collapseDownIcon,
  collapseUpIcon,
  PlusIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import { useState } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { NumberField } from "../physics/Amount";
import { readRules } from "../physics/rules";

import { holds } from "./dissolve";
import { ELEMENTS } from "./elements";
import { tableIcon } from "./icons";
import { useMatterMessages } from "./messages";
import { matterFrom, readGiven, readMatter } from "./model";
import { PeriodicTable } from "./PeriodicTable";
import { LIMITS, PRESETS, PRESET_NAMES, presetOf, STATES } from "./presets";
import { canBeMatter, setMatter } from "./setMatter";

import "./matter.scss";

import type { Scale } from "../physics/Amount";
import type { MatterMessages } from "./messages";
import type { Given, Matter } from "./model";
import type { Quantity } from "./presets";

/** K; people think in °C */
const ZERO = 273.15;
const CELSIUS: readonly Quantity[] = ["melts", "boils"];

type Section = keyof MatterMessages["sections"];
const SECTIONS: Record<Section, readonly Quantity[]> = {
  light: ["index", "clear", "abbe", "absorbs"],
  touch: ["friction", "bounce"],
  heat: [
    ...(["melts", "boils", "solid", "liquid", "steam"] as const),
    ...(["fusion", "vapor"] as const),
  ],
  dissolving: [
    ...(["polar", "cold", "hot", "grain", "cools"] as const),
    ...(["dissolved", "bends"] as const),
  ],
  current: ["resists"],
};
/** Whether it says something about such a matter. */
const counts = (key: Quantity, { state }: Matter) =>
  key === "polar"
    ? state === "liquid"
    : SECTIONS.dissolving.includes(key)
    ? state === "solid"
    : key === "friction" || key === "bounce"
    ? state === "solid"
    : true;

const SCALES: Partial<Record<Quantity, Scale>> = {
  density: { unit: "kg/m³", from: 0.1, to: 20_000, log: true },
  index: { from: 1, to: 2.5, step: 0.001 },
  clear: { from: 0, to: 1, step: 1 },
  abbe: { from: 0, to: 100, step: 1 },
  friction: { from: 0, to: 2, step: 0.01 },
  bounce: { from: 0, to: 1, step: 0.01 },
  polar: { from: 0, to: 1, step: 1 },
  cold: { unit: "g/100 g", from: 0, to: 200, step: 0.1 },
  hot: { unit: "g/100 g", from: 0, to: 200, step: 0.1 },
  grain: { unit: "mm", from: 0.05, to: 10, log: true },
  resists: { unit: "Ω·m", from: 1e-8, to: 1e16, log: true },
};
const UNITS: Partial<Record<Quantity, string>> = {
  ...{ melts: "°C", boils: "°C", fusion: "J/kg", vapor: "J/kg" },
  ...{ solid: "J/(kg·K)", liquid: "J/(kg·K)", steam: "J/(kg·K)" },
  ...{ cools: "J/kg", dissolved: "kg/m³", molar: "g/mol" },
};

/** what was opened stays so for the next thing that is tapped */
const kept: Partial<Record<Section, boolean>> = {};
const SOLUBLE = PRESET_NAMES.filter((name) => "curve" in PRESETS[name]);
const PURE = PRESET_NAMES.filter((name) => !SOLUBLE.includes(name));

/** Older drawings said less: what follows from it is said now. */
const givenOf = (element: ExcalidrawElement): Given | null => {
  const now = readMatter(element);
  return (
    readGiven(element) ??
    (now?.of ? { of: now.of, density: now.density } : null)
  );
};

export const MatterPanel = ({
  api,
  onMake,
  onWide,
}: {
  api: ExcalidrawImperativeAPI;
  /** absent when they are in a scene already */
  onMake?: (id: string) => void;
  /** the table needs more room than the rest */
  onWide: (isWide: boolean) => void;
}) => {
  const m = useMatterMessages();
  const isTurkish = useI18n().langCode.startsWith("tr");
  const { selectedElementIds } = useUIAppState();
  const [, again] = useState(0);
  const [hasTable, setHasTable] = useState(false);
  const [opened, setOpened] = useState(kept);
  const elements = api.getSceneElements();
  const chosen = elements.filter(
    (element) => selectedElementIds[element.id] && canBeMatter(element),
  );
  if (!chosen.length) {
    return (
      <div className="mms-physics__rules">
        <span>{m.choose}</span>
      </div>
    );
  }
  const now = readMatter(chosen[0]);
  const given: Given = givenOf(chosen[0]) ?? {};
  const isOwn = !!now && !given.of;

  const set = (next: Given | null | ((own: Given) => Given), isNew = true) => {
    const wanted = new Set(chosen.map(({ id }) => id));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) =>
        wanted.has(element.id)
          ? setMatter(
              element,
              // of each only this changes, whatever else it is
              typeof next === "function"
                ? next(givenOf(element) ?? given)
                : next,
              isNew,
            )
          : element,
      ),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    again((count) => count + 1);
  };
  const showTable = (isShown: boolean) => {
    setHasTable(isShown);
    onWide(isShown);
  };
  /** those that somebody made for other things of the drawing */
  const others = new Map(
    elements.flatMap((element): [string, Given][] => {
      const own = readGiven(element);
      return own && !own.of && own.name ? [[own.name, own]] : [];
    }),
  );
  const chip = (
    key: string,
    label: string,
    color: string | null,
    isOn: boolean,
    onClick: () => void,
    formula?: string,
  ) => (
    <button key={key} type="button" aria-pressed={isOn} onClick={onClick}>
      {color && <i style={{ background: color }} />}
      {label}
      {formula && <small>{formula}</small>}
    </button>
  );
  const preset = (name: typeof PRESET_NAMES[number]) =>
    chip(
      name,
      m.presets[name],
      PRESETS[name].color,
      given.of === name,
      () => set({ of: name }),
      SOLUBLE.includes(name) ? presetOf(name)!.formula : undefined,
    );

  const change = (key: Quantity, value: number) => {
    if (!now) {
      return;
    }
    set((own) => {
      const next: Given = { ...own, [key]: value };
      if (key === "cold" || key === "hot") {
        // the curve of a book has both ends: the other one stays where it was
        const other = key === "cold" ? "hot" : "cold";
        next[other] = own[other] ?? valueOf(other, matterFrom(own));
      }
      return next;
    }, false);
  };
  const letFlow = (flows: boolean) => {
    const wanted = new Set(chosen.map(({ id }) => id));
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element) => {
        if (!wanted.has(element.id)) {
          return element;
        }
        const { flows: _, ...physics } = element.customData?.physics ?? {};
        return newElementWith(element, {
          customData: {
            ...element.customData,
            physics: flows ? { ...physics, flows } : physics,
          },
        });
      }),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    again((count) => count + 1);
  };
  const row = (key: Quantity) => {
    if (!now) {
      return null;
    }
    const zero = CELSIUS.includes(key) ? ZERO : 0;
    const [least, most] = LIMITS[key];
    return (
      <div key={key} data-quantity={key} role="group">
        <span>{m.quantities[key]}</span>
        <NumberField
          scale={SCALES[key] ?? { unit: UNITS[key], from: 0, to: 1 }}
          limits={[least - zero, most - zero]}
          hasSlider={key in SCALES && !["clear", "polar"].includes(key)}
          value={valueOf(key, now) - zero}
          label={m.quantities[key]}
          onChange={(value) => change(key, value + zero)}
        />
      </div>
    );
  };
  const element = ELEMENTS.find(({ symbol }) => symbol === given.of);

  return (
    <div className="mms-physics__rules mms-matter">
      <div className="mms-matter__chips" role="group" aria-label={m.title}>
        {chip("none", m.none, null, !now, () => set(null))}
        <button
          type="button"
          aria-expanded={hasTable}
          aria-pressed={!!element}
          onClick={() => showTable(!hasTable)}
        >
          {tableIcon}
          {element
            ? `${element.symbol} · ${
                isTurkish ? element.turkish : element.name
              }`
            : m.table}
        </button>
        <button
          type="button"
          aria-pressed={isOwn && !given.name}
          onClick={() =>
            set({
              ...{ name: m.ownName, state: now?.state ?? "liquid" },
              density: now?.density ?? 1000,
            })
          }
        >
          {PlusIcon}
          {m.own}
        </button>
        {[...others].map(([name, own]) =>
          chip(`own ${name}`, name, null, isOwn && given.name === name, () =>
            set(own),
          ),
        )}
      </div>
      {hasTable ? (
        <PeriodicTable
          now={given.of ?? null}
          label={m.table}
          isTurkish={isTurkish}
          onChoose={(symbol) => {
            set({ of: symbol });
            showTable(false);
          }}
        />
      ) : (
        <>
          <span>{m.pure}</span>
          <div className="mms-matter__chips" role="group" aria-label={m.pure}>
            {PURE.map(preset)}
          </div>
          <span>{m.soluble}</span>
          <div
            className="mms-matter__chips"
            role="group"
            aria-label={m.soluble}
          >
            {SOLUBLE.map(preset)}
          </div>
        </>
      )}
      {now && !hasTable && (
        <section>
          {isOwn && (
            <div>
              <span>{m.name}</span>
              <input
                key={given.name}
                type="text"
                maxLength={40}
                aria-label={m.name}
                defaultValue={given.name ?? ""}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
                onBlur={({ target }) => {
                  const name = target.value.trim();
                  if (name !== (given.name ?? "")) {
                    set({ ...given, name: name || undefined }, false);
                  }
                }}
              />
            </div>
          )}
          <div role="group" aria-label={m.state}>
            <span>{m.state}</span>
            {STATES.map((state) => (
              <button
                key={state}
                type="button"
                aria-pressed={now.state === state}
                onClick={() => set({ ...given, state }, false)}
              >
                {m.states[state]}
              </button>
            ))}
          </div>
          {now.state === "liquid" && (
            <div role="group" aria-label={m.flow}>
              <span>{m.flow}</span>
              {[false, true].map((flows) => (
                <button
                  key={String(flows)}
                  type="button"
                  aria-pressed={!!readRules(chosen[0]).flows === flows}
                  onClick={() => letFlow(flows)}
                >
                  {flows ? m.flows : m.stands}
                </button>
              ))}
            </div>
          )}
          {row("density")}
          {now.state === "gas" && row("molar")}
        </section>
      )}
      {now &&
        !hasTable &&
        (Object.keys(SECTIONS) as Section[]).map((section) => {
          const keys = SECTIONS[section].filter((key) => counts(key, now));
          return (
            !!keys.length && (
              <section key={section} data-section={section}>
                <button
                  type="button"
                  className="mms-physics__kind"
                  aria-expanded={!!opened[section]}
                  onClick={() => {
                    kept[section] = !opened[section];
                    setOpened({ ...kept });
                  }}
                >
                  {m.sections[section]}
                  {opened[section] ? collapseUpIcon : collapseDownIcon}
                </button>
                {opened[section] && keys.map(row)}
              </section>
            )
          );
        })}
      {now && !hasTable && onMake && (
        <div>
          <button type="button" data-make onClick={() => onMake(chosen[0].id)}>
            {m.make}
          </button>
        </div>
      )}
    </div>
  );
};

/** As it is, whether a curve says it or a number. */
const valueOf = (key: Quantity, matter: Matter) =>
  matter.curve && (key === "cold" || key === "hot")
    ? 100 * holds(matter, ZERO + (key === "hot" ? 100 : 0))
    : matter[key];
