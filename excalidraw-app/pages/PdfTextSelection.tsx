/**
 * Text of a PDF to copy or to highlight: a long press or a double click takes
 * the word there, and the two handles take more.
 */
import { randomId } from "@excalidraw/common";
import { newFreeDrawElement } from "@excalidraw/element";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { copyTextToSystemClipboard } from "@excalidraw/excalidraw/clipboard";
import { pointFrom } from "@excalidraw/math";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { LocalPoint } from "@excalidraw/math";

import { appJotaiStore } from "../app-jotai";
import { useHostSlot } from "../hostSlot";
import { isErasingPress } from "../penButton";
import { penStateAtom } from "../pens/pens";

import { usePageMessages } from "./messages";
import { lettersOf, readyLettersOf } from "./pageLetters";
import { dragEnd, letterAt, linesOf, textOf, wordAt } from "./textSelection";

import type { Page } from "./layout";
import type { Letter, Selection } from "./textSelection";
import type { PointerEvent as ReactPointerEvent } from "react";

/** before the browser and the editor take it for a long press of theirs */
const HOLD = 420;
/** a finger at rest moves this much, in screen pixels */
const STILL = 8;
/** a finger is so far from the word it means, in screen pixels */
const NEAR = 12;

const TOOLS = ["hand", "selection", "lasso"];

type Selected = { page: Page; letters: Letter[]; range: Selection };

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

const spotOf = (
  api: ExcalidrawImperativeAPI,
  { clientX, clientY }: { clientX: number; clientY: number },
) => {
  const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
  return {
    x: (clientX - offsetLeft) / zoom.value - scrollX,
    y: (clientY - offsetTop) / zoom.value - scrollY,
  };
};

