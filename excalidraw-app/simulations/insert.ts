import { CaptureUpdateAction, getCommonBounds } from "@excalidraw/excalidraw";
import { newEmbeddableElement } from "@excalidraw/element";
import { randomId } from "@excalidraw/common";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { pageAt } from "../pages/pageAt";
import { readRecord } from "../pages/record";
import { freePlace } from "../scenes/place";

import { simLink } from "./model";

import type { SimulationData } from "./model";

/**
 * Adds simulations at the middle of the visible canvas, 4:3 and as wide as
 * fits (240 to 560 units), each next one a little lower and to the right,
 * and selects them. None lies on what is there already.
 */
export const insertSimulations = (
  api: ExcalidrawImperativeAPI,
  sims: readonly SimulationData[],
) => {
  const appState = api.getAppState();
  const zoom = appState.zoom.value;
  const visibleWidth = appState.width / zoom;
  const width = Math.round(Math.max(240, Math.min(560, visibleWidth * 0.8)));
  const height = Math.round(width * 0.75);
  const centerX = -appState.scrollX + appState.width / 2 / zoom;
  const centerY = -appState.scrollY + appState.height / 2 / zoom;

  const start = [
    Math.round(centerX - width / 2),
    Math.round(centerY - height / 2),
  ] as const;
  const spread = 24 * (sims.length - 1);
  const [x, y] = freePlace(
    [...start],
    width + spread,
    height + spread,
    api
      .getSceneElements()
      // paper is there to be written on
      .filter((element) => !readRecord(element))
      .map((element) => getCommonBounds([element])),
    // on a page downwards, or it would leave the paper
    !!pageAt(api, centerX, centerY),
  );
  const created = sims.map((data, i) =>
    newEmbeddableElement({
      type: "embeddable",
      x: x + i * 24,
      y: y + i * 24,
      width,
      height,
      link: simLink(randomId()),
      strokeColor: "transparent",
      backgroundColor: "transparent",
      roundness: null,
      customData: { simulation: data },
    }),
  );

  api.updateScene({
    elements: [...api.getSceneElementsIncludingDeleted(), ...created],
    appState: {
      selectedElementIds: Object.fromEntries(
        created.map((el) => [el.id, true as const]),
      ),
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  if (x !== start[0] || y !== start[1]) {
    api.setViewport({
      target: [x, y, x + width + spread, y + height + spread],
      fit: "scale-down",
      offsets: { ui: true },
    });
  }
};
