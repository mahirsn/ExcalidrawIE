/**
 * What a drawn thing is made of and what it does: two buttons with the other
 * properties of what is selected, and the panels that they open. Drawings
 * that can be used (things that are dragged to their places, buttons that
 * show others) come alive in the interaction mode.
 */
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { CloseIcon } from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import clsx from "clsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAnimationMessages } from "../animation/messages";
import { useHostSlot } from "../hostSlot";
import { later } from "../later";
import { useLightMessages } from "../optics/messages";
import { useCircuitMessages } from "../circuits/messages";
import { useGasMessages } from "../gas/messages";
import { useHeatMessages } from "../heat/messages";
import { useMatterMessages } from "../matter/messages";
import { useClosing } from "../overlay";
import { showHints } from "../overlay/hint";
import { usePhysicsMessages } from "../physics/messages";
import { useWaveMessages } from "../waves/messages";
import { startIcon } from "../scenes/icons";
import { isPart } from "../scenes/model";
import { useSceneMessages } from "../scenes/messages";
import { playIcon } from "../simulations/icons";
import {
  isInteractTool,
  toggleInteractTool,
} from "../simulations/interactTool";

import "../physics/physics.scss";

import { ICONS, matterIcon, physicsIcon } from "./icons";
import { useBehaviorMessages } from "./messages";
import { spotOf } from "./beside";
import { hasBehaviors, openBehaviors } from "./stage";

import "./behaviors.scss";

import type { Spot } from "./beside";
import type { BehaviorStage } from "./stage";

const AnimationPanel = later(
  async () => (await import("../animation/AnimationPanel")).AnimationPanel,
);

const BehaviorPanel = later(
  async () => (await import("./BehaviorPanel")).BehaviorPanel,
);
const LightPanel = later(
  async () => (await import("../optics/LightPanel")).LightPanel,
);

const CircuitPanel = later(
  async () => (await import("../circuits/CircuitPanel")).CircuitPanel,
);
const GasPanel = later(async () => (await import("../gas/GasPanel")).GasPanel);
const HeatPanel = later(
  async () => (await import("../heat/HeatPanel")).HeatPanel,
);
const MatterPanel = later(
  async () => (await import("../matter/MatterPanel")).MatterPanel,
);
const MechanicsPanel = later(
  async () => (await import("./MechanicsPanel")).MechanicsPanel,
);
const VesselPanel = later(
  async () => (await import("../vessels/VesselPanel")).VesselPanel,
);
const WavePanel = later(
  async () => (await import("../waves/WavePanel")).WavePanel,
);

type Tab = keyof typeof ICONS;
const TABS = Object.keys(ICONS) as Tab[];
/** by what was already said of a thing */
const KEYS: readonly (readonly [key: string, tab: Tab])[] = [
  ...([
    ["optics", "light"],
    ["wave", "waves"],
    ["gas", "gas"],
    ["vessel", "gas"],
  ] as const),
  ...([
    ["circuit", "circuit"],
    ["heat", "heat"],
  ] as const),
  ...([
    ["animation", "itself"],
    ["behavior", "hands"],
  ] as const),
];
/** px, as in behaviors.scss */
const WIDTH = 360;

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

/** With the properties of what is selected, wherever the editor has them. */
const placeButtons = (container: HTMLElement, slot: HTMLElement) => {
  const isPhone = container.classList.contains("excalidraw--mobile");
  const column = container.querySelector(
    ".compact-shape-actions:not(.mobile-shape-actions)",
  );
  const host = isPhone
    ? container
    : column ??
      container.querySelector(
        ".App-menu__left .selected-shape-actions, .App-menu__left",
      );
  slot.classList.toggle("is-phone", isPhone);
  slot.classList.toggle("is-wide", !isPhone && !column);
  if (!host) {
    slot.remove();
  } else if (slot.parentElement !== host) {
    host.append(slot);
  }
};

/** It waits for something to be shown or chosen in the drawing. */
const isAsking = (slot: HTMLElement) => !!slot.querySelector("[data-asks]");

