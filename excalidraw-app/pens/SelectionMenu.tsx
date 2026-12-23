/**
 * What the editor's panel doesn't have for selected writing, right above it:
 * straightening, copying and cutting.
 */
import {
  CaptureUpdateAction,
  getCommonBounds,
  newElementWith,
} from "@excalidraw/excalidraw";
import { copyToClipboard } from "@excalidraw/excalidraw/clipboard";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { copyIcon, cutIcon } from "@excalidraw/excalidraw/components/icons";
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

import { tidyIcon } from "./icons";
import { usePenMessages } from "./messages";
import "./clipboard";
import { openMenuWithRestingFinger } from "./restingFinger";
import { tidy } from "./tidy";

/** the box around the selection has handles, in screen pixels */
const ABOVE = 44;
const EDGE = 8;
/** below the editor's bars, which are lower where the pens are there too */
const TOP = 120;
const PHONE_TOP = 64;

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
  const { container } = useExcalidrawContainer();
  const ref = useRef<HTMLDivElement>(null);
  const inkRef = useRef(ink);
  inkRef.current = ink;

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
      // beside the editor's panel, not over it
      const panel = container
        ?.querySelector(".selected-shape-actions")
        ?.getBoundingClientRect();
      const start =
        (panel?.width
          ? panel.right - container!.getBoundingClientRect().left
          : 0) + EDGE;
      const left = Math.max(
        half + start,
        Math.min(width - half - EDGE, middle),
      );
      // a phone has its tools at the bottom, however many rows they are
      const tools = container
        ?.querySelector(".App-bottom-bar")
        ?.getBoundingClientRect();
      const highest = tools ? PHONE_TOP : TOP;
      const lowest =
        (tools
          ? tools.top - container!.getBoundingClientRect().top - EDGE
          : height - 80) - menu.offsetHeight;
      const top = Math.min(
        lowest,
        above >= highest ? above : Math.max(highest, below),
      );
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
  const straighten = () => {
    const changes = tidy(ink);
    if (changes.size) {
      change(({ id }) => changes.get(id) ?? {});
    } else {
      api.setToast({ message: m.isTidy, duration: 3000 });
    }
  };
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
      {button(m.tidy, tidyIcon, straighten)}
      {button(m.copy, copyIcon, copy)}
      {button(m.cut, cutIcon, () => {
        copy();
        remove();
      })}
    </div>
  );
};

export const SelectionMenu = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const slot = useHostSlot("mms-ink-slot", place);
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
