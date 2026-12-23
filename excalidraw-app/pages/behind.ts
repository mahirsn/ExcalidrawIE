/** Pictures that are pages stay behind everything: nobody would see it. */
import { syncInvalidIndicesImmutable } from "@excalidraw/element";
import { newElementWith } from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readRecord } from "./record";

const isPicture = (element: ExcalidrawElement) =>
  !element.isDeleted &&
  !!element.customData?.mmsPage &&
  readRecord(element)?.background.kind === "picture";

/** What to change, when something was sent behind a page. */
export const keepBehind = (elements: readonly ExcalidrawElement[]) => {
  const last = elements.findLastIndex(isPicture);
  const before = elements.slice(0, last + 1);
  if (before.every((element) => element.isDeleted || isPicture(element))) {
    return null;
  }
  const order = [
    ...before.filter(isPicture),
    // these get a new place among all, the pages keep theirs
    ...before
      .filter((element) => !isPicture(element))
      .map((element) => newElementWith(element, {}, true)),
    ...elements.slice(last + 1),
  ];
  return [...(syncInvalidIndicesImmutable(order)?.values() ?? order)];
};
