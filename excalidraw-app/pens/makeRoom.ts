/**
 * Holding the pen still on writing and then dragging it makes room there:
 * down for a line, or across for a word. As in Samsung Notes.
 */
import { arrayToMap } from "@excalidraw/common";
import { getElementBounds } from "@excalidraw/element";
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useEffect } from "react";

import type {
  ElementsMap,
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
} from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { appJotaiStore } from "../app-jotai";
import { layoutPages } from "../pages/layout";
import { readRecord } from "../pages/record";
import { pageSettingsAtom } from "../pages/state";
import { inkWidth } from "../shapes/ink";

import { givesWay } from "./room";
import { isOnTape } from "./tape";

import type { Box } from "./room";

/** longer than for a shape: a pen that rests on writing may only think */
const HOLD = 600;
/** in screen pixels */
const STILL = 5;
const NEAR = 4;
const DECIDE = 10;

const pageOf = (api: ExcalidrawImperativeAPI, x: number, y: number) => {
  const { enabled, origin } = appJotaiStore.get(pageSettingsAtom);
  return enabled
    ? layoutPages(api.getSceneElements(), origin).pages.find(
        (page) =>
          x >= page.x &&
          x <= page.x + page.width &&
          y >= page.y &&
          y <= page.y + page.height,
      ) ?? null
    : null;
};

const watchHolds = (api: ExcalidrawImperativeAPI) => {
  let cancel = () => {};

  const onDown = (event: PointerEvent) => {
    cancel();
    const state = api.getAppState();
    if (
      event.pointerType !== "pen" ||
      event.button !== 0 ||
      state.activeTool.type !== "freedraw" ||
      state.viewModeEnabled ||
      !(event.target instanceof HTMLCanvasElement) ||
      !event.target.classList.contains("interactive")
    ) {
      return;
    }
    const { pointerId, clientX, clientY } = event;
    const { offsetLeft, offsetTop, scrollX, scrollY } = state;
    const zoom = state.zoom.value;
    const x = (clientX - offsetLeft) / zoom - scrollX;
    const y = (clientY - offsetTop) / zoom - scrollY;
    let moving: {
      boxes: Box[];
      held: Box;
      /** where everything was */
      before: Map<string, ExcalidrawElement>;
      axis: "x" | "y" | null;
      ids: Set<string>;
      most: number;
    } | null = null;
    let last = { x: clientX, y: clientY };
    let frame = 0;

    const begin = () => {
      const all = api.getSceneElements();
      const drawn = api.getAppState().newElement?.id;
      const map = arrayToMap(all) as unknown as ElementsMap;
      const under = all.findLast(
        (element) =>
          element.type === "freedraw" &&
          element.id !== drawn &&
          !element.locked &&
          isOnTape(
            element,
            [x, y],
            inkWidth(element as ExcalidrawFreeDrawElement) / 2 + NEAR / zoom,
          ),
      );
      if (!under || !drawn) {
        return;
      }
      const page = pageOf(api, x, y);
      const boxOf = (element: ExcalidrawElement): Box => {
        const [left, top, right, bottom] = getElementBounds(element, map);
        return { id: element.id, left, top, right, bottom };
      };
      const boxes = all
        .filter(
          (element) =>
            element.id !== drawn &&
            !element.locked &&
            !readRecord(element) &&
            // a label goes with what it is on
            !(element.type === "text" && element.containerId),
        )
        .map(boxOf)
        .filter(
          ({ left, top, right, bottom }) =>
            !page ||
            ((top + bottom) / 2 >= page.y &&
              (top + bottom) / 2 <= page.y + page.height &&
              (left + right) / 2 >= page.x &&
              (left + right) / 2 <= page.x + page.width),
        );
      moving = {
        boxes,
        held: boxOf(under),
        before: new Map(all.map((element) => [element.id, element])),
        axis: null,
        ids: new Set(),
        most: Infinity,
      };
      navigator.vibrate?.(10);
      // the dot under the pen isn't writing
      api.updateScene({
        elements: api
          .getSceneElementsIncludingDeleted()
          .map((element) =>
            element.id === drawn
              ? newElementWith(element, { isDeleted: true })
              : element,
          ),
        appState: { newElement: null },
        captureUpdate: CaptureUpdateAction.EVENTUALLY,
      });
    };

    const follow = () => {
      frame = 0;
      if (!moving) {
        return;
      }
      const [dx, dy] = [last.x - clientX, last.y - clientY];
      if (!moving.axis) {
        if (Math.hypot(dx, dy) < DECIDE) {
          return;
        }
        moving.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        moving.ids = givesWay(moving.boxes, moving.held, moving.axis);
        // up to the edge of the page, not onto the next
        const page = pageOf(api, x, y);
        const { axis, ids } = moving;
        if (page) {
          const farthest = Math.max(
            ...moving.boxes
              .filter(({ id }) => ids.has(id))
              .map(({ right, bottom }) => (axis === "x" ? right : bottom)),
          );
          moving.most = Math.max(
            0,
            (axis === "x" ? page.x + page.width : page.y + page.height) -
              farthest,
          );
        }
      }
      const { axis, ids, before, most } = moving;
      const by = Math.min(most, (axis === "x" ? dx : dy) / zoom);
      api.updateScene({
        elements: api.getSceneElementsIncludingDeleted().map((element) => {
          const was = before.get(element.id);
          const goes =
            ids.has(element.id) ||
            (element.type === "text" &&
              !!element.containerId &&
              ids.has(element.containerId));
          return was && goes
            ? newElementWith(
                element,
                axis === "x" ? { x: was.x + by } : { y: was.y + by },
              )
            : element;
        }),
        captureUpdate: CaptureUpdateAction.EVENTUALLY,
      });
    };

    const timer = window.setTimeout(begin, HOLD);
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) {
        return;
      }
      last = { x: event.clientX, y: event.clientY };
      if (moving) {
        event.stopPropagation();
        frame ||= requestAnimationFrame(follow);
      } else if (
        Math.hypot(event.clientX - clientX, event.clientY - clientY) > STILL
      ) {
        cancel();
      }
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) {
        return;
      }
      if (moving) {
        last = { x: event.clientX, y: event.clientY };
        cancelAnimationFrame(frame);
        // and the editor records it, as the end of the press
        follow();
      }
      cancel();
    };
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    cancel = () => {
      cancel = () => {};
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
    };
  };

  window.addEventListener("pointerdown", onDown, true);
  return () => {
    cancel();
    window.removeEventListener("pointerdown", onDown, true);
  };
};

export const useMakeRoom = (api: ExcalidrawImperativeAPI) =>
  useEffect(() => watchHolds(api), [api]);
