import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { newEmbeddableElement } from "@excalidraw/element";
import { randomId } from "@excalidraw/common";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { simLink } from "./model";

import type { SimulationData } from "./model";

/**
 * Adds simulations at the middle of the visible canvas, 4:3 and as wide as
 * fits (240 to 560 units), each next one a little lower and to the right,
 * and selects them.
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

  const created = sims.map((data, i) =>
    newEmbeddableElement({
      type: "embeddable",
      x: Math.round(centerX - width / 2 + i * 24),
      y: Math.round(centerY - height / 2 + i * 24),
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
};
