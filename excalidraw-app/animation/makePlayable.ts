/** Makes a scene of a thing that moves and of all that moves with it. */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { unitsOf } from "../behaviors/play";
import { convertToScene } from "../scenes/convert";
import {
  isInteractTool,
  toggleInteractTool,
} from "../simulations/interactTool";

import { namesIn, readAnimation } from "./model";

export const makePlayable = (api: ExcalidrawImperativeAPI, id: string) => {
  const elements = api.getSceneElements();
  const own = elements.find((element) => element.id === id);
  const frame = elements.find((element) => element.id === own?.frameId);
  const beside = elements.filter(({ frameId }) => !frameId);
  const { keys, members } = unitsOf(beside);
  const moving = beside.filter((element) => readAnimation(element).length);
  // with what they follow and go along with
  const wanted = moving.flatMap((element) => [
    element.id,
    ...readAnimation(element).flatMap(namesIn),
  ]);
  const ids = wanted.flatMap((one) =>
    (members.get(keys.get(one) ?? "") ?? []).map((element) => element.id),
  );
  const made = convertToScene(
    api,
    Object.fromEntries((frame ? [frame.id] : ids).map((one) => [one, true])),
    "",
  );
  if (made && !isInteractTool(api.getAppState().activeTool)) {
    toggleInteractTool(api);
  }
  return made;
};
