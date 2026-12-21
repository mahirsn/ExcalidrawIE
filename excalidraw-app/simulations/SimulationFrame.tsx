import { useExcalidrawAPI } from "@excalidraw/excalidraw";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import type { NonDeleted } from "@excalidraw/element/types";
import type { AppState, ExcalidrawProps } from "@excalidraw/excalidraw/types";

import { useSimMessages } from "./messages";
import { isSimulationElement } from "./model";
import {
  buildSimSrcDoc,
  SIM_ALLOW,
  SIM_PAUSE_MESSAGE,
  SIM_SANDBOX,
  svgToHtml,
} from "./srcdoc";

import "./simulations.scss";

import type { SimulationData, SimulationElement } from "./model";

// the document is rebuilt only when the simulation's data object changes
const srcDocs = new WeakMap<SimulationData, string>();

const srcDocOf = (data: SimulationData) => {
  let doc = srcDocs.get(data);
  if (doc === undefined) {
    doc = buildSimSrcDoc(
      data.format === "svg" ? svgToHtml(data.source) : data.source,
    );
    srcDocs.set(data, doc);
  }
  return doc;
};

/** Tools that don't draw: simulations run and offer their button. */
const POINTING_TOOLS = ["selection", "lasso", "hand", "laser"];

const SimulationFrame = ({
  element,
  appState,
}: {
  element: NonDeleted<SimulationElement>;
  appState: AppState;
}) => {
  const api = useExcalidrawAPI();
  const { container } = useExcalidrawContainer();
  const m = useSimMessages();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const data = element.customData.simulation;
  const active =
    appState.activeEmbeddable?.state === "active" &&
    appState.activeEmbeddable.element.id === element.id;
  const pointing = POINTING_TOOLS.includes(appState.activeTool.type);
  // drawing gets the whole device: simulations hold their last frame
  const paused = !pointing;

  const sendPaused = () =>
    // the frame's origin is opaque, so there is no target origin to name
    frameRef.current?.contentWindow?.postMessage(
      { type: SIM_PAUSE_MESSAGE, paused },
      "*",
    );
  useEffect(sendPaused, [paused]);

  const setActive = (next: boolean) =>
    api?.updateScene({
      appState: {
        activeEmbeddable: next ? { element, state: "active" } : null,
      },
    });

  // pressing anywhere else ends the interaction
  useEffect(() => {
    if (!active || !api) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!buttonRef.current?.contains(event.target as Node)) {
        api.updateScene({ appState: { activeEmbeddable: null } });
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [active, api]);

  const zoom = appState.zoom.value;
  const left = (element.x + appState.scrollX) * zoom;
  const top = (element.y + appState.scrollY) * zoom;
  const onScreen =
    left < appState.width &&
    top < appState.height &&
    left + element.width * zoom > 0 &&
    top + element.height * zoom > 0;

  return (
    <>
      <iframe
        ref={frameRef}
        className={`excalidraw__embeddable mms-simulation${
          active ? " is-active" : ""
        }`}
        title={data.title}
        srcDoc={srcDocOf(data)}
        sandbox={SIM_SANDBOX}
        allow={SIM_ALLOW}
        referrerPolicy="no-referrer"
        onLoad={sendPaused}
      />
      {container &&
        onScreen &&
        pointing &&
        createPortal(
          <button
            ref={buttonRef}
            type="button"
            className="mms-sim-button"
            aria-pressed={active}
            // above the simulation, kept on screen and off the top toolbar
            style={{
              left: Math.max(8, Math.min(left, appState.width - 110)),
              top: Math.max(72, top - 44),
            }}
            onClick={() => setActive(!active)}
          >
            {active ? m.done : m.interact}
          </button>,
          container,
        )}
    </>
  );
};

/**
 * Simulations render in a sandboxed frame of their own instead of the
 * editor's embed frame (which allows same-origin content, popups and forms).
 * Other embeds fall through to the editor (null).
 */
export const renderSimulationEmbeddable: Required<ExcalidrawProps>["renderEmbeddable"] =
  (element, appState) =>
    isSimulationElement(element) ? (
      <SimulationFrame element={element} appState={appState} />
    ) : null;
