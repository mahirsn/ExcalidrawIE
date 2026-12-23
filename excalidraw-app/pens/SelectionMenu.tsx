/**
 * What is done most with writing that was selected, right above it: another
 * colour, thinner or thicker, or away. The editor's panel stays off the page.
 */
import {
  applyDarkModeFilter,
  CaptureUpdateAction,
  getCommonBounds,
  newElementWith,
  useEditorInterface,
} from "@excalidraw/excalidraw";
import { copyToClipboard } from "@excalidraw/excalidraw/clipboard";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import {
  adjustmentsIcon,
  BringToFrontIcon,
  copyIcon,
  cutIcon,
  DuplicateIcon,
  SendToBackIcon,
  TrashIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type {
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
  NonDeleted,
} from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useHostSlot } from "../hostSlot";

import { thickerIcon, thinnerIcon, tidyIcon } from "./icons";
import { usePenMessages } from "./messages";
import "./clipboard";
import { copyBeside, moveTo } from "./order";
import { INKS } from "./pens";
import { openMenuWithRestingFinger } from "./restingFinger";
import { tidy } from "./tidy";

/** one step thicker */
const STEP = 1.25;
const THINNEST = 0.1;
const THICKEST = 60;
/** the box around the selection has handles, in screen pixels */
const ABOVE = 44;
const EDGE = 8;
/** below the editor's bars */
const TOP = 120;

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

const inkOf = (
  api: ExcalidrawImperativeAPI,
  selected: Readonly<Record<string, true>>,
) => {
  const all = api
    .getSceneElements()
    .filter((element) => selected[element.id] && !element.locked);
  return all.length && all.every((element) => element.type === "freedraw")
    ? (all as NonDeleted<ExcalidrawFreeDrawElement>[])
    : null;
};

