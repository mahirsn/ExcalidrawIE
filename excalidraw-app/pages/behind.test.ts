import { newElement, syncInvalidIndices } from "@excalidraw/element";
import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { keepBehind } from "./behind";

const box = (id: string, more: object = {}) =>
  ({
    ...newElement({ type: "rectangle", x: 0, y: 0, width: 10, height: 10 }),
    id,
    ...more,
  } as ExcalidrawElement);
const page = (id: string) =>
  box(id, { type: "image", customData: { mmsPage: true } });

const ids = (elements: readonly ExcalidrawElement[]) =>
  elements.map(({ id }) => id).join("");

describe("what is sent behind the picture of a page", () => {
  it("comes above the pages again, in its order", () => {
    const all = syncInvalidIndices([
      box("a"),
      page("P"),
      box("b"),
      page("Q"),
      box("c"),
    ]);
    const next = keepBehind(all)!;
    expect(ids(next)).toBe("PQabc");
    expect(
      next.every(({ index }, i) => i === 0 || index! > next[i - 1].index!),
    ).toBe(true);
    expect(keepBehind(next)).toBe(null);
  });

  it("is nothing when the pages are behind, or there are none", () => {
    const gone = box("x", { isDeleted: true });
    expect(keepBehind(syncInvalidIndices([gone, page("P"), box("a")]))).toBe(
      null,
    );
    expect(keepBehind([box("a"), box("b")])).toBe(null);
    expect(keepBehind([])).toBe(null);
  });
});
