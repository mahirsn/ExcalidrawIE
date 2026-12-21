import {
  CaptureUpdateAction,
  newElementWith,
  useExcalidrawAPI,
} from "@excalidraw/excalidraw";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import type { NonDeleted } from "@excalidraw/element/types";
import type { AppState, ExcalidrawProps } from "@excalidraw/excalidraw/types";

import { pauseIcon, playIcon } from "./icons";
import { isInteractTool, toggleInteractTool } from "./interactTool";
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

/** Tools that don't draw. With the others, only Stop/Start is in the way. */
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

  const data = element.customData.simulation;
  const paused = element.customData.paused === true;
  const interacting =
    isInteractTool(appState.activeTool) || appState.viewModeEnabled;
  const drawing =
    !interacting && !POINTING_TOOLS.includes(appState.activeTool.type);

  const sendPaused = () =>
    // the frame's origin is opaque, so there is no target origin to name
    frameRef.current?.contentWindow?.postMessage(
      { type: SIM_PAUSE_MESSAGE, paused },
      "*",
    );
  useEffect(sendPaused, [paused]);

  const setPaused = (next: boolean) =>
    api?.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((el) =>
        el.id === element.id
          ? newElementWith(el, {
              customData: { ...el.customData, paused: next },
            })
          : el,
      ),
      captureUpdate: CaptureUpdateAction.NEVER,
    });

  // tapping the middle of a selected embed is the editor's own way in
  const tapped =
    appState.activeEmbeddable?.state === "active" &&
    appState.activeEmbeddable.element.id === element.id;
  useEffect(() => {
    if (api && tapped && !interacting) {
      toggleInteractTool(api);
    }
  }, [api, tapped, interacting]);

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
          interacting ? " is-active" : ""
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
        createPortal(
          <div
            className="mms-sim-bar"
            // above the simulation, kept on screen and off the top toolbar
            style={{
              left: Math.max(8, Math.min(left, appState.width - 150)),
              top: Math.max(72, top - 44),
            }}
          >
            {!drawing && !appState.viewModeEnabled && (
              <button
                type="button"
                aria-pressed={interacting}
                onClick={() => api && toggleInteractTool(api)}
              >
                {interacting ? m.done : m.interact}
              </button>
            )}
            <button
              type="button"
              className="mms-sim-bar__play"
              title={paused ? m.play : m.pause}
              aria-label={paused ? m.play : m.pause}
              onClick={() => setPaused(!paused)}
            >
              {paused ? playIcon : pauseIcon}
            </button>
          </div>,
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
