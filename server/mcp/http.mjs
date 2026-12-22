/**
 * The same for agents that connect by address: /mcp/<room>/<key>. Here the
 * server does see the key, and so the drawing, while an agent is at work.
 * Nothing of it is written down: addresses must stay out of every log.
 */
import http from "node:http";

import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import { Note } from "./note.mjs";
import { createServer } from "./tools.mjs";

const {
  HOST = "127.0.0.1",
  PORT = "3003",
  ROOM_URL = "http://127.0.0.1:3002",
  ORIGIN = ROOM_URL,
  MAX_NOTES = "30",
  IDLE_SECONDS = "300",
} = process.env;
const PATH = /^\/mcp\/([\w-]{8,64})\/([\w-]{22})\/?$/;
const MAX_BODY = 8 * 1024 * 1024;

/** @type {Map<string, { note: Promise<Note>, usedAt: number }>} */
const notes = new Map();

const close = (name) => {
  const { note } = notes.get(name);
  notes.delete(name);
  note.then((opened) => opened.close()).catch(() => {});
};

const openNote = (roomId, roomKey) => {
  const name = `${roomId}/${roomKey}`;
  let entry = notes.get(name);
  if (!entry) {
    if (notes.size >= Number(MAX_NOTES)) {
      throw new Error(
        "Too many drawings are open: try again in a few minutes.",
      );
    }
    entry = {
      note: new Note({ url: ROOM_URL, origin: ORIGIN, roomId, roomKey }).open(),
    };
    notes.set(name, entry);
    entry.note.catch(() => {
      if (notes.get(name) === entry) {
        notes.delete(name);
      }
    });
  }
  entry.usedAt = Date.now();
  return entry.note;
};

setInterval(() => {
  for (const [name, { usedAt }] of notes) {
    if (Date.now() - usedAt > Number(IDLE_SECONDS) * 1000) {
      close(name);
    }
  }
}, 5000).unref();

const readBody = async (req) => {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) {
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

/** What came and how it went, to find out why an agent can't connect. */
const report = (req, res, message) => {
  const plain = (value) =>
    String(value ?? "-")
      .replace(/[^\w ./()+-]/g, "")
      .slice(0, 60);
  const { method, params } =
    (Array.isArray(message) ? message[0] : message) ?? {};
  // eslint-disable-next-line no-console
  console.log(
    req.method,
    res.statusCode,
    `rpc=${plain(method)}`,
    `client=${plain(params?.clientInfo?.name)}`,
    `version=${plain(
      params?.protocolVersion ?? req.headers["mcp-protocol-version"],
    )}`,
    `origin=${req.headers.origin ? "yes" : "no"}`,
    `agent=${plain(req.headers["user-agent"])}`,
  );
};

const handle = async (req, res) => {
  let message;
  res.on("finish", () => report(req, res, message));
  const end = (status) => res.writeHead(status).end();
  const match = PATH.exec(req.url);
  if (!match) {
    return end(404);
  }
  // agents aren't web pages; one that sends its address must be ours
  if (req.headers.origin && req.headers.origin !== ORIGIN) {
    return end(403);
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return end(405);
  }
  const body = await readBody(req);
  if (!body) {
    res.setHeader("Connection", "close");
    return end(413);
  }
  try {
    message = JSON.parse(body);
  } catch {
    return end(400);
  }
  const server = createServer(() => openNote(match[1], match[2]));
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, message);
};

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    // the message only: a stack or a request may hold an address
    console.error(error.name, String(error.message).replaceAll(req.url, "…"));
    if (!res.headersSent) {
      res.writeHead(500);
    }
    res.end();
  });
});
server.listen(Number(PORT), HOST, () =>
  // eslint-disable-next-line no-console
  console.log(`listening on ${HOST}:${PORT}`),
);
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    [...notes.keys()].forEach(close);
    server.close();
    setTimeout(() => process.exit(0), 1000).unref();
  });
}
