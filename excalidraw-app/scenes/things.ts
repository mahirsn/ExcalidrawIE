/** Which parts of a scene are controls, and which are what moves and stays. */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readBehavior } from "../behaviors/model";
import { readRules } from "../physics/rules";
import { findScene } from "../physics/scene";

import { readControl } from "./controls";

const isControlShape = ({ customData }: ExcalidrawElement) =>
  customData?.controlShape === true;
/** A thing that nothing touches and that doesn't fall is only drawn. */
const isOnlyDrawn = (element: ExcalidrawElement) => {
  const { behaves, collides } = readRules(element);
  return (
    collides === false &&
    (behaves === "stays" ||
      (!behaves && (element.type === "line" || element.type === "arrow")))
  );
};

export const controlsOf = (elements: readonly ExcalidrawElement[]) =>
  new Map(
    elements.flatMap((element) => {
      const control = readControl(element.customData);
      return control ? [[element.id, control] as const] : [];
    }),
  );
/** The parts of a scene that aren't controls. */
export const thingsOf = (elements: readonly ExcalidrawElement[]) =>
  elements.filter(
    (element) =>
      !isControlShape(element) &&
      !readControl(element.customData) &&
      // what somebody wrote in the box of a control
      !(
        element.type === "text" &&
        element.containerId &&
        elements.some(
          ({ id, customData }) =>
            id === element.containerId && readControl(customData),
        )
      ),
  );
export const physicsOfThings = (things: readonly ExcalidrawElement[]) => {
  if (
    things.some((element) => readBehavior(element)) &&
    !things.some(({ customData }) => customData?.physics)
  ) {
    // an exercise: its circles are things to be dragged, and don't fall
    return null;
  }
  const falling = things.filter((element) => !isOnlyDrawn(element));
  return findScene(
    falling,
    Object.fromEntries(falling.map(({ id }) => [id, true])),
    falling.length + 1,
  );
};
