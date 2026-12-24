/**
 * While a control is selected, a dashed line leads to each thing it is tied
 * to; while a thing is to be chosen, those it could be tied to are marked and
 * the next tap takes one of them instead of selecting it.
 */
import { getElementBounds } from "@excalidraw/element";
import { arrayToMap } from "@excalidraw/common";
import { useEffect } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { hearPointersFirst, keepEvent } from "../firstPointer";

import { choicesFor, sessionOf, takesMany } from "./bind";
import { readControl } from "./controls";
import { partsOf } from "./model";
import { thingsOf } from "./things";

import type { Picking } from "./ControlPanel";

const SVG = "http://www.w3.org/2000/svg";
/** a thin line can be missed by this much, in screen pixels */
const MISS = 16;

const segmentFar = (
  [px, py]: readonly number[],
  [ax, ay]: readonly number[],
  [bx, by]: readonly number[],
) => {
  const [dx, dy] = [bx - ax, by - ay];
  const share = Math.min(
    1,
    Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)),
  );
  return Math.hypot(px - ax - dx * share, py - ay - dy * share);
};

export const useTies = (
  api: ExcalidrawImperativeAPI,
  slot: HTMLElement,
  box: ExcalidrawElement | null,
  picking: Picking | null,
  onPick: (picking: Picking | null) => void,
) => {
  const id = box?.id ?? null;
  const frame = box?.frameId ?? null;
  // as text, so that nothing begins anew while it stays the same
  const picked = picking ? picking.of.join(" ") : null;
  const instead = picking?.instead;
  useEffect(() => {
    if (!id || !frame) {
      return;
    }
    const isPicking = picked !== null;
    const chosen = picked ? picked.split(" ") : [];
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "mms-scene-ties");
    slot.prepend(svg);
    let suitable: ReadonlySet<string> = new Set();
    let isOpen = true;

    const draw = () => {
      const { scrollX, scrollY, zoom } = api.getAppState();
      const elements = api.getSceneElements();
      const all = arrayToMap(elements);
      const own = all.get(id);
      const control = readControl(own?.customData);
      const rows: string[] = [];
      const boundsOf = (element: ExcalidrawElement) => {
        const [x1, y1, x2, y2] = getElementBounds(element, all as any);
        return [
          (x1 + scrollX) * zoom.value,
          (y1 + scrollY) * zoom.value,
          (x2 + scrollX) * zoom.value,
          (y2 + scrollY) * zoom.value,
        ];
      };
      if (own && control && !isPicking) {
        const [x1, y1, x2, y2] = boundsOf(own);
        const tied = new Set(
          [...control.bindings.flatMap(({ to }) => to), ...control.series].map(
            ({ of }) => of,
          ),
        );
        for (const other of tied) {
          const element = all.get(other);
          if (element) {
            const [a, b, c, d] = boundsOf(element);
            rows.push(
              `<line x1="${(x1 + x2) / 2}" y1="${(y1 + y2) / 2}" x2="${
                (a + c) / 2
              }" y2="${(b + d) / 2}"/>`,
            );
          }
        }
      }
      if (isPicking) {
        for (const other of suitable) {
          const element = all.get(other);
          if (element) {
            const [a, b, c, d] = boundsOf(element);
            rows.push(
              `<rect${chosen.includes(other) ? ' class="is-chosen"' : ""} x="${
                a - 5
              }" y="${b - 5}" width="${c - a + 10}" height="${
                d - b + 10
              }" rx="6"/>`,
            );
          }
        }
      }
      // numbers only: nothing of the document gets in here as text
      svg.innerHTML = rows.join("");
    };

    if (isPicking) {
      void sessionOf(api, frame).then((session) => {
        const kind = session.controls.get(id)?.kind;
        if (isOpen && kind) {
          suitable = new Set(
            [
              ...session.context.elements.keys(),
              ...session.controls.keys(),
            ].filter(
              (other) =>
                other !== id && choicesFor(session, kind, [other]).length > 0,
            ),
          );
          draw();
        }
      });
    }
    const thingAt = (clientX: number, clientY: number) => {
      const { offsetLeft, offsetTop, scrollX, scrollY, zoom } =
        api.getAppState();
      const x = (clientX - offsetLeft) / zoom.value - scrollX;
      const y = (clientY - offsetTop) / zoom.value - scrollY;
      const parts = partsOf(api.getSceneElements(), frame);
      const far = MISS / zoom.value;
      const control = parts.find(
        (part) =>
          part.id !== id &&
          readControl(part.customData) &&
          x >= part.x &&
          x <= part.x + part.width &&
          y >= part.y &&
          y <= part.y + part.height,
      );
      if (control) {
        return control.id;
      }
      // the nearest; what one is in counts as near
      const all = arrayToMap(api.getSceneElements());
      let best: [number, string] = [far, ""];
      for (const thing of [...thingsOf(parts)].reverse()) {
        const owner =
          thing.type === "text" && thing.containerId
            ? thing.containerId
            : thing.id;
        let away: number;
        if ("points" in thing) {
          const points = (thing.points as readonly number[][]).map(
            ([px, py]) => [thing.x + px, thing.y + py],
          );
          away = Math.min(
            ...points
              .slice(1)
              .map((point, i) => segmentFar([x, y], points[i], point)),
          );
        } else {
          const [x1, y1, x2, y2] = getElementBounds(thing, all as any);
          away = Math.hypot(
            Math.max(x1 - x, 0, x - x2),
            Math.max(y1 - y, 0, y - y2),
          );
        }
        if (away < best[0]) {
          best = [away, owner];
        }
      }
      return best[1] || null;
    };
    const unhear = isPicking
      ? hearPointersFirst({
          onDown: (event) => {
            if (
              event.button !== 0 ||
              !(event.target instanceof HTMLCanvasElement)
            ) {
              return;
            }
            keepEvent(event);
            const of = thingAt(event.clientX, event.clientY);
            const kind = readControl(
              api.getSceneElements().find((element) => element.id === id)
                ?.customData,
            )?.kind;
            if (of && kind) {
              const others = takesMany(kind)
                ? chosen.filter((other) => other !== of && other !== "scene")
                : [];
              onPick({
                control: id,
                // a second tap takes it out again
                of: chosen.includes(of) ? others : [...others, of],
                instead,
              });
            }
          },
          onMove: () => {},
          onUp: () => {},
          // two taps at one place would be a double click for the editor
          onOther: (event) => {
            if (event.target instanceof HTMLCanvasElement) {
              keepEvent(event);
            }
          },
        })
      : null;
    draw();
    const unwatch = [api.onChange(draw), api.onScrollChange(draw)];
    return () => {
      isOpen = false;
      unwatch.forEach((stop) => stop());
      unhear?.();
      svg.remove();
    };
  }, [api, slot, id, frame, picked, instead, onPick]);
};