/** Marks the lines as the highlighter would, as thick as they are high. */
const highlight = (
  api: ExcalidrawImperativeAPI,
  { page, letters, range }: Selected,
) => {
  const { highlighter } = appJotaiStore.get(penStateAtom).pens;
  const group = randomId();
  const strokes = linesOf(letters, range).map(({ x, y, width, height }) => {
    const radius = Math.min(height, width) / 2;
    const length = Math.max(1, width - 2 * radius);
    return newFreeDrawElement({
      type: "freedraw",
      x: page.x + x + radius,
      y: page.y + y + height / 2,
      width: length,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(length, 0)],
      pressures: [],
      simulatePressure: false,
      strokeColor: highlighter.color,
      opacity: highlighter.opacity,
      // the ink is 2.8 times as wide (see shapes/ink.ts)
      strokeWidth: (radius * 2) / 2.8,
      strokeOptions: { variability: "constant", streamline: 0 },
      groupIds: [group],
      customData: { mmsPen: "highlighter" },
    });
  });
  api.updateScene({
    elements: [...api.getSceneElementsIncludingDeleted(), ...strokes],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
};

export const PdfTextSelection = ({
  api,
  pages,
}: {
  api: ExcalidrawImperativeAPI;
  pages: readonly Page[];
}) => {
  const slot = useHostSlot("mms-text-slot", place);
  const m = usePageMessages();
  const [selected, setSelected] = useState<Selected | null>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const layerRef = useRef<HTMLDivElement>(null);

  // the pages were moved or deleted
  useEffect(() => {
    setSelected((selected) =>
      selected &&
      pages.some(
        ({ id, x, y }) =>
          id === selected.page.id &&
          x === selected.page.x &&
          y === selected.page.y,
      )
        ? selected
        : null,
    );
  }, [pages]);

  useEffect(() => {
    let press: {
      id: number;
      x: number;
      y: number;
      page: Page;
      timer: number;
    } | null = null;
    /** the long press is for the text, not for the editor's menu */
    let taken = -Infinity;

    const pageAt = (event: MouseEvent) => {
      const { x, y } = spotOf(api, event);
      return pagesRef.current.find(
        (page) =>
          page.background.kind === "pdf" &&
          x >= page.x &&
          x <= page.x + page.width &&
          y >= page.y &&
          y <= page.y + page.height,
      );
    };
    const select = (page: Page, letters: Letter[], event: MouseEvent) => {
      const { x, y } = spotOf(api, event);
      const near = NEAR / api.getAppState().zoom.value;
      const range = wordAt(
        letters,
        letterAt(letters, x - page.x, y - page.y, near),
      );
      if (range) {
        setSelected({ page, letters, range });
      }
      return !!range;
    };
    const drop = () => {
      window.clearTimeout(press?.timer);
      press = null;
    };

    const onDown = (event: PointerEvent) => {
      const another = !!press;
      drop();
      if (
        !(event.target instanceof HTMLCanvasElement) ||
        !event.target.classList.contains("interactive")
      ) {
        return;
      }
      setSelected(null);
      const { activeTool, penMode, viewModeEnabled } = api.getAppState();
      const page = pageAt(event);
      if (
        another ||
        !page ||
        event.button !== 0 ||
        isErasingPress(event) ||
        !(
          viewModeEnabled ||
          TOOLS.includes(activeTool.type) ||
          (penMode && event.pointerType === "touch")
        )
      ) {
        return;
      }
      // read while the finger rests
      const letters = lettersOf(page);
      letters.catch(() => {});
      if (event.pointerType === "mouse") {
        return;
      }
      const { pointerId: id, clientX: x, clientY: y } = event;
      const timer = window.setTimeout(async () => {
        const mine = press;
        taken = performance.now();
        const value = await letters.catch(() => []);
        if (press === mine && select(page, value, event)) {
          // to the editor it is a finger that moves: no menu
          event.target?.dispatchEvent(
            new Event("touchmove", { bubbles: true }),
          );
          navigator.vibrate?.(10);
        } else {
          // nothing to take there: the menu may come
          taken = -Infinity;
        }
      }, HOLD);
      press = { id, x, y, page, timer };
    };
    const onMove = (event: PointerEvent) => {
      if (
        press?.id === event.pointerId &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > STILL
      ) {
        drop();
      }
    };
    const onDoubleClick = (event: MouseEvent) => {
      const page =
        event.target instanceof HTMLCanvasElement &&
        TOOLS.includes(api.getAppState().activeTool.type) &&
        pageAt(event);
      const letters = page && readyLettersOf(page);
      // otherwise the editor begins a text there
      if (page && letters && select(page, letters, event)) {
        event.stopPropagation();
        event.preventDefault();
      }
    };
    const onContextMenu = (event: MouseEvent) => {
      if (performance.now() - taken < 1000 && event.button !== 2) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const onCopy = (event: ClipboardEvent) => {
      const { current } = selectedRef;
      if (current) {
        event.preventDefault();
        event.stopPropagation();
        event.clipboardData?.setData(
          "text/plain",
          textOf(current.letters, current.range),
        );
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && selectedRef.current) {
        event.stopPropagation();
        setSelected(null);
      }
    };

    const listeners = [
      ["pointerdown", onDown],
      ["pointermove", onMove],
      ["pointerup", drop],
      ["pointercancel", drop],
      ["dblclick", onDoubleClick],
      ["contextmenu", onContextMenu],
      ["copy", onCopy],
      ["keydown", onKey],
    ] as [string, EventListener][];
    for (const [type, listener] of listeners) {
      window.addEventListener(type, listener, true);
    }
    return () => {
      drop();
      for (const [type, listener] of listeners) {
        window.removeEventListener(type, listener, true);
      }
    };
  }, [api]);

  const isOpen = !!selected;
  useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }
    const move = () => {
      const { scrollX, scrollY, zoom } = api.getAppState();
      const layer = layerRef.current;
      if (layer) {
        layer.style.transform = `scale(${zoom.value}) translate(${scrollX}px, ${scrollY}px)`;
        layer.style.setProperty("--unscaled", String(1 / zoom.value));
      }
    };
    move();
    return api.onScrollChange(move);
  }, [api, isOpen]);

  if (!selected) {
    return null;
  }
  const { page, letters, range } = selected;
  const lines = linesOf(letters, range);
  const [first, last] = [letters[range.from], letters[range.to - 1]];

  const handle = (end: "from" | "to") => {
    const { x, y, width, height } = end === "from" ? first : last;
    const drag = (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.buttons === 0) {
        return;
      }
      const start = event.currentTarget;
      // the handle hangs below the line it is of
      const { x, y } = spotOf(api, {
        clientX: event.clientX,
        clientY: event.clientY - 22,
      });
      const index = letterAt(letters, x - page.x, y - page.y, Infinity);
      const before = JSON.parse(start.dataset.range!) as Selection;
      if (index >= 0) {
        setSelected({
          ...selected,
          range: dragEnd(before, end, index),
        });
      }
    };
    return (
      <button
        key={end}
        type="button"
        tabIndex={-1}
        className={`mms-text__handle is-${end}`}
        style={{ left: end === "from" ? x : x + width, top: y + height }}
        onPointerDown={(event) => {
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          event.currentTarget.dataset.range = JSON.stringify(range);
        }}
        onPointerMove={drag}
      />
    );
  };

  const copy = async () => {
    let message = m.copied;
    try {
      await copyTextToSystemClipboard(textOf(letters, range));
    } catch (error) {
      console.error(error);
      message = m.notCopied;
    }
    api.setToast({ message, duration: 1500 });
    setSelected(null);
  };

  return createPortal(
    <div className="mms-text">
      <div ref={layerRef} className="mms-text__layer">
        <div style={{ position: "absolute", left: page.x, top: page.y }}>
          {lines.map((line, i) => (
            <i
              key={i}
              style={{
                left: line.x,
                top: line.y,
                width: line.width,
                height: line.height,
              }}
            />
          ))}
          {handle("from")}
          {handle("to")}
          <div
            className="mms-text__menu Island"
            style={{ left: lines[0].x, top: lines[0].y }}
          >
            <button type="button" onClick={() => void copy()}>
              {m.copyText}
            </button>
            <button
              type="button"
              onClick={() => {
                highlight(api, selected);
                setSelected(null);
              }}
            >
              {m.markText}
            </button>
          </div>
        </div>
      </div>
    </div>,
    slot,
  );
};
