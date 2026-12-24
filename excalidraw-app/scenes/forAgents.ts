/**
 * What the server for agents shares with the app, so that both agree on what
 * a control is, how it is drawn and what can be bound. It is bundled for it
 * (`npm run build` in server/mcp) and must not need a browser.
 */
export { LIMITS } from "../physics/rules";
export {
  DISPLAYS,
  drawnKey,
  GRAPH_COLORS,
  KINDS,
  layOut,
  NUMERIC,
  readControl,
  renamedPlaces,
  sizeOf,
  writeControl,
} from "./controls";
export { tellCapabilities } from "./capabilities";
export { mechanismOf } from "./kind";
export { findProperty, PROPERTIES, propertiesOf } from "./properties";
export { createSession } from "./session";
export { validateAll } from "./validations";
