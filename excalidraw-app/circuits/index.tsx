/** Drawn things that a current goes through. */
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useEffect } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import "../physics/physics.scss";

import { openEnds } from "./layer";

export const Circuits = ({
  excalidrawAPI: api,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => {
  const { container } = useExcalidrawContainer();
  useEffect(
    () => (api && container ? openEnds(api, container) : undefined),
    [api, container],
  );
  return null;
};
