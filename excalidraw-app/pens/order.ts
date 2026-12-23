/** Selected writing in front of all else or behind it, and a copy of it. */
import { newElementWith } from "@excalidraw/excalidraw";
import {
  duplicateElements,
  moveAllLeft,
  moveAllRight,
  syncInvalidIndicesImmutable,
} from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readRecord } from "../pages/record";

type Selected = Readonly<Record<string, true>>;

/** how far the copy is from what was copied, in the drawing */
const BESIDE = 24;

/** The elements get their place in new objects: the old ones are for undo. */
const placed = (elements: readonly ExcalidrawElement[]) => [
  ...(syncInvalidIndicesImmutable(elements)?.values() ?? elements),
];

export const moveTo = (
  end: "front" | "back",
  elements: readonly ExcalidrawElement[],
  selected: Selected,
) => {
  const move = end === "front" ? moveAllRight : moveAllLeft;
  // the editor moves the objects it gets
  const moved = move(
    elements.map((element) =>
      selected[element.id] ? newElementWith(element, {}, true) : element,
    ),
    { selectedElementIds: selected, editingGroupId: null },
  );
  // behind the page's picture nobody would see it
  const isPage = (element: ExcalidrawElement) =>
    readRecord(element)?.background.kind === "picture";
  return end === "back" && moved.some(isPage)
    ? placed([
        ...moved.filter(isPage),
        ...moved.filter((element) => !isPage(element)),
      ])
    : [...moved];
};

export const copyBeside = (
  elements: readonly ExcalidrawElement[],
  selected: Selected,
) => {
  const { elementsWithDuplicates, duplicatedElements } = duplicateElements({
    type: "in-place",
    elements,
    idsOfElementsToDuplicate: new Map(
      elements
        .filter((element) => selected[element.id] && !element.isDeleted)
        .map((element) => [element.id, element]),
    ),
    appState: { editingGroupId: null, selectedGroupIds: {} },
    randomizeSeed: true,
    overrides: ({ origElement }) => ({
      x: origElement.x + BESIDE,
      y: origElement.y + BESIDE,
    }),
  });
  return {
    elements: placed(elementsWithDuplicates),
    copies: Object.fromEntries(
      duplicatedElements.map(({ id }) => [id, true as const]),
    ),
  };
};
