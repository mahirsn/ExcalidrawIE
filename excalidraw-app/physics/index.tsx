/**
 * Physics in the drawing: things that are selected together can fall, roll,
 * swing and hit each other. The engine is loaded when it is first played.
 */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import {
  CloseIcon,
  frameToolIcon,
  UndoIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useHostSlot } from "../hostSlot";
import { canConvert, convertToScene } from "../scenes/convert";
import { useSceneMessages } from "../scenes/messages";
import { isPart } from "../scenes/model";
import { pauseIcon, playIcon } from "../simulations/icons";

import { arrowIcon, gravityIcon, trailIcon } from "./icons";
import { usePhysicsMessages } from "./messages";
import { readRules } from "./rules";
import { RulesPanel } from "./RulesPanel";
import { findScene } from "./scene";
import { openStage } from "./stage";

import "./physics.scss";

import type { Rules } from "./rules";
import type { Scene } from "./scene";
import type { Stage } from "./stage";

type Selection = Readonly<Record<string, boolean>>;

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

const PhysicsBar = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const m = usePhysicsMessages();
  const { make, makeHint, scene: name } = useSceneMessages();
  const slot = useHostSlot("mms-physics-slot", place);
  const { container } = useExcalidrawContainer();
  const { selectedElementIds, openDialog, viewModeEnabled } = useUIAppState();
  const [playing, setPlaying] = useState(true);
  /** what is on the stage, and what it was made of */
  const [open, setOpen] = useState<{ scene: Scene; from: Selection } | null>(
    null,
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [gravity, setGravity] = useState(false);
  const [shown, setShown] = useState({ trails: false, arrows: false });
  const stage = useRef<Stage | null>(null);
  const loading = useRef(false);
  const gone = useRef(false);

  // away with the editor
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      stage.current?.close();
    };
  }, []);

  const close = () => {
    stage.current?.close();
    stage.current = null;
    setOpen(null);
    setPicked(null);
    setGravity(false);
  };
  const start = async (scene: Scene, from: Selection) => {
    if (!container || loading.current) {
      return null;
    }
    loading.current = true;
    try {
      const { createMotion } = await import("./engine");
      const next = await openStage(api, container, scene, createMotion(scene), {
        onEnd: close,
        onPull: () => setPlaying(true),
        onPick: (id) => {
          setPicked(id);
          setGravity(false);
        },
      });
      if (gone.current) {
        next.close();
        return null;
      }
      stage.current = next;
      setOpen({ scene, from });
      return next;
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error(error);
      api.setToast({ message: m.failed, duration: 4000 });
      return null;
    } finally {
      loading.current = false;
    }
  };
  const begin = async (scene: Scene) => {
    if (await start(scene, { ...selectedElementIds })) {
      api.selection.clear();
      setPlaying(true);
      setPicked(null);
      setShown({ trails: false, arrows: false });
    }
  };

  /** Sets a rule, of one thing or of all that move, and begins again. */
  const change = async (id: string | null, rules: Rules) => {
    if (!open || loading.current) {
      return;
    }
    const ids =
      id === null ? open.scene.bodies.map(({ ids: [own] }) => own) : [id];
    const elements = api.getSceneElementsIncludingDeleted().map((element) =>
      ids.includes(element.id)
        ? newElementWith(element, {
            customData: {
              ...element.customData,
              physics: { ...readRules(element), ...rules },
            },
          })
        : element,
    );
    const scene = findScene(elements, open.from);
    if (!scene) {
      api.setToast({ message: m.nothingMoves, duration: 3000 });
      return;
    }
    stage.current?.close();
    stage.current = null;
    api.updateScene({
      elements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    const next = await start(scene, open.from);
    if (!next) {
      close();
      return;
    }
    next.setPlaying(playing);
    next.show("trails", shown.trails);
    next.show("arrows", shown.arrows);
    next.pick(id);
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
        {(picked || gravity) && !viewModeEnabled && (
          <RulesPanel
            scene={open.scene}
            id={gravity ? null : picked}
            messages={m}
            onChange={(rules) => change(gravity ? null : picked, rules)}
          />
        )}
        <div>
          {button(
            playing ? m.pause : m.play,
            playing ? pauseIcon : playIcon,
            () => {
              stage.current?.setPlaying(!playing);
              setPlaying(!playing);
            },
          )}
          {button(m.reset, UndoIcon, () => stage.current?.reset())}
          {!viewModeEnabled && (
            <button
              type="button"
              title={m.gravity}
              aria-label={m.gravity}
              aria-pressed={gravity}
              onClick={() => {
                stage.current?.pick(null);
                setPicked(null);
                setGravity(!gravity);
              }}
            >
              {gravityIcon}
            </button>
          )}
          {toggle("trails", trailIcon)}
          {toggle("arrows", arrowIcon)}
          <span>{m.hint}</span>
          {button(m.close, CloseIcon, close)}
        </div>
      </div>,
      slot,
    );
  }

  const chosen = Object.keys(selectedElementIds).filter(
    (id) => selectedElementIds[id],
  );
  if (
    openDialog ||
    !chosen.length ||
    // a recording that plays hides and shows ink of its own
    container?.querySelector(".mms-voice")
  ) {
    return null;
  }
  const elements = api.getSceneElements();
  // what is part of a simulation has its own bar
  const isOthers = elements.some(
    (element) => selectedElementIds[element.id] && isPart(element),
  );
  const scene =
    chosen.length > 1 && !isOthers
      ? findScene(elements, selectedElementIds)
      : null;
  const makes =
    !viewModeEnabled &&
    (scene || chosen.length === 1) &&
    canConvert(elements, selectedElementIds);
  return scene || makes
    ? createPortal(
        <div className="mms-physics Island">
          <div>
            {scene && (
              <button type="button" onClick={() => begin(scene)}>
                {playIcon}
                {m.start}
              </button>
            )}
            {makes && (
              <button
                type="button"
                title={makeHint}
                data-make-scene
                onClick={() => convertToScene(api, selectedElementIds, name)}
              >
                {frameToolIcon}
                {make}
              </button>
            )}
          </div>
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
