import type { ExcalidrawProps } from "@excalidraw/excalidraw/types";

import { isSimulationElement } from "./model";
import { buildSimSrcDoc, SIM_ALLOW, SIM_SANDBOX, svgToHtml } from "./srcdoc";

import type { SimulationData } from "./model";

// the document is rebuilt only when the simulation's data object changes
const srcDocs = new WeakMap<SimulationData, string>();

const srcDocOf = (data: SimulationData) => {
  let doc = srcDocs.get(data);
  if (doc === undefined) {
    doc = buildSimSrcDoc(
      data.format === "svg" ? svgToHtml(data.source) : data.source,
    );
    srcDocs.set(data, doc);
  }
  return doc;
};

/**
 * Simulations render in a sandboxed frame of their own instead of the
 * editor's embed frame (which allows same-origin content, popups and forms).
 * Other embeds fall through to the editor (null).
 */
export const renderSimulationEmbeddable: Required<ExcalidrawProps>["renderEmbeddable"] =
  (element) => {
    if (!isSimulationElement(element)) {
      return null;
    }
    const data = element.customData.simulation;
    return (
      <iframe
        className="excalidraw__embeddable mms-simulation"
        title={data.title}
        srcDoc={srcDocOf(data)}
        sandbox={SIM_SANDBOX}
        allow={SIM_ALLOW}
        referrerPolicy="no-referrer"
        scrolling="no"
      />
    );
  };
