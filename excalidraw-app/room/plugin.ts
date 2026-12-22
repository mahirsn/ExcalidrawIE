import path from "path";

import type { Plugin } from "vite";

const SERVER = "https://draw.mahirsn.net";

const app = path.resolve(__dirname, "..");
const firebase = path.join(app, "data/firebase.ts");
const storage = path.join(app, "room/storage.ts");
// exports to Excalidraw's own service, which reads from its Firebase
const plusExport = path.join(app, "components/ExportToExcalidrawPlus.tsx");

/**
 * Points live collaboration at our server (server/room) without changing
 * Excalidraw's files: imports of `data/firebase` get `room/storage` instead.
 */
export const roomServerPlugin = (): Plugin => {
  let replaced = false;
  return {
    name: "mms-room-server",
    enforce: "pre",
    apply: "build",
    config() {
      process.env.VITE_APP_WS_SERVER_URL ||= SERVER;
    },
    async resolveId(source, importer, options) {
      if (!/(^|\/)firebase$/.test(source) || !importer) {
        return null;
      }
      const from = importer.split("?")[0];
      if (from === storage || from === plusExport) {
        return null;
      }
      const resolved = await this.resolve(source, importer, {
        ...options,
        skipSelf: true,
      });
      if (resolved?.id !== firebase) {
        return resolved;
      }
      replaced = true;
      return storage;
    },
    buildEnd(error) {
      if (!error && !replaced) {
        this.error("data/firebase moved: live collaboration needs a look");
      }
    },
  };
};
