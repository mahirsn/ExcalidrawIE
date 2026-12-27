/** Makes a scene of a thing that moves and of all that moves with it. */
import { getCommonBounds } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { unitsOf } from "../behaviors/play";
import { convertToScene } from "../scenes/convert";
import {
  isInteractTool,
  toggleInteractTool,
} from "../simulations/interactTool";
import { readCircuit } from "../circuits/model";
import { readGas } from "../gas/model";
import { ownHeat, readHeat } from "../heat/model";
import { joinedIn } from "../vessels/model";
import { readWave } from "../waves/model";

import { namesIn, readAnimation } from "./model";

/** units: as near as matter has to be to conduct, and a little more */
const TOUCHES = 10;

/** units below a thing, in which it still finds what it falls on */
const FALLS = 800;
const PLAIN = ["rectangle", "ellipse", "diamond", "line", "arrow"];

/** What is chosen, what touches it, and what is below for it to fall on. */
export const withGround = (
  chosen: readonly ExcalidrawElement[],
  beside: readonly ExcalidrawElement[],
) => {
  const all = [...chosen];
  // the list grows while it is gone through
  for (const one of all) {
    const [x1, y1, x2, y2] = getCommonBounds([one]);
    for (const other of beside) {
      if (all.includes(other) || !PLAIN.includes(other.type)) {
        continue;
      }
      const [a1, b1, a2, b2] = getCommonBounds([other]);
      const isBelow =
        chosen.includes(one) &&
        a1 <= x2 &&
        a2 >= x1 &&
        b1 >= y1 &&
        b1 <= y2 + FALLS;
      const isTouched =
        a1 <= x2 + TOUCHES &&
        a2 >= x1 - TOUCHES &&
        b1 <= y2 + TOUCHES &&
        b2 >= y1 - TOUCHES;
      if (isBelow || isTouched) {
        all.push(other);
      }
    }
  }
  return all;
};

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
  // all of a circuit: its parts, every line that may be a wire, and what is
  // of some matter and touches one of them, or another such thing
  const isJoined = (a: ExcalidrawElement, b: ExcalidrawElement) => {
    const [x1, y1, x2, y2] = getCommonBounds([a]);
    const [u1, v1, u2, v2] = getCommonBounds([b]);
    return (
      u1 <= x2 + TOUCHES &&
      u2 >= x1 - TOUCHES &&
      v1 <= y2 + TOUCHES &&
      v2 >= y1 - TOUCHES
    );
  };
  const parts = beside.filter((element) => readCircuit(element));
  const wired = [
    ...parts,
    ...beside.filter(
      (element) =>
        !readCircuit(element) && ["line", "arrow"].includes(element.type),
    ),
  ];
  // the list grows while it is gone through
  for (const one of parts.length ? wired : []) {
    for (const other of beside) {
      if (
        other.customData?.matter &&
        !wired.includes(other) &&
        isJoined(one, other)
      ) {
        wired.push(other);
      }
    }
  }
  const inCircuit =
    own &&
    parts.length &&
    (readCircuit(own) || (own.customData?.matter && wired.includes(own)))
      ? wired
      : [];
  // all that heat goes through: one is close to another
  // or that is in one liquid, or is about to fall into it
  // or all vessels that pipes join
  const { vessels, pipes } = joinedIn(beside);
  const joined = new Set([...vessels, ...pipes].map(({ element }) => element));
  const isVessel = !!own && joined.has(own);
  const isMatter = !isVessel && !!own?.customData?.matter;
  const near = isMatter ? 150 : isVessel ? 20 : 12;
  const isOne = (element: ExcalidrawElement) =>
    isVessel
      ? joined.has(element)
      : !!readHeat(element) ||
        (isMatter &&
          !!(element.customData?.physics ?? element.customData?.optics));
  const warm = own && (ownHeat(own) || isMatter || isVessel) ? [own] : [];
  for (const one of warm) {
    const [x1, y1, x2, y2] = getCommonBounds([one]);
    for (const other of beside) {
      if (!warm.includes(other) && isOne(other)) {
        const [a1, b1, a2, b2] = getCommonBounds([other]);
        if (
          a1 <= x2 + near &&
          a2 >= x1 - near &&
          b1 <= y2 + near &&
          b2 >= y1 - near
        ) {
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
  const found = [
    ...wanted,
    ...[...inWater, ...onString, ...inCircuit, ...warm].map(
      (element) => element.id,
    ),
  ];
  const { selectedElementIds } = api.getAppState();
  // nobody said anything special of it: it is a body like others
  const plain =
    own && !found.includes(own.id)
      ? withGround(
          beside.filter(
            (element) => element === own || selectedElementIds[element.id],
          ),
          beside,
        ).map((element) => element.id)
      : [];
  const ids = [...found, ...plain].flatMap((one) =>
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
