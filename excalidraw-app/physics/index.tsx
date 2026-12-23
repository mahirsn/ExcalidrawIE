/**
 * Physics in the drawing: things that are selected together can fall, roll,
 * swing and hit each other. The engine is loaded when it is first played.
 */
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { CloseIcon, UndoIcon } from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useHostSlot } from "../hostSlot";
import { pauseIcon, playIcon } from "../simulations/icons";

import { arrowIcon, trailIcon } from "./icons";
import { usePhysicsMessages } from "./messages";
import { findScene } from "./scene";
import { openStage } from "./stage";

import "./physics.scss";

import type { Scene } from "./scene";
import type { Stage } from "./stage";

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

const PhysicsBar = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const m = usePhysicsMessages();
  const slot = useHostSlot("mms-physics-slot", place);
  const { container } = useExcalidrawContainer();
  const { selectedElementIds, openDialog } = useUIAppState();
  const [playing, setPlaying] = useState(true);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState({ trails: false, arrows: false });
  const stage = useRef<Stage | null>(null);
  const loading = useRef(false);

  // away with the editor
  useEffect(() => () => stage.current?.close(), []);

  const close = () => {
    stage.current?.close();
    stage.current = null;
    setOpen(false);
  };
  const start = async (scene: Scene) => {
    if (!container || loading.current) {
      return;
    }
    loading.current = true;
    try {
      const { createMotion } = await import("./engine");
      stage.current = await openStage(api, container, createMotion(scene), {
        onEnd: () => {
          stage.current = null;
          setOpen(false);
        },
        onPull: () => setPlaying(true),
      });
      api.selection.clear();
      setPlaying(true);
      setShown({ trails: false, arrows: false });
      setOpen(true);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error(error);
      api.setToast({ message: m.failed, duration: 4000 });
    } finally {
      loading.current = false;
    }
  };

  const button = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
  ) => (
    <button type="button" title={label} aria-label={label} onClick={onClick}>
      {icon}
    </button>
  );

  const toggle = (what: keyof typeof shown, icon: React.ReactNode) => (
    <button
      type="button"
      title={m[what]}
      aria-label={m[what]}
      aria-pressed={shown[what]}
      onClick={() => {
        stage.current?.show(what, !shown[what]);
        setShown({ ...shown, [what]: !shown[what] });
      }}
    >
      {icon}
    </button>
  );

  if (open) {
    return createPortal(
      <div className="mms-physics Island" role="toolbar" aria-label={m.title}>
        {button(
          playing ? m.pause : m.play,
          playing ? pauseIcon : playIcon,
          () => {
            stage.current?.setPlaying(!playing);
            setPlaying(!playing);
          },
        )}
        {button(m.reset, UndoIcon, () => stage.current?.reset())}
        {toggle("trails", trailIcon)}
        {toggle("arrows", arrowIcon)}
        <span>{m.hint}</span>
        {button(m.close, CloseIcon, close)}
      </div>,
      slot,
    );
  }

  const scene =
    !openDialog &&
    Object.keys(selectedElementIds).length > 1 &&
    // a recording that plays hides and shows ink of its own
    !container?.querySelector(".mms-voice")
      ? findScene(api.getSceneElements(), selectedElementIds)
      : null;
  return scene
    ? createPortal(
        <div className="mms-physics Island">
          <button type="button" onClick={() => start(scene)}>
            {playIcon}
            {m.start}
          </button>
        </div>,
        slot,
      )
    : null;
};

export const Physics = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (excalidrawAPI ? <PhysicsBar api={excalidrawAPI} /> : null);
