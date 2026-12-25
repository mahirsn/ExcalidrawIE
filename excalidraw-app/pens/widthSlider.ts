/**
 * How thick a line is, evenly: a slider in place of the three widths of the
 * editor's panel, for the pen or the shape in hand and for what is selected.
 */
import { hasStrokeWidth } from "@excalidraw/element";
import {
  CaptureUpdateAction,
  getNonDeletedElements,
  getStrokeWidthByKey,
  newElementWith,
} from "@excalidraw/excalidraw";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import { useEffect, useRef } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { cutAgain } from "./dashes";
import { mediumOf, SCALE_STEPS, scaleOf, stepOf, strokeWidthOf } from "./pens";
import { usePenMessages } from "./messages";

import type { Pen, PenType } from "./pens";

/** what is drawn is this much thicker than the number (see shapes/ink.ts) */
const INK = 2.8;

/** what the slider's middle is for shapes */
const SHAPE = getStrokeWidthByKey("rectangle", "medium");

/** The tools whose shapes take the slider's width as they begin. */
const SHAPE_TOOLS = ["rectangle", "diamond", "ellipse", "arrow", "line"];
/** The editor's tool that makes a shape of a sketch, once it is lifted. */
const SKETCH = "autoshape";

const STORAGE_KEY = "mms-shape-width";

let shapeWidth: number | null =
  Number(localStorage.getItem(STORAGE_KEY)) || null;

const setShapeWidth = (width: number) => {
  shapeWidth = width;
  try {
    localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // it only lasts for this session then
  }
};

const selectedLines = (api: ExcalidrawImperativeAPI) => {
  const { selectedElementIds } = api.getAppState();
  return getNonDeletedElements(api.getSceneElements()).filter(
    ({ id, type }) => selectedElementIds[id] && hasStrokeWidth(type),
  );
};

const mediumFor = (element: ExcalidrawElement) =>
  element.type === "freedraw"
    ? mediumOf((element.customData?.mmsPen as PenType) ?? "ballpoint")
    : SHAPE;

const drawnAs = (type: string) => (type === "freedraw" ? INK : 1);

/**
 * Not a React portal: a press on one counts as beside the editor's popover,
 * and closes it.
 */
const createSlider = (onInput: (step: number, isDone: boolean) => void) => {
  const root = document.createElement("div");
  root.className = "mms-width";
  const line = document.createElement("i");
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(-SCALE_STEPS);
  input.max = String(SCALE_STEPS);
  const number = document.createElement("output");
  input.addEventListener("input", () => onInput(Number(input.value), false));
  input.addEventListener("change", () => onInput(Number(input.value), true));
  root.append(line, input, number);
  return {
    root,
    input,
    show: (width: number, medium: number, times: number, held: boolean) => {
      if (!held) {
        input.value = String(stepOf(width / medium));
      }
      const text = `${(width * times).toFixed(1)} px`;
      if (number.textContent !== text) {
        number.textContent = text;
      }
      line.style.height = `${Math.max(1, Math.min(32, width * times))}px`;
    },
  };
};

