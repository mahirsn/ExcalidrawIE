/**
 * The button and the gestures of an S Pen that is away from the screen. The
 * Android app tells which was made (MainActivity); what each does can be
 * changed in Android's settings. The first choices are those of Samsung Notes.
 */
import { useEffect, useRef } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAtom, useAtomValue } from "../app-jotai";
import { hearPenRemote } from "../native";
import { pageTurner } from "../pages/state";
import {
  currentPen,
  isSamePen,
  PEN_TYPES,
  penStateAtom,
  toAppState,
} from "../pens/pens";

import type { Pen } from "../pens/pens";

/** what the editor does by these keys anyway */
const KEYS: Record<string, KeyboardEventInit> = {
  undo: { key: "z", code: "KeyZ" },
  redo: { key: "z", code: "KeyZ", shiftKey: true },
  zoomIn: { key: "=", code: "Equal" },
  zoomOut: { key: "-", code: "Minus" },
};

const PenRemoteOf = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const [state, setState] = useAtom(penStateAtom);
  const { turn } = useAtomValue(pageTurner);

  const takeNext = (by: 1 | -1) => {
    const pen = currentPen(state);
    // without favourites it goes through all the pens
    const pens: Pen[] = state.favorites.length
      ? state.favorites
      : PEN_TYPES.map((type) => ({ type, ...state.pens[type] }));
    const at = pens.findIndex((other) => isSamePen(other, pen));
    const drawing = api.getAppState().activeTool.type === "freedraw";
    const { type, ...style } =
      at < 0
        ? pens[0]
        : // the first press takes the pen up again
          pens[drawing ? (at + by + pens.length) % pens.length : at];
    setState({ current: type, pens: { ...state.pens, [type]: style } });
    if (drawing) {
      api.updateScene({ appState: toAppState(style) });
    } else {
      api.setActiveTool({ type: "freedraw" });
    }
  };

  const goPage = (by: 1 | -1) => {
    if (turn) {
      turn(by);
      return;
    }
    const { scrollY, height, zoom } = api.getAppState();
    api.updateScene({
      appState: { scrollY: scrollY - (by * height * 0.8) / zoom.value },
    });
  };

  const act = (action: string) => {
    const { activeTool, viewModeEnabled } = api.getAppState();
    if (action === "nextPage" || action === "previousPage") {
      goPage(action === "nextPage" ? 1 : -1);
    } else if (
      action === "zoomIn" ||
      action === "zoomOut" ||
      !viewModeEnabled
    ) {
      if (KEYS[action]) {
        document.dispatchEvent(
          new KeyboardEvent("keydown", {
            ...KEYS[action],
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
          }),
        );
      } else if (action === "nextPen" || action === "previousPen") {
        takeNext(action === "nextPen" ? 1 : -1);
      } else if (action === "eraser") {
        api.setActiveTool({
          type: activeTool.type === "eraser" ? "freedraw" : "eraser",
        });
      }
    }
  };
  const actRef = useRef(act);
  actRef.current = act;
  useEffect(() => hearPenRemote((action) => actRef.current(action)), []);
  return null;
};

export const PenRemote = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (excalidrawAPI ? <PenRemoteOf api={excalidrawAPI} /> : null);
