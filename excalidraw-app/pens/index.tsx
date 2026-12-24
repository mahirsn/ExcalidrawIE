/**
 * Pens: types of pen for the draw tool, each with its own colour, width and
 * opacity, and favourites. They only set what the editor already has, so
 * strokes are ordinary Excalidraw ones, and the styles panel edits the pen
 * in hand.
 */
import { applyDarkModeFilter } from "@excalidraw/excalidraw";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawFreeDrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAtom } from "../app-jotai";
import { useHostSlot } from "../hostSlot";
import { textLineAt } from "../pages/pageLetters";

import { keepAllPlaces } from "./allPlaces";
import { dashLater } from "./dashes";
import { EditPens } from "./EditPens";
import { eyeIcon, fitIcon, PEN_ICONS, starIcon, straightIcon } from "./icons";
import { LaserBar, LaserLook } from "./laser";
import { useMakeRoom } from "./makeRoom";
import { usePenMessages } from "./messages";
import { keepToPointer } from "./ownPointer";
import {
  currentPen,
  editingPensAtom,
  fixStyle,
  isSamePen,
  isSameStyle,
  mediumOf,
  penStateAtom,
  strokeProps,
  strokeWidthOf,
  styleOf,
  toAppState,
} from "./pens";
import { SelectionMenu } from "./SelectionMenu";
import { keepStraight } from "./straight";
import { toggleAllTapes, useTapeTaps } from "./tape";
import { useWidthSlider } from "./widthSlider";