export const useWidthSlider = (
  api: ExcalidrawImperativeAPI,
  /** the pen in hand, if one is */
  pen: Pen | null,
  onPenWidth: (scale: number) => void,
) => {
  const { container } = useExcalidrawContainer();
  // whatever is selected, or opens the panel, renders this again
  useUIAppState();
  const m = usePenMessages();
  const { t } = useI18n();
  const latest = useRef({ pen, onPenWidth });
  latest.current = { pen, onPenWidth };
  const refresh = useRef(() => {});

  useEffect(() => {
    if (!container) {
      return;
    }
    const slider = createSlider((step, isDone) => {
      const { pen, onPenWidth } = latest.current;
      const scale = scaleOf(step);
      if (pen) {
        onPenWidth(scale);
        slider.show(mediumOf(pen.type) * scale, mediumOf(pen.type), INK, true);
        return;
      }
      const selected = selectedLines(api);
      // as with the editor's widths, the next shape is like the last one
      if (
        selected.some(({ type }) => type !== "freedraw") ||
        !selected.length
      ) {
        setShapeWidth(SHAPE * scale);
      }
      if (!selected.length) {
        slider.show(SHAPE * scale, SHAPE, 1, true);
        return;
      }
      const ids = new Set(selected.map(({ id }) => id));
      const elements = api.getSceneElementsIncludingDeleted().map((element) =>
        ids.has(element.id)
          ? newElementWith(element, {
              strokeWidth: mediumFor(element) * scale,
            })
          : element,
      );
      // the gaps of dashes follow when the finger is lifted
      const cut = isDone ? cutAgain(elements, ids) : null;
      const { selectedElementIds } = api.getAppState();
      api.updateScene({
        elements: cut?.elements ?? elements,
        ...(cut?.gone.size && {
          appState: {
            selectedElementIds: Object.fromEntries([
              ...Object.entries(selectedElementIds).filter(
                ([id]) => !cut.gone.has(id),
              ),
              ...cut.made.map((id) => [id, true] as const),
            ]),
          },
        }),
        // one step to undo for the whole way of the finger
        captureUpdate: isDone
          ? CaptureUpdateAction.IMMEDIATELY
          : CaptureUpdateAction.EVENTUALLY,
      });
    });
    slider.input.title = m.size;
    slider.input.setAttribute("aria-label", m.size);

    const place = () => {
      const { pen } = latest.current;
      const field = container
        .querySelector('[data-testid="strokeWidth-thin"]')
        ?.closest("fieldset");
      const [first] = pen || !field ? [] : selectedLines(api);
      const { activeTool, currentItemStrokeWidthKey } = api.getAppState();
      if (
        field &&
        (pen ||
          first ||
          activeTool.type === SKETCH ||
          SHAPE_TOOLS.includes(activeTool.type))
      ) {
        if (slider.root.parentElement !== field) {
          field.append(slider.root);
        }
        if (pen) {
          slider.show(strokeWidthOf(pen), mediumOf(pen.type), INK, false);
        } else if (first) {
          slider.show(
            first.strokeWidth,
            mediumFor(first),
            drawnAs(first.type),
            false,
          );
        } else {
          slider.show(
            shapeWidth ??
              getStrokeWidthByKey("rectangle", currentItemStrokeWidthKey),
            SHAPE,
            1,
            false,
          );
        }
      } else {
        slider.root.remove();
      }
      // tape is as wide everywhere: nothing to choose
      const isTape = pen?.type === "tape";
      const pressure = [
        container
          .querySelector('input[name="strokeOptions.variability"]')
          ?.closest<HTMLElement>("fieldset"),
        [
          ...container.querySelectorAll<HTMLElement>(".compact-action-item"),
        ].find(
          (item) =>
            item.querySelector("button")?.title === t("labels.pressure"),
        ),
      ];
      for (const element of pressure) {
        if (element) {
          element.style.display = isTape ? "none" : "";
        }
      }
    };
    refresh.current = place;
    place();
    const observer = new MutationObserver(place);
    observer.observe(container, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      refresh.current = () => {};
      slider.root.remove();
    };
  }, [api, container, m, t]);

  useEffect(
    () =>
      api.onPointerDown((tool) => {
        if (shapeWidth === null || !SHAPE_TOOLS.includes(tool.type)) {
          return;
        }
        // the one that has just begun; the editor knows its three widths only
        const shape = api
          .getSceneElements()
          .findLast(
            ({ type, width, height }) =>
              type === tool.type && !width && !height,
          );
        if (shape) {
          api.mutateElement(shape, { strokeWidth: shapeWidth });
        }
      }),
    [api],
  );

  useEffect(() => {
    let stop = () => {};
    const unsubscribe = api.onPointerDown((tool) => {
      stop();
      if (shapeWidth === null || tool.type !== SKETCH) {
        return;
      }
      const before = new Set(
        api.getSceneElementsIncludingDeleted().map(({ id }) => id),
      );
      // the shape is in the drawing, and a step to undo, when this is told
      stop = api.onChange((elements) => {
        const shape = elements.findLast(
          ({ id, type }) => !before.has(id) && SHAPE_TOOLS.includes(type),
        );
        if (shape && shapeWidth !== null) {
          stop();
          const strokeWidth = shapeWidth;
          api.updateScene({
            elements: api
              .getSceneElementsIncludingDeleted()
              .map((element) =>
                element.id === shape.id
                  ? newElementWith(element, { strokeWidth })
                  : element,
              ),
            captureUpdate: CaptureUpdateAction.NEVER,
          });
        }
      });
    });
    return () => {
      unsubscribe();
      stop();
    };
  }, [api]);

  useEffect(() => refresh.current());
};