const Menu = ({
  api,
  ink,
}: {
  api: ExcalidrawImperativeAPI;
  ink: readonly NonDeleted<ExcalidrawFreeDrawElement>[];
}) => {
  const m = usePenMessages();
  const { theme } = useUIAppState();
  const { container } = useExcalidrawContainer();
  const [panel, setPanel] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inkRef = useRef(ink);
  inkRef.current = ink;

  useEffect(() => {
    if (container && !panel) {
      container.classList.add("mms-ink-selected");
      return () => container.classList.remove("mms-ink-selected");
    }
  }, [container, panel]);

  useLayoutEffect(() => {
    const move = () => {
      const menu = ref.current;
      if (!menu) {
        return;
      }
      const { scrollX, scrollY, zoom, width, height } = api.getAppState();
      const [x1, y1, x2, y2] = getCommonBounds(inkRef.current);
      const half = menu.offsetWidth / 2;
      const middle = ((x1 + x2) / 2 + scrollX) * zoom.value;
      const above = (y1 + scrollY) * zoom.value - ABOVE - menu.offsetHeight;
      const below = (y2 + scrollY) * zoom.value + ABOVE;
      const left = Math.max(half + EDGE, Math.min(width - half - EDGE, middle));
      const top =
        above >= TOP
          ? above
          : Math.max(TOP, Math.min(height - menu.offsetHeight - 80, below));
      menu.style.transform = `translate(${left - half}px, ${top}px)`;
    };
    move();
    return api.onScrollChange(move);
  });

  const change = (
    props: (element: ExcalidrawFreeDrawElement) => Partial<ExcalidrawElement>,
  ) => {
    const ids = new Set(ink.map(({ id }) => id));
    api.updateScene({
      elements: api
        .getSceneElementsIncludingDeleted()
        .map((element) =>
          ids.has(element.id)
            ? newElementWith(
                element,
                props(element as ExcalidrawFreeDrawElement) as any,
              )
            : element,
        ),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };
  const selected = () =>
    Object.fromEntries(ink.map(({ id }) => [id, true as const]));
  const reorder = (end: "front" | "back") =>
    api.updateScene({
      elements: moveTo(end, api.getSceneElementsIncludingDeleted(), selected()),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  const duplicate = () => {
    const { elements, copies } = copyBeside(
      api.getSceneElementsIncludingDeleted(),
      selected(),
    );
    api.updateScene({
      elements,
      appState: { selectedElementIds: copies, selectedGroupIds: {} },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };
  const copy = () => {
    // where the clipboard is refused, ./clipboard still has it
    copyToClipboard(ink, null).catch(() => {});
    api.setToast({ message: m.copied, duration: 4000 });
  };
  const remove = () => {
    change(() => ({ isDeleted: true }));
    api.updateScene({
      appState: { selectedElementIds: {}, selectedGroupIds: {} },
    });
  };
  const thicken = (by: number) =>
    change(({ strokeWidth }) => ({
      strokeWidth: Math.min(THICKEST, Math.max(THINNEST, strokeWidth * by)),
    }));
  const straighten = () => {
    const changes = tidy(ink);
    if (changes.size) {
      change(({ id }) => changes.get(id) ?? {});
    } else {
      api.setToast({ message: m.isTidy, duration: 3000 });
    }
  };
  const same = ink.every(
    ({ strokeColor }) => strokeColor === ink[0].strokeColor,
  )
    ? ink[0].strokeColor
    : null;

  const button = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
  ) => (
    <button
      type="button"
      className="mms-pens__option"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {icon}
    </button>
  );
  return (
    <div
      ref={ref}
      className="mms-pens mms-ink-menu Island"
      role="toolbar"
      aria-label={m.selected}
    >
      {INKS.map((color) => (
        <button
          key={color}
          type="button"
          title={m.color(color)}
          aria-label={m.color(color)}
          aria-pressed={color === same}
          onClick={() => change(() => ({ strokeColor: color }))}
        >
          <b
            style={{
              background: theme === "dark" ? applyDarkModeFilter(color) : color,
            }}
          />
        </button>
      ))}
      {button(m.thinner, thinnerIcon, () => thicken(1 / STEP))}
      {button(m.thicker, thickerIcon, () => thicken(STEP))}
      {button(m.tidy, tidyIcon, straighten)}
      {button(m.copy, copyIcon, copy)}
      {button(m.cut, cutIcon, () => {
        copy();
        remove();
      })}
      {button(m.duplicate, DuplicateIcon, duplicate)}
      {button(m.toFront, BringToFrontIcon, () => reorder("front"))}
      {button(m.toBack, SendToBackIcon, () => reorder("back"))}
      {button(m.panel, adjustmentsIcon, () => setPanel(!panel))}
      {button(m.remove, TrashIcon, remove)}
    </div>
  );
};

export const SelectionMenu = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const slot = useHostSlot("mms-ink-slot", place);
  const phone = useEditorInterface().formFactor === "phone";
  const {
    activeTool,
    selectedElementIds,
    viewModeEnabled,
    openDialog,
    contextMenu,
  } = useUIAppState();
  useEffect(() => openMenuWithRestingFinger(api), [api]);
  // the editor pastes where the pointer moved last, and a finger held still
  // has not moved: it went to where something was touched before
  const { container } = useExcalidrawContainer();
  useEffect(() => {
    if (contextMenu && container) {
      const { left, top } = container.getBoundingClientRect();
      container.ownerDocument.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: left + contextMenu.left,
          clientY: top + contextMenu.top,
        }),
      );
    }
  }, [contextMenu, container]);
  // the drawing changes without the state telling: colours, undo, moves
  const [, setChanges] = useState(0);
  const selecting =
    (activeTool.type === "selection" || activeTool.type === "lasso") &&
    !phone &&
    !viewModeEnabled &&
    !openDialog &&
    !contextMenu;
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!selecting) {
      return;
    }
    const onDown = ({ target }: PointerEvent) =>
      setPressed(target instanceof HTMLCanvasElement);
    const onUp = () => setPressed(false);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    return () => {
      setPressed(false);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
    };
  }, [selecting]);
  const any = selecting && Object.keys(selectedElementIds).length > 0;
  useEffect(() => {
    if (!any) {
      return;
    }
    let version = -1;
    return api.onChange((elements) => {
      let next = 0;
      for (const element of elements) {
        next = (next * 31 + element.versionNonce) % 2 ** 45;
      }
      if (next !== version) {
        version = next;
        setChanges((count) => count + 1);
      }
    });
  }, [api, any]);

  // not while something is dragged
  const ink =
    any && !pressed
      ? inkOf(api, selectedElementIds as Record<string, true>)
      : null;
  return ink ? createPortal(<Menu api={api} ink={ink} />, slot) : null;
};
