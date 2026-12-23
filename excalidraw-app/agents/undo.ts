/**
 * What an agent does joins the person's steps to undo. The editor leaves out
 * whatever comes from others in the room, and an agent works for the person:
 * its server signs what it sends (server/mcp/note.mjs).
 */
import { CaptureUpdateAction } from "@excalidraw/excalidraw";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

type Update = ExcalidrawImperativeAPI["updateScene"];

const isAgents = ({ animateTransforms }: Parameters<Update>[0]) =>
  typeof animateTransforms === "object" &&
  animateTransforms.collaboratorId.startsWith("agent:");

/** Returns how to stop. */
export const recordAgents = (api: ExcalidrawImperativeAPI) => {
  const update = api.updateScene;
  const record = ((scene: Parameters<Update>[0]) =>
    update(
      isAgents(scene)
        ? { ...scene, captureUpdate: CaptureUpdateAction.IMMEDIATELY }
        : scene,
    )) as Update;
  api.updateScene = record;
  return () => {
    if (api.updateScene === record) {
      api.updateScene = update;
    }
  };
};
