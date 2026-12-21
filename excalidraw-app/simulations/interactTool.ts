import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

/**
 * The interaction mode is the hand tool with a mark: touches on simulations
 * go to them, anywhere else they move the canvas. Every way of choosing a
 * tool drops the mark, which ends the mode.
 */
const MARK = "mms-interact";

type ActiveTool = AppState["activeTool"];

export const isInteractTool = (tool: {
  type: string;
  customType: string | null;
}) => tool.type === "hand" && tool.customType === MARK;

export const toggleInteractTool = (api: ExcalidrawImperativeAPI) => {
  const { activeTool } = api.getAppState();
  if (isInteractTool(activeTool)) {
    const back = activeTool.lastActiveTool?.type;
    api.setActiveTool({ type: back && back !== "custom" ? back : "selection" });
    return;
  }
  api.updateScene({
    appState: {
      activeTool: {
        ...activeTool,
        type: "hand",
        customType: MARK,
        lastActiveTool: activeTool,
      } as unknown as ActiveTool,
      activeEmbeddable: null,
      selectedElementIds: {},
    },
  });
};
