import type { ExcalidrawElement } from "@excalidraw/element/types";

import { withGround } from "./makePlayable";

const drawn = (id: string, type: string, box: readonly number[]) => {
  const [x, y, width, height] = box;
  return {
    ...{ id, type, x, y, width, height, angle: 0, isDeleted: false },
    ...{ groupIds: [], frameId: null, version: 1, versionNonce: 1 },
    ...{ strokeWidth: 2, roughness: 0, seed: 1, roundness: null },
    ...{ strokeStyle: "solid", fillStyle: "solid", opacity: 100 },
    ...{ strokeColor: "#1e1e1e", backgroundColor: "transparent" },
    ...(type === "line" && {
      points: [
        [0, 0],
        [width, height],
      ],
    }),
  } as unknown as ExcalidrawElement;
};

describe("a scene of plain things", () => {
  it("is of what is chosen, what it touches and what it falls on", () => {
    const ball = drawn("ball", "ellipse", [100, 100, 40, 40]);
    const all = [
      ball,
      drawn("beside", "rectangle", [145, 100, 40, 40]),
      drawn("floor", "line", [0, 500, 400, 0]),
      drawn("far", "rectangle", [900, 100, 40, 40]),
      drawn("above", "rectangle", [100, 0, 40, 40]),
      drawn("written", "freedraw", [100, 300, 40, 40]),
      drawn("words", "text", [100, 350, 40, 40]),
    ];
    const ids = (chosen: ExcalidrawElement[]) =>
      withGround(chosen, all).map(({ id }) => id);
    expect(ids([ball])).toEqual(["ball", "beside", "floor"]);
    expect(ids([all[3]])).toEqual(["far"]);
  });
});
