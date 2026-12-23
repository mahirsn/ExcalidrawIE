/**
 * Simulations: interactive HTML and SVG on the canvas, in a sandboxed frame.
 * Everything lives in this folder; the app only wires it in, so upstream
 * Excalidraw updates merge without touching it.
 */
import { lazy, Suspense } from "react";

import type {
  ExcalidrawImperativeAPI,
  ExcalidrawProps,
} from "@excalidraw/excalidraw/types";

import { atom, useAtom } from "../app-jotai";

import { InteractToolButton } from "./InteractToolButton";
import { insertSimulations } from "./insert";
import { isSimLink, simulationFromText } from "./model";
import { simMessages, useSimMessages } from "./messages";
import { useEraserGuard } from "./useEraserGuard";

// with all of its samples, which nobody needs before it is opened
const InsertSimulationDialog = lazy(() =>
  import("./InsertSimulationDialog").then((module) => ({
    default: module.InsertSimulationDialog,
  })),
);

export { renderSimulationEmbeddable } from "./SimulationFrame";
export { simMessages, useSimMessages } from "./messages";

export const simulationDialogOpenAtom = atom(false);

/** Simulation links are valid embeds; any other link keeps the default. */
export const validateSimulationEmbeddable = (link: string) =>
  isSimLink(link) ? true : undefined;

/** Simulation links are internal: never opened as a URL. */
export const isSimulationLink = isSimLink;

const HTML_DOCUMENT_RE =
  /^\s*(<!--[\s\S]*?-->\s*)*(<!doctype html|<html[\s>])/i;

/**
 * A whole HTML document pasted onto the canvas becomes a simulation
 * (returns false to stop the editor's own paste). Bare SVG keeps the
 * editor's behaviour.
 */
export const pasteSimulation = (
  api: ExcalidrawImperativeAPI | null,
  langCode: string,
  data: Parameters<Required<ExcalidrawProps>["onPaste"]>[0],
) => {
  const text = data.text;
  if (!api || !text || data.elements?.length || data.files) {
    return true;
  }
  if (!HTML_DOCUMENT_RE.test(text)) {
    return true;
  }
  const result = simulationFromText(text, simMessages(langCode).fallbackTitle);
  if (!result.ok) {
    return true;
  }
  insertSimulations(api, [result.data]);
  return false;
};

/** The module's own UI, rendered inside the editor. */
export const Simulations = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => {
  const [open, setOpen] = useAtom(simulationDialogOpenAtom);
  const { isTurkish } = useSimMessages();
  useEraserGuard(excalidrawAPI);
  if (!excalidrawAPI) {
    return null;
  }
  return (
    <>
      <InteractToolButton api={excalidrawAPI} />
      {open && (
        <Suspense fallback={null}>
          <InsertSimulationDialog
            onClose={() => setOpen(false)}
            onInsert={(sims) => {
              insertSimulations(excalidrawAPI, sims);
              setOpen(false);
            }}
            onInsertScene={(sample) => {
              setOpen(false);
              void import("../scenes/insertSample").then(({ insertSample }) =>
                insertSample(excalidrawAPI, sample, isTurkish),
              );
            }}
          />
        </Suspense>
      )}
    </>
  );
};
