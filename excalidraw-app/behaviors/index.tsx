/**
 * Drawings that can be used: things that are dragged to their places, buttons
 * that show others, steps. They come alive in the interaction mode, and are
 * set up in a panel that the menu opens.
 */
import { getCommonBounds } from "@excalidraw/excalidraw";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import {
  adjustmentsIcon,
  CloseIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { MainMenu } from "@excalidraw/excalidraw/index";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAnimationMessages } from "../animation/messages";
import { atom, useAtom, useSetAtom } from "../app-jotai";
import { useHostSlot } from "../hostSlot";
import { later } from "../later";
import { useLightMessages } from "../optics/messages";
import { useCircuitMessages } from "../circuits/messages";
import { useGasMessages } from "../gas/messages";
import { useHeatMessages } from "../heat/messages";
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

import { BehaviorPanel } from "./BehaviorPanel";
import { useBehaviorMessages } from "./messages";
import { hasBehaviors, openBehaviors } from "./stage";

import { sideFor } from "./beside";

import "./behaviors.scss";

import type { BehaviorStage } from "./stage";

const AnimationPanel = later(
  async () => (await import("../animation/AnimationPanel")).AnimationPanel,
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
const WavePanel = later(
  async () => (await import("../waves/WavePanel")).WavePanel,
);

const panelOpenAtom = atom(false);

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

export const BehaviorMenuItem = () => {
  const open = useSetAtom(panelOpenAtom);
  const m = useBehaviorMessages();
  return (
    <MainMenu.Item icon={adjustmentsIcon} onSelect={() => open(true)}>
      {m.title}
    </MainMenu.Item>
  );
};

const BehaviorsOf = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const m = useBehaviorMessages();
  const slot = useHostSlot("mms-behavior-slot", place);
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
  /** what is set up: what hands do with it, or what it does by itself */
  const [tab, setTab] = useState<
    "hands" | "itself" | "light" | "waves" | "circuit" | "gas" | "heat"
  >("hands");
  const isInScene = api
    .getSceneElements()
    .some((element) => selectedElementIds[element.id] && isPart(element));
  const make = async (id: string) => {
    const { makePlayable } = await import("../animation/makePlayable");
    makePlayable(api, id, name);
    setPanel(false);
  };
  const using = isInteractTool(activeTool);
  const [panel, setPanel] = useAtom(panelOpenAtom);
  const [steps, setSteps] = useState<{ done: number; all: number } | null>(
    null,
  );
  const stage = useRef<BehaviorStage | null>(null);
  // found once for each selection: it doesn't jump while one sets it up
  const side = useMemo(() => {
    const chosen = api
      .getSceneElements()
      .filter(({ id }) => selectedElementIds[id]);
    if (!panel || !chosen.length) {
      return "bottom";
    }
    const { scrollX, scrollY, zoom, width, height } = api.getAppState();
    const [left, top, right, bottom] = getCommonBounds(chosen);
    return sideFor(
      [
        (left + scrollX) * zoom.value,
        (top + scrollY) * zoom.value,
        (right + scrollX) * zoom.value,
        (bottom + scrollY) * zoom.value,
      ],
      { width, height },
      container?.querySelector(".compact-shape-actions") ? 80 : 224,
    );
  }, [api, container, panel, selectedElementIds]);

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
  return panel && !viewModeEnabled
    ? createPortal(
        <div
          className="mms-physics mms-behaviors Island"
          data-side={side}
          role="dialog"
          aria-label={m.title}
        >
          <div className="mms-behaviors__top">
            <div role="tablist" aria-label={m.title}>
              {(
                [
                  ["hands", moves.byHand],
                  ["itself", moves.byItself],
                  ["light", light],
                  ["waves", waves],
                  ["circuit", circuit],
                  ["gas", gas],
                  ["heat", heat],
                ] as const
              ).map(([name, label]) => (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={tab === name}
                  onClick={() => setTab(name)}
                >
                  {label}
                </button>
              ))}
            </div>
            {button(m.close, CloseIcon, () => setPanel(false))}
          </div>
          {tab !== "hands" ? (
            <>
              {tab === "light" ? (
                <LightPanel api={api} />
              ) : tab === "gas" ? (
                <GasPanel api={api} onMake={isInScene ? undefined : make} />
              ) : tab === "heat" ? (
                <HeatPanel api={api} onMake={isInScene ? undefined : make} />
              ) : tab === "circuit" ? (
                <CircuitPanel api={api} onMake={isInScene ? undefined : make} />
              ) : tab === "waves" ? (
                <WavePanel api={api} onMake={isInScene ? undefined : make} />
              ) : (
                <AnimationPanel
                  key={String(isInScene)}
                  api={api}
                  onMake={isInScene ? undefined : make}
                />
              )}
              {!Object.keys(selectedElementIds).length && (
                <div className="mms-physics__rules">
                  <span>{m.choose}</span>
                </div>
              )}
            </>
          ) : (
            <BehaviorPanel api={api} messages={m} />
          )}
          {tab === "hands" && (
            <div>
              <span />
              <button type="button" onClick={() => toggleInteractTool(api)}>
                {playIcon}
                {m.tryIt}
              </button>
            </div>
          )}
        </div>,
        slot,
      )
    : null;
};

export const Behaviors = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (excalidrawAPI ? <BehaviorsOf api={excalidrawAPI} /> : null);
