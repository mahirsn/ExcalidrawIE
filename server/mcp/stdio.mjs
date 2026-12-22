#!/usr/bin/env node
/**
 * For an agent on this computer: `node stdio.mjs <link of the session>`. The
 * key in the link stays here, and the server only sees encrypted data.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { Note, parseLink } from "./note.mjs";
import { createServer } from "./tools.mjs";

const link = process.argv[2] ?? process.env.MMSCALIDRAW_LINK;
let open = null;

const server = createServer(() => {
  open ??= new Note(parseLink(link)).open().catch((error) => {
    open = null;
    throw error;
  });
  return open;
});
await server.connect(new StdioServerTransport());
process.stdin.on("end", () => process.exit(0));
