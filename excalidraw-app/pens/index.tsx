/**
 * Pens: types of pen for the draw tool, each with its own colour, width and
 * opacity, and favourites. They only set what the editor already has, so
 * strokes are ordinary Excalidraw ones, and the styles panel edits the pen
 * in hand.
 */
import {
  applyDarkModeFilter,
  useEditorInterface,
} from "@excalidraw/excalidraw";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { adjustmentsIcon } from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { MainMenu } from "@excalidraw/excalidraw/index";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawFreeDrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAtom, useSetAtom } from "../app-jotai";
import { useHostSlot } from "../hostSlot";
import { textLineAt } from "../pages/pageLetters";

import { keepAllPlaces } from "./allPlaces";
import { dashLater } from "./dashes";
import { EditPens } from "./EditPens";
import { eyeIcon, fitIcon, PEN_ICONS, starIcon, straightIcon } from "./icons";
import { LaserBar, LaserLook } from "./laser";
import { useMakeRoom } from "./makeRoom";
import { usePenMessages } from "./messages";
import {
  currentPen,
  editingPensAtom,
  isSamePen,
  isSameStyle,
  penStateAtom,
  quickColors,
  SCALE_STEPS,
  scaleOf,
  stepOf,
  strokeProps,
  strokeWidthOf,
  styleOf,
  toAppState,
} from "./pens";
import { SelectionMenu } from "./SelectionMenu";
import { keepStraight } from "./straight";
import { toggleAllTapes, useTapeTaps } from "./tape";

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
        setState({
          pens: { ...state.pens, [pen.type]: { ...editorStyle, scale, dash } },
        });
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
  const straightRef = useRef(isStraight);
  straightRef.current = isStraight || isTapePen;
  const fitRef = useRef(false);
  fitRef.current = state.fit && pen.type === "highlighter";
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
            keepStraight(api, stroke.id, () => end);
          } else {
            keepAllPlaces(api, stroke, event.pointerId);
          }
          if (penRef.current.dash) {
            dashLater(
              api,
              stroke.id,
              penRef.current.dash,
              containerRef.current,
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

  const phone = useEditorInterface().formFactor === "phone";
  // the editor's panel lies over the page: the colours are here
  const isAlone = drawing && !phone && !state.panel;
  useEffect(() => {
    if (container && isAlone) {
      container.classList.add("mms-pens-alone");
      return () => container.classList.remove("mms-pens-alone");
    }
  }, [container, isAlone]);

  if (appState.viewModeEnabled || appState.zenModeEnabled) {
    return null;
  }
  if (appState.activeTool.type === "laser") {
    return createPortal(<LaserBar />, slot);
  }
  if (!drawing) {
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
          <i
            style={{
              height: Math.max(1, strokeWidthOf(pen) * 2.8),
              background: colorOf(pen.color),
              opacity: pen.opacity / 100,
            }}
          />
          <input
            type="range"
            aria-label={m.size}
            title={m.size}
            min={-SCALE_STEPS}
            max={SCALE_STEPS}
            value={stepOf(pen.scale)}
            onChange={(event) =>
              setState({
                pens: {
                  ...state.pens,
                  [pen.type]: {
                    ...state.pens[pen.type],
                    scale: scaleOf(Number(event.target.value)),
                  },
                },
              })
            }
          />
          <input
            type="range"
            aria-label={m.opacity}
            title={m.opacity}
            min={10}
            max={100}
            step={5}
            value={pen.opacity}
            onChange={(event) =>
              take({ ...pen, opacity: Number(event.target.value) })
            }
          />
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
        </div>
      )}
      {!phone && (
        <div className="mms-pens__colors">
          {quickColors(pen).map((color) => (
            <button
              key={color}
              type="button"
              title={m.color(color)}
              aria-label={m.color(color)}
              aria-pressed={color === pen.color}
              onClick={() => take({ ...pen, color })}
            >
              <b style={{ background: colorOf(color) }} />
            </button>
          ))}
          <button
            type="button"
            className="mms-pens__option"
            title={m.panel}
            aria-label={m.panel}
            aria-pressed={state.panel}
            onClick={() => setState({ panel: !state.panel })}
          >
            {adjustmentsIcon}
          </button>
        </div>
      )}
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

export const PensMenuItem = () => {
  const setEditing = useSetAtom(editingPensAtom);
  return (
    <MainMenu.Item icon={PEN_ICONS.pencil} onSelect={() => setEditing(true)}>
      {usePenMessages().edit}
    </MainMenu.Item>
  );
};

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