const BehaviorsOf = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const m = useBehaviorMessages();
  const slot = useHostSlot("mms-behavior-slot", place);
  const buttons = useHostSlot("mms-setup", placeButtons);
  const { title: matter } = useMatterMessages();
  const { title: physics } = usePhysicsMessages();
  const { container } = useExcalidrawContainer();
  const { activeTool, openDialog, viewModeEnabled, selectedElementIds } =
    useUIAppState();
  const moves = useAnimationMessages();
  const { light } = useLightMessages();
  const { waves } = useWaveMessages();
  const { circuit } = useCircuitMessages();
  const { gas } = useGasMessages();
  const { heat } = useHeatMessages();
  const { scene: name } = useSceneMessages();
  const [panel, setPanel] = useState<"matter" | "physics" | null>(null);
  const [tab, setTab] = useState<Tab>("mechanics");
  const [isWide, setWide] = useState(false);
  const isInScene = api
    .getSceneElements()
    .some((element) => selectedElementIds[element.id] && isPart(element));
  const make = async (id: string) => {
    const { makePlayable } = await import("../animation/makePlayable");
    if (makePlayable(api, id, name)) {
      setPanel(null);
    }
  };
  const using = isInteractTool(activeTool);
  const [steps, setSteps] = useState<{ done: number; all: number } | null>(
    null,
  );
  const stage = useRef<BehaviorStage | null>(null);
  // found once for each selection: it doesn't jump while one sets it up
  // it opens beside its button, and elsewhere only when it hides the thing
  const [high, setHigh] = useState(0);
  const { side, left, top, tall } = useMemo((): Spot => {
    if (!panel) {
      return { side: "left" };
    }
    const ids = Object.keys(selectedElementIds).filter(
      (id) => selectedElementIds[id],
    );
    const taken = container?.querySelector(".compact-shape-actions") ? 64 : 224;
    return spotOf(api, ids, taken, WIDTH, high);
  }, [api, container, panel, selectedElementIds, high]);
  useLayoutEffect(() => {
    const own = slot.querySelector(".mms-behaviors");
    if (!panel || !own) {
      return;
    }
    // what is in it is as high as it is, also where it has to be scrolled
    setHigh(own.scrollHeight);
    const watch = new ResizeObserver(() =>
      setHigh((before) => Math.max(before, own.scrollHeight)),
    );
    watch.observe(own);
    return () => watch.disconnect();
  }, [slot, panel, tab, selectedElementIds]);
  useClosing(!!panel, () => setPanel(null), {
    // it is for what is being drawn first, or for a dialog above
    isBusy: () => {
      const state = api.getAppState();
      return !!(
        state.newElement ||
        state.multiElement ||
        state.editingTextElement ||
        state.openDialog ||
        state.openPopup ||
        document.querySelector(".Modal")
      );
    },
  });
  const isForNothing =
    activeTool.type === "selection" &&
    !Object.values(selectedElementIds).some(Boolean);
  useEffect(() => {
    if (!panel || !isForNothing) {
      return;
    }
    // while a finger is down, another shape may still be chosen
    const timer = setInterval(() => {
      if (api.getAppState().cursorButton !== "down" && !isAsking(slot)) {
        setPanel(null);
      }
    }, 200);
    return () => clearInterval(timer);
  }, [api, panel, isForNothing, slot]);
  useEffect(() => (container ? showHints(container) : undefined), [container]);
  useEffect(() => {
    if (!container || !panel) {
      return;
    }
    // another menu opens where this one is
    const onDown = ({ target }: PointerEvent) => {
      const at = target as Element;
      if (
        !slot.contains(at) &&
        !buttons.contains(at) &&
        at.closest?.(
          ".compact-shape-actions, .main-menu-trigger, .mms-scene-bar, .App-toolbar, .App-toolbar__extra-tools-trigger, .mobile-toolbar",
        ) &&
        !(isAsking(slot) && at.closest(".App-toolbar, .mobile-toolbar"))
      ) {
        setPanel(null);
      }
    };
    container.addEventListener("pointerdown", onDown, true);
    return () => container.removeEventListener("pointerdown", onDown, true);
  }, [container, panel, slot, buttons]);

  useEffect(() => {
    if (!using || !container) {
      return;
    }
    let opened: BehaviorStage | null = null;
    const open = () => {
      if (!opened && hasBehaviors(api)) {
        opened = openBehaviors(api, container, m, (done, all) =>
          setSteps({ done, all }),
        );
        stage.current = opened;
      }
    };
    open();
    // somebody else may add the first while one is here
    const unwatch = api.onChange(open);
    return () => {
      unwatch();
      opened?.close();
      stage.current = null;
      setSteps(null);
    };
  }, [using, container, api, m]);

  const button = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
  ) => (
    <button type="button" title={label} aria-label={label} onClick={onClick}>
      {icon}
    </button>
  );
  if (openDialog) {
    return null;
  }
  if (using) {
    return steps
      ? createPortal(
          <div className="mms-physics mms-behaviors Island">
            <div>
              {button(m.again, startIcon, () => stage.current?.reset())}
              {steps.all > 0 && (
                <span role="status">{m.done(steps.done, steps.all)}</span>
              )}
            </div>
          </div>,
          slot,
        )
      : null;
  }
  if (viewModeEnabled) {
    return null;
  }
  const chosen = api
    .getSceneElements()
    .filter(({ id }) => selectedElementIds[id]);
  const open = (next: "matter" | "physics") => {
    if (panel !== next && next === "physics") {
      const found = KEYS.find(([key]) =>
        chosen.some(({ customData }) => customData?.[key]),
      );
      setTab(found?.[1] ?? "mechanics");
    }
    setWide(false);
    setPanel(panel === next ? null : next);
  };
  const opener = (
    what: "matter" | "physics",
    label: string,
    icon: React.ReactNode,
  ) => (
    <div className="compact-action-item">
      <button
        type="button"
        className={clsx("compact-action-button", panel === what && "active")}
        title={label}
        aria-label={label}
        aria-expanded={panel === what}
        onClick={() => open(what)}
      >
        {icon}
      </button>
    </div>
  );
  const names: Record<Tab, string> = {
    ...{ mechanics: moves.byForces, light, heat, waves, gas, circuit },
    ...{ itself: moves.byItself, hands: moves.byHand },
  };
  const onMake = isInScene ? undefined : make;
  return (
    <>
      {!!chosen.length &&
        createPortal(
          <>
            {opener("matter", matter, matterIcon)}
            {opener("physics", physics, physicsIcon)}
          </>,
          buttons,
        )}
      {panel &&
        createPortal(
          <div
            className={clsx(
              "mms-physics mms-behaviors Island",
              isWide && "is-wide",
            )}
            data-side={side}
            style={
              {
                "--mms-left": left && `${left}px`,
                "--mms-top": top && `${top}px`,
                "--mms-tall": tall && `${tall}px`,
              } as React.CSSProperties
            }
            role="dialog"
            aria-label={panel === "matter" ? matter : physics}
          >
            <div className="mms-behaviors__top">
              {panel === "matter" ? (
                <strong>{matter}</strong>
              ) : (
                <div role="tablist" aria-label={physics}>
                  {TABS.map((one) => (
                    <button
                      key={one}
                      type="button"
                      role="tab"
                      title={names[one]}
                      aria-label={names[one]}
                      aria-selected={tab === one}
                      onClick={() => setTab(one)}
                    >
                      {ICONS[one]}
                    </button>
                  ))}
                </div>
              )}
              {button(m.close, CloseIcon, () => setPanel(null))}
            </div>
            {panel === "physics" && <strong>{names[tab]}</strong>}
            {panel === "matter" ? (
              <MatterPanel api={api} onMake={onMake} onWide={setWide} />
            ) : tab === "mechanics" ? (
              <MechanicsPanel
                api={api}
                hint={chosen.length ? m.one : m.choose}
                onMake={onMake && { label: m.make, make: onMake }}
              />
            ) : tab === "hands" ? (
              <>
                <BehaviorPanel api={api} messages={m} />
                <div>
                  <span />
                  <button type="button" onClick={() => toggleInteractTool(api)}>
                    {playIcon}
                    {m.tryIt}
                  </button>
                </div>
              </>
            ) : (
              <>
                {tab === "light" ? (
                  <LightPanel api={api} />
                ) : tab === "gas" ? (
                  <VesselPanel api={api} onMake={onMake}>
                    <GasPanel api={api} onMake={onMake} />
                  </VesselPanel>
                ) : tab === "heat" ? (
                  <HeatPanel api={api} onMake={onMake} />
                ) : tab === "circuit" ? (
                  <CircuitPanel api={api} onMake={onMake} />
                ) : tab === "waves" ? (
                  <WavePanel api={api} onMake={onMake} />
                ) : (
                  <AnimationPanel
                    key={String(isInScene)}
                    api={api}
                    onMake={onMake}
                  />
                )}
                {!chosen.length && (
                  <div className="mms-physics__rules">
                    <span>{m.choose}</span>
                  </div>
                )}
              </>
            )}
          </div>,
          slot,
        )}
    </>
  );
};

export const Behaviors = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (excalidrawAPI ? <BehaviorsOf api={excalidrawAPI} /> : null);
