/** How the selected thing moves: the same rules as beside a simulation. */
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useState } from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { usePhysicsMessages } from "../physics/messages";
import { RulesPanel } from "../physics/RulesPanel";
import { findScene } from "../physics/scene";
import { withRules } from "../physics/setRules";
import { isPart, partsOf } from "../scenes/model";
import { physicsOf } from "../scenes/things";

/** units around it in which something may hold it, and how many of them */
const NEAR = 200;
const MOST = 150;

const isNear = (one: ExcalidrawElement, other: ExcalidrawElement) =>
  one.x < other.x + other.width + NEAR &&
  other.x < one.x + one.width + NEAR &&
  one.y < other.y + other.height + NEAR &&
  other.y < one.y + one.height + NEAR;

export const MechanicsPanel = ({
  api,
  hint,
  onMake,
}: {
  api: ExcalidrawImperativeAPI;
  /** said when nothing is selected, or too much */
  hint: string;
  onMake?: { label: string; make: (id: string) => void };
}) => {
  const m = usePhysicsMessages();
  const { selectedElementIds } = useUIAppState();
  const [, again] = useState(0);
  const elements = api.getSceneElements();
  const chosen = elements.filter(({ id }) => selectedElementIds[id]);
  const own = chosen[0];
  const around = !own
    ? []
    : isPart(own) && own.frameId
    ? partsOf(elements, own.frameId)
    : elements
        .filter(
          (element) =>
            element === own ||
            (element.frameId === own.frameId && isNear(element, own)),
        )
        .slice(0, MOST);
  const scene = !own
    ? null
    : isPart(own)
    ? physicsOf(around)
    : findScene(
        around,
        Object.fromEntries(around.map(({ id }) => [id, true])),
        MOST,
      );
  const isChosen = (id: string) => !!selectedElementIds[id];
  // a group is one thing
  const body = scene?.bodies.find(({ ids }) => ids.some(isChosen));
  const id = body
    ? chosen.every((one) => body.ids.includes(one.id))
      ? body.ids[0]
      : null
    : chosen.length === 1
    ? own.id
    : null;
  if (!scene || id === null) {
    return (
      <div className="mms-physics__rules">
        <span>{hint}</span>
      </div>
    );
  }
  return (
    <>
      <RulesPanel
        scene={scene}
        id={id}
        messages={m}
        onChange={(rules) => {
          api.updateScene({
            elements: withRules(
              api.getSceneElementsIncludingDeleted(),
              [id],
              rules,
            ),
            captureUpdate: CaptureUpdateAction.IMMEDIATELY,
          });
          again((count) => count + 1);
        }}
      />
      {onMake && (
        <div>
          <button type="button" data-make onClick={() => onMake.make(id)}>
            {onMake.label}
          </button>
        </div>
      )}
    </>
  );
};
