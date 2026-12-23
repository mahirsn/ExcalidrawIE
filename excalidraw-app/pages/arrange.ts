/**
 * Adding, removing, turning and sorting pages. What is on a page goes with
 * it, and the pages are stacked anew; the result is one change to undo.
 */
import { arrayToMap } from "@excalidraw/common";
import {
  duplicateElements,
  getElementAbsoluteCoords,
  isElbowArrow,
} from "@excalidraw/element";
import { getCommonBounds, newElementWith } from "@excalidraw/excalidraw";

import type { ElementsMap, ExcalidrawElement } from "@excalidraw/element/types";

import { PAGE_GAP, PAGE_HEIGHT, PAGE_WIDTH } from "./layout";
import { createPages, writeRecord } from "./record";

import type { Layout, Page } from "./layout";
import type { Background, Rotation } from "./record";

export type Step =
  /** a page there is; `turn` makes it lie a quarter further to the right */
  | { page: number; copy?: boolean; turn?: boolean }
  /** a new, empty one */
  | "blank";

const BLANK = {
  width: PAGE_WIDTH,
  height: PAGE_HEIGHT,
  background: { kind: "paper", paper: null } as Background,
  bookmark: false,
};

/** Elements by page. What belongs together stays together. */
const sortByPage = (
  elements: readonly ExcalidrawElement[],
  pages: readonly Page[],
) => {
  const byId = arrayToMap(elements);
  const pageIds = new Set(pages.map(({ id }) => id));
  const keyOf = (element: ExcalidrawElement): string => {
    const container =
      element.type === "text" && element.containerId
        ? byId.get(element.containerId)
        : element.frameId
        ? byId.get(element.frameId)
        : null;
    return container && container !== element
      ? keyOf(container)
      : element.groupIds.at(-1) ?? element.id;
  };
  const units = new Map<string, ExcalidrawElement[]>();
  for (const element of elements) {
    if (!element.isDeleted && !pageIds.has(element.id)) {
      const key = keyOf(element);
      units.set(key, [...(units.get(key) ?? []), element]);
    }
  }
  const onPage = pages.map((): ExcalidrawElement[] => []);
  for (const unit of units.values()) {
    const [, top, , bottom] = getCommonBounds(unit);
    const middle = (top + bottom) / 2;
    const index = pages.findIndex(
      ({ y, height }) => middle < y + height + PAGE_GAP / 2,
    );
    onPage[index < 0 ? pages.length - 1 : index].push(...unit);
  }
  return onPage;
};

/** Where an element goes when its page, `from`, becomes `to`. */
const carry = (
  element: ExcalidrawElement,
  from: Page,
  to: Page,
  turn: boolean,
  elementsMap: ElementsMap,
) => {
  if (!turn) {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    return dx || dy
      ? newElementWith(element, { x: element.x + dx, y: element.y + dy })
      : element;
  }
  const [, , , , cx, cy] = getElementAbsoluteCoords(element, elementsMap);
  // a quarter to the right around the middle of the page
  const x = to.x + to.width / 2 - (cy - from.y - from.height / 2);
  const y = to.y + to.height / 2 + (cx - from.x - from.width / 2);
  const straight =
    element.type === "frame" ||
    element.type === "magicframe" ||
    isElbowArrow(element);
  return newElementWith(element, {
    x: element.x + x - cx,
    y: element.y + y - cy,
    ...(!straight && {
      angle: ((element.angle + Math.PI / 2) %
        (Math.PI * 2)) as ExcalidrawElement["angle"],
    }),
  });
};

/** The drawing without what is on a page; the page stays. */
export const clearPage = (
  elements: readonly ExcalidrawElement[],
  { pages }: Pick<Layout, "pages">,
  index: number,
) => {
  const gone = new Set(sortByPage(elements, pages)[index]);
  return elements.map((element) =>
    gone.has(element) ? newElementWith(element, { isDeleted: true }) : element,
  );
};

const turned = (page: Page): Page => ({
  ...page,
  width: page.height,
  height: page.width,
  background:
    page.background.kind === "pdf"
      ? {
          ...page.background,
          rotation: ((page.background.rotation + 90) % 360) as Rotation,
        }
      : page.background,
});

/**
 * The drawing with its pages as in `steps`, and where each page is then.
 * Pages that aren't among the steps are deleted, with what is on them.
 */
export const arrangePages = (
  elements: readonly ExcalidrawElement[],
  { pages }: Pick<Layout, "pages">,
  steps: readonly Step[],
): { elements: ExcalidrawElement[]; pages: Page[] } => {
  const onPage = sortByPage(elements, pages);
  const elementsMap = arrayToMap(elements) as ElementsMap;
  const middle = pages[0].x + pages[0].width / 2;
  let { y } = pages[0];

  const changed = new Map<string, ExcalidrawElement>();
  const added: ExcalidrawElement[] = [];
  const copies: ExcalidrawElement[] = [];
  const result: Page[] = [];
  const kept = new Set<number>();

  for (const step of steps) {
    const from = step === "blank" ? null : pages[step.page];
    const turn = step !== "blank" && !!step.turn;
    const base = from ? (turn ? turned(from) : from) : { ...BLANK, id: null };
    const to: Page = { ...base, x: middle - base.width / 2, y };
    y += to.height + PAGE_GAP;

    let content = step === "blank" ? [] : onPage[step.page];
    let record = from?.id ? elementsMap.get(from.id)! : null;
    const copy = step !== "blank" && !!step.copy;
    if (copy) {
      to.bookmark = false;
      record = null;
      content = duplicateElements({
        type: "everything",
        elements: content,
      }).duplicatedElements;
      if (from!.background.kind === "picture") {
        [record] = duplicateElements({
          type: "everything",
          elements: [elementsMap.get(from!.id!)!],
        }).duplicatedElements;
      }
    } else if (step !== "blank") {
      kept.add(step.page);
    }

    const map = copy ? (arrayToMap(content) as ElementsMap) : elementsMap;
    for (const element of content) {
      const next = carry(element, from!, to, turn, map);
      if (copy) {
        copies.push(next);
      } else {
        changed.set(element.id, next);
      }
    }
    if (record) {
      const next =
        to.background.kind === "picture"
          ? newElementWith(record, { x: to.x, y: to.y })
          : newElementWith(record, {
              x: to.x,
              y: to.y,
              width: to.width,
              height: to.height,
              points: [
                [0, 0],
                [to.width, to.height],
              ],
              customData: { ...record.customData, ...writeRecord(to) },
            } as Partial<ExcalidrawElement>);
      to.id = record.id;
      if (copy) {
        added.push(next);
      } else {
        changed.set(record.id, next);
      }
    } else {
      const [element] = createPages([to]);
      to.id = element.id;
      added.push(element);
    }
    result.push(to);
  }

  pages.forEach((page, i) => {
    if (!kept.has(i)) {
      for (const element of [
        ...onPage[i],
        ...(page.id ? [elementsMap.get(page.id)!] : []),
      ]) {
        changed.set(element.id, newElementWith(element, { isDeleted: true }));
      }
    }
  });
  return {
    elements: [
      ...added,
      ...elements.map((element) => changed.get(element.id) ?? element),
      ...copies,
    ],
    pages: result,
  };
};
