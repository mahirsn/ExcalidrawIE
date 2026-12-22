/**
 * Pens: types of pen for the draw tool, each with its own colour, width and
 * opacity, and favourites. They only set what the editor already has, so
 * strokes are ordinary Excalidraw ones, and the styles panel edits the pen
 * in hand.
 */
import { applyDarkModeFilter } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawFreeDrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAtom } from "../app-jotai";
import { useHostSlot } from "../hostSlot";

import { PEN_ICONS, starIcon } from "./icons";
import { usePenMessages } from "./messages";
import {
  currentPen,
  isSamePen,
  isSameStyle,
  PEN_TYPES,
  penStateAtom,
  strokeProps,
  styleOf,
  toAppState,
} from "./pens";

import "./pens.scss";

import type { Pen } from "./pens";

/** Above the toolbar on phones, below it elsewhere. */
const placeByToolbar = (container: HTMLElement, slot: HTMLElement) => {
  const bottomBar = container.querySelector(".App-bottom-bar");
  if (bottomBar) {
    if (bottomBar.firstChild !== slot) {
      bottomBar.prepend(slot);
    }
    return;
  }
  const top = container.querySelector(".exc-region-top-center");
  if (top && top.lastChild !== slot) {
    top.append(slot);
  }
};

const PenBar = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const slot = useHostSlot("mms-pens-slot", placeByToolbar);
  const m = usePenMessages();
  const appState = useUIAppState();
  const [state, setState] = useAtom(penStateAtom);
  const pen = currentPen(state);
  const drawing = appState.activeTool.type === "freedraw";

  const editorStyle = styleOf(appState);
  const { penDetected } = appState;
  const before = useRef({ drawing: false, penDetected });
  useEffect(() => {
    const was = before.current;
    before.current = { drawing, penDetected };
    if (drawing && !was.drawing) {
      // `others` is still there when the app was closed with a pen in hand
      setState({ others: state.others ?? editorStyle });
      api.updateScene({ appState: toAppState(pen) });
    } else if (!drawing && was.drawing) {
      if (state.others) {
        api.updateScene({ appState: toAppState(state.others) });
      }
      setState({ others: null });
    } else if (drawing && !isSameStyle(editorStyle, pen)) {
      if (penDetected !== was.penDetected) {
        // the editor turns pressure on for the first pen it meets
        api.updateScene({ appState: toAppState(pen) });
      } else {
        setState({ pens: { ...state.pens, [pen.type]: editorStyle } });
      }
    }
  });

  const penRef = useRef(pen);
  penRef.current = pen;
  useEffect(
    () =>
      api.onPointerDown((tool) => {
        if (tool.type !== "freedraw") {
          return;
        }
        const stroke = api
          .getSceneElements()
          .findLast(
            (el): el is typeof el & ExcalidrawFreeDrawElement =>
              el.type === "freedraw",
          );
        // a stroke that has just begun, not one from before (e.g. panning)
        if (stroke?.points.length === 1) {
          api.mutateElement(stroke, strokeProps(penRef.current, stroke));
        }
      }),
    [api],
  );

  if (!drawing || appState.viewModeEnabled || appState.zenModeEnabled) {
    return null;
  }

  const take = ({ type, ...style }: Pen) => {
    setState({ current: type, pens: { ...state.pens, [type]: style } });
    api.updateScene({ appState: toAppState(style) });
  };

  const isFavorite = state.favorites.some((other) => isSamePen(other, pen));
  const colorOf = (color: string) =>
    appState.theme === "dark" ? applyDarkModeFilter(color) : color;

  return createPortal(
    <div className="mms-pens Island" role="toolbar" aria-label={m.pens}>
      {PEN_TYPES.map((type) => (
        <button
          key={type}
          type="button"
          title={m[type]}
          aria-label={m[type]}
          aria-pressed={type === pen.type}
          onClick={() => take({ type, ...state.pens[type] })}
        >
          {PEN_ICONS[type]}
          <i style={{ background: colorOf(state.pens[type].color) }} />
        </button>
      ))}
      <button
        type="button"
        className="mms-pens__star"
        title={isFavorite ? m.removeFavorite : m.addFavorite}
        aria-label={isFavorite ? m.removeFavorite : m.addFavorite}
        aria-pressed={isFavorite}
        onClick={() =>
          setState({
            favorites: isFavorite
              ? state.favorites.filter((other) => !isSamePen(other, pen))
              : [...state.favorites, pen],
          })
        }
      >
        {starIcon}
      </button>
      {state.favorites.length > 0 && (
        <div className="mms-pens__favorites">
          {state.favorites.map((favorite) => (
            <button
              key={Object.values(favorite).join()}
              type="button"
              title={m.favorite(m[favorite.type])}
              aria-label={m.favorite(m[favorite.type])}
              aria-pressed={isSamePen(favorite, pen)}
              onClick={() => take(favorite)}
            >
              {PEN_ICONS[favorite.type]}
              <i
                className={`is-${favorite.width}`}
                style={{
                  background: colorOf(favorite.color),
                  opacity: favorite.opacity / 100,
                }}
              />
            </button>
          ))}
        </div>
      )}
    </div>,
    slot,
  );
};

export const Pens = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (excalidrawAPI ? <PenBar api={excalidrawAPI} /> : null);
