/** Makes a scene of a thing that moves and of all that moves with it. */
import { getCommonBounds } from "@excalidraw/element";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { unitsOf } from "../behaviors/play";
import { convertToScene } from "../scenes/convert";
import {
  isInteractTool,
  toggleInteractTool,
} from "../simulations/interactTool";
import { readCircuit } from "../circuits/model";
import { readGas } from "../gas/model";
import { readHeat } from "../heat/model";
import { readWave } from "../waves/model";

import { namesIn, readAnimation } from "./model";

export const makePlayable = (
  api: ExcalidrawImperativeAPI,
  id: string,
  name: string,
) => {
  const elements = api.getSceneElements();
  const own = elements.find((element) => element.id === id);
  const frame = elements.find((element) => element.id === own?.frameId);
  const beside = elements.filter(({ frameId }) => !frameId);
  const { keys, members } = unitsOf(beside);
  const moving = beside.filter((element) => readAnimation(element).length);
  // with what they follow and go along with
  // water, and all that is in it
  // or a box, and all the gas in it
  const isWater =
    !!own && (readWave(own)?.is === "tank" || readGas(own)?.is === "box");
  // a string, and what lies beside it to measure it
  const isString = !!own && readWave(own)?.is === "string";
  const [left, top, right, bottom] = own
    ? getCommonBounds([own])
    : [0, 0, 0, 0];
  const onString = isString
    ? beside.filter((element) => {
        const [x1, y1, x2, y2] = getCommonBounds([element]);
        return (
          element === own ||
          (readWave(element)?.is === "probe" &&
            x2 >= left &&
            x1 <= right &&
            y2 >= top - 100 &&
            y1 <= bottom + 100)
        );
      })
    : [];
  // all of a circuit: its parts, and every line that may be a wire
  const inCircuit =
    own && readCircuit(own)
      ? beside.filter(
          (element) =>
            readCircuit(element) ||
            element.type === "line" ||
            element.type === "arrow",
        )
      : [];
  // all that heat goes through: one is close to another
  const warm = own && readHeat(own) ? [own] : [];
  for (const one of warm) {
    const [x1, y1, x2, y2] = getCommonBounds([one]);
    for (const other of beside) {
      if (!warm.includes(other) && readHeat(other)) {
        const [a1, b1, a2, b2] = getCommonBounds([other]);
        if (a1 <= x2 + 12 && a2 >= x1 - 12 && b1 <= y2 + 12 && b2 >= y1 - 12) {
          warm.push(other);
        }
      }
    }
  }
  const inWater = isWater
    ? beside.filter((element) => {
        const [x1, y1, x2, y2] = getCommonBounds([element]);
        return (
          x2 >= own.x &&
          y2 >= own.y &&
          x1 <= own.x + own.width &&
          y1 <= own.y + own.height
        );
      })
    : [];
  const wanted = moving.flatMap((element) => [
    element.id,
    ...readAnimation(element).flatMap(namesIn),
  ]);
  const ids = [
    ...wanted,
    ...[...inWater, ...onString, ...inCircuit, ...warm].map(
      (element) => element.id,
    ),
  ].flatMap((one) =>
    (members.get(keys.get(one) ?? "") ?? []).map((element) => element.id),
  );
  const made = convertToScene(
    api,
    Object.fromEntries((frame ? [frame.id] : ids).map((one) => [one, true])),
    name,
  );
  if (made && !isInteractTool(api.getAppState().activeTool)) {
    toggleInteractTool(api);
  }
  return made;
};