import "./slimPanel";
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
  const [editing, setEditing] = useAtom(editingPensAtom);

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
        const { scale, dash } = state.pens[pen.type];
        const style = fixStyle(pen.type, editorStyle);
        setState({
          pens: { ...state.pens, [pen.type]: { ...style, scale, dash } },
        });
        if (style !== editorStyle) {
          api.updateScene({ appState: toAppState(style) });
        }
      }
    }
  });

  const wasDrawing = useRef(false);
  useEffect(() => {
    if (editing && !drawing) {
      if (wasDrawing.current) {
        setEditing(false);
      } else {
        // the menu asks for it with any tool in hand
        api.setActiveTool({ type: "freedraw" });
      }
    }
    wasDrawing.current = drawing;
  }, [api, drawing, editing, setEditing]);

  const { container } = useExcalidrawContainer();
  const containerRef = useRef(container);
  containerRef.current = container;
  const penRef = useRef(pen);
  penRef.current = pen;
  const isStraight = state.straight.includes(pen.type);
  const isTapePen = pen.type === "tape";
  const [sizing, setSizing] = useState(false);
  // it goes with a tap anywhere else, and that does what it does
  useEffect(() => {
    if (!sizing) {
      return;
    }
    const onDown = ({ target }: PointerEvent) => {
      if (!(target as Element).closest?.(".mms-pens")) {
        setSizing(false);
      }
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [sizing]);
  const straightRef = useRef(isStraight);
  straightRef.current = isStraight || isTapePen;
  const fitRef = useRef(false);
  fitRef.current = state.fit && pen.type === "highlighter";
  const isMarking = drawing && pen.type === "highlighter";
  useEffect(() => {
    container?.classList.toggle("mms-marking", isMarking);
    return () => container?.classList.remove("mms-marking");
  }, [container, isMarking]);
  useTapeTaps(api);
  useMakeRoom(api);
  useEffect(
    () =>
      api.onPointerDown((tool, _, event) => {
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
          if (event.pointerType === "pen") {
            keepToPointer(event.pointerId);
          }
          const straight = straightRef.current;
          let end: number | null = null;
          if (straight) {
            // smoothing holds the ink back: with two points, half the way
            api.mutateElement(stroke, {
              strokeOptions: {
                variability: penRef.current.variability,
                streamline: 0,
              },
            });
            keepStraight(api, stroke.id, event.pointerId, () => end);
          } else if (event.pointerType !== "mouse") {
            keepAllPlaces(api, stroke, event.pointerId);
          }
          if (penRef.current.dash) {
            dashLater(
              api,
              stroke.id,
              penRef.current.dash,
              containerRef.current,
              event.pointerId,
            );
          }
          if (fitRef.current) {
            void textLineAt(api.getSceneElements(), stroke.x, stroke.y).then(
              (line) => {
                if (line && !api.isDestroyed) {
                  const radius = line.height / 2;
                  end = straight ? radius : null;
                  api.mutateElement(stroke, {
                    // the ink is 2.8 times as wide (see shapes/ink.ts)
                    strokeWidth: line.height / 2.8,
                    ...(straight && { x: stroke.x + radius, y: line.middle }),
                  });
                }
              },
            );
          }
        }
      }),
    [api],
  );

  const take = ({ type, ...others }: Pen) => {
    const style = fixStyle(type, others);
    setState({ current: type, pens: { ...state.pens, [type]: style } });
    api.updateScene({ appState: toAppState(style) });
  };

  useWidthSlider(api, drawing ? pen : null, (scale) =>
    take({ ...pen, width: "medium", scale }),
  );

  if (appState.viewModeEnabled || appState.zenModeEnabled) {
    return null;
  }
  if (appState.activeTool.type === "laser") {
    return createPortal(<LaserBar />, slot);
  }
  if (!drawing) {
    return null;
  }

  const isFavorite = state.favorites.some((other) => isSamePen(other, pen));
  const colorOf = (color: string) =>
    appState.theme === "dark" ? applyDarkModeFilter(color) : color;

  return createPortal(
    <div className="mms-pens Island" role="toolbar" aria-label={m.pens}>
      {/* the one in hand may be a favorite that isn't in the bar */}
      {[
        ...state.order,
        ...(state.order.includes(pen.type) ? [] : [pen.type]),
      ].map((type) => (
        <button
          key={type}
          type="button"
          title={m[type]}
          aria-label={m[type]}
          aria-pressed={type === pen.type}
          onClick={() => {
            // the pen in hand, tapped again, shows its size
            setSizing(type === pen.type && !sizing);
            take({ type, ...state.pens[type] });
          }}
        >
          {PEN_ICONS[type]}
          <i style={{ background: colorOf(state.pens[type].color) }} />
        </button>
      ))}
      {isTapePen ? (
        <button
          type="button"
          className="mms-pens__option"
          title={m.allTapes}
          aria-label={m.allTapes}
          onClick={() => toggleAllTapes(api)}
        >
          {eyeIcon}
        </button>
      ) : (
        <button
          type="button"
          className="mms-pens__option"
          title={m.straight}
          aria-label={m.straight}
          aria-pressed={isStraight}
          onClick={() =>
            setState({
              straight: isStraight
                ? state.straight.filter((type) => type !== pen.type)
                : [...state.straight, pen.type],
            })
          }
        >
          {straightIcon}
        </button>
      )}
      {pen.type === "highlighter" && (
        <button
          type="button"
          className="mms-pens__option"
          title={m.fit}
          aria-label={m.fit}
          aria-pressed={state.fit}
          onClick={() => setState({ fit: !state.fit })}
        >
          {fitIcon}
        </button>
      )}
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
      {editing && (
        <EditPens
          order={state.order}
          onChange={(order) => setState({ order })}
          onClose={() => setEditing(false)}
        />
      )}
      {sizing && !editing && (
        <div className="mms-pens__size Island">
          {pen.type !== "tape" && (
            <div role="group">
              {([null, "dash", "dot"] as const).map((dash) => (
                <button
                  key={dash}
                  type="button"
                  aria-pressed={(pen.dash ?? null) === dash}
                  title={m[dash ?? "solid"]}
                  aria-label={m[dash ?? "solid"]}
                  onClick={() =>
                    setState({
                      pens: {
                        ...state.pens,
                        [pen.type]: { ...state.pens[pen.type], dash },
                      },
                    })
                  }
                >
                  <svg viewBox="0 0 48 8" aria-hidden="true">
                    <path
                      d="M4 4h40"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={
                        dash === "dash"
                          ? "7 8"
                          : dash === "dot"
                          ? "0.1 7"
                          : undefined
                      }
                    />
                  </svg>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="mms-pens__arrange"
            onClick={() => {
              setSizing(false);
              setEditing(true);
            }}
          >
            {m.edit}
          </button>
        </div>
      )}
      {state.favorites.length > 0 && (
        <div
          className="mms-pens__favorites"
          role="group"
          aria-label={m.favorites}
        >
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
                style={{
                  background: colorOf(favorite.color),
                  opacity: favorite.opacity / 100,
                  height: lineHeight(favorite),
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

/** From 1.5 px for the thinnest to 6 px for the thickest of a pen. */
const lineHeight = (pen: Pen) =>
  3 * Math.sqrt(strokeWidthOf(pen) / mediumOf(pen.type));

export const Pens = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) =>
  excalidrawAPI ? (
    <>
      <PenBar api={excalidrawAPI} />
      <LaserLook />
      <SelectionMenu api={excalidrawAPI} />
    </>
  ) : null;
