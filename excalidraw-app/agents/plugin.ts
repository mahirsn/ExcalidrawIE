import path from "path";

import type { Plugin } from "vite";

const app = path.resolve(__dirname, "..");
const collab = path.join(app, "collab/Collab.tsx");
/** where a message goes that the session doesn't know */
const UNKNOWN = "assertNever(decryptedData, null);";

/** Lets the session hear agents, without changing Excalidraw's files. */
export const agentsPlugin = (): Plugin => {
  let replaced = false;
  return {
    name: "mms-agents",
    enforce: "pre",
    transform(code, id) {
      if (id.split("?")[0] !== collab || code.split(UNKNOWN).length !== 2) {
        return null;
      }
      replaced = true;
      return {
        code: `import { hearAgent } from "../agents/channel";\n${code.replace(
          UNKNOWN,
          `hearAgent(decryptedData, this.portal) || ${UNKNOWN}`,
        )}`,
        map: null,
      };
    },
    buildEnd(error) {
      if (!error && !replaced) {
        this.error("Collab.tsx has changed: agents can't be heard");
      }
    },
  };
};
