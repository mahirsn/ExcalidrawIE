/** Drawn things that light comes from, and that bend it or give it back. */
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useEffect } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import "../physics/physics.scss";

import { openLight } from "./layer";

export const Optics = ({
  excalidrawAPI: api,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => {
  const { container } = useExcalidrawContainer();
  useEffect(
    () => (api && container ? openLight(api, container) : undefined),
    [api, container],
  );
  return null;
};
