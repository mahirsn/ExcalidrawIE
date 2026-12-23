/**
 * Two erasers: Excalidraw's own, for whole strokes and shapes, and one that
 * takes only the ink it touches. The pen's button uses the one chosen last.
 */
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAtom } from "../app-jotai";
import { useHostSlot } from "../hostSlot";
import { PEN_ICONS } from "../pens/icons";
import "../pens/pens.scss";

import { handleEraser } from "./erase";
import { useEraserMessages } from "./messages";
import { ERASER_KINDS, ERASER_SIZES, eraserStateAtom } from "./state";

import "./eraser.scss";

import type { EraserKind, EraserSize } from "./state";

/** Beside the pens: the two are never shown together. */
const placeByToolbar = (container: HTMLElement, slot: HTMLElement) => {
  const bottomBar = container.querySelector(".App-bottom-bar");
  const place = bottomBar ?? container.querySelector(".exc-region-top-center");
  if (place && slot.parentElement !== place) {
    if (bottomBar) {
      place.prepend(slot);
    } else {
      place.append(slot);
    }
  }
};

const icon = (children: React.ReactNode) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

const KIND_ICONS: Record<EraserKind, React.ReactNode> = {
  whole: icon(
    <>
      <path d="M3 17c4-9 7 3 11-6 2-4 4-5 7-4" strokeDasharray="1.5 3" />
      <path d="m15 15 5 5m0-5-5 5" />
    </>,
  ),
  part: icon(
    <>
      <path d="M2 14c2-4 3-5 5-4" />
      <path d="M17 12c2 1 3-1 5-5" />
      <circle cx="12" cy="12" r="4" />
    </>,
  ),
};

const DOTS: Record<EraserSize, number> = { small: 3, medium: 5.5, large: 8.5 };

const EraserBar = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const slot = useHostSlot("mms-pens-slot", placeByToolbar);
  const m = useEraserMessages();
  const { activeTool, viewModeEnabled, zenModeEnabled } = useUIAppState();
  const [state, setState] = useAtom(eraserStateAtom);

  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => handleEraser(api, () => stateRef.current), [api]);

  if (activeTool.type !== "eraser" || viewModeEnabled || zenModeEnabled) {
    return null;
  }
  return createPortal(
    <div
      className="mms-pens mms-eraser Island"
      role="toolbar"
      aria-label={m.eraser}
    >
      {ERASER_KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          title={m[kind]}
          aria-label={m[kind]}
          aria-pressed={kind === state.kind}
          onClick={() => setState({ kind })}
        >
          {KIND_ICONS[kind]}
        </button>
      ))}
      <button
        type="button"
        title={m.highlighterOnly}
        aria-label={m.highlighterOnly}
        aria-pressed={state.highlighterOnly}
        onClick={() => setState({ highlighterOnly: !state.highlighterOnly })}
      >
        {PEN_ICONS.highlighter}
      </button>
      {state.kind === "part" && (
        <div className="mms-pens__favorites">
          {(Object.keys(ERASER_SIZES) as EraserSize[]).map((size) => (
            <button
              key={size}
              type="button"
              title={m[size]}
              aria-label={m[size]}
              aria-pressed={size === state.size}
              onClick={() => setState({ size })}
            >
              {icon(<circle cx="12" cy="12" r={DOTS[size]} />)}
            </button>
          ))}
        </div>
      )}
    </div>,
    slot,
  );
};

export const Eraser = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (excalidrawAPI ? <EraserBar api={excalidrawAPI} /> : null);
