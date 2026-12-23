/**
 * Live collaboration for mmscalidraw: relays what the members of a room send
 * each other (the protocol of https://github.com/excalidraw/excalidraw-room,
 * MIT) and keeps the rooms' drawings and images. Everything arrives encrypted;
 * the key is in the part of the link that browsers never send.
 */
import http from "node:http";

import { Server } from "socket.io";

import { createStore } from "./store.mjs";

const MB = 1024 * 1024;
const DAY = 24 * 60 * 60 * 1000;
const MAX_SCENE = 10 * MB;
const MAX_FILE = 6 * MB; // the app stops at 4 MB, before encryption

const {
  HOST = "127.0.0.1",
  PORT = "3002",
  STATE_DIRECTORY = "room-data",
  ORIGINS = "",
  MAX_STORED_MB = "5120",
  KEEP_DAYS = "180",
} = process.env;

const origins = ORIGINS.split(",").filter(Boolean);
const isAllowed = (origin) => !origins.length || origins.includes(origin);

const store = await createStore(STATE_DIRECTORY, Number(MAX_STORED_MB) * MB);

const MAX_AGENT = 1024;
/** which drawing somebody's agent works on; encrypted like all the rest */
const AGENT = /^\/collab\/agents\/([\w-]{16,64})$/;
const SCENE = /^\/collab\/scenes\/([\w-]{8,64})$/;
const FILE =
  /^\/collab\/files\/(rooms|shareLinks)\/([\w-]{8,64})\/([\w-]{8,64})$/;

const readBody = async (req, limit) => {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

const handle = async (req, res) => {
  const { origin } = req.headers;
  if (origin && isAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Expose-Headers", "ETag");
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const end = (status) => res.writeHead(status).end();

  const scene = SCENE.exec(req.url);
  const file = FILE.exec(req.url.replace(/\?.*$/, ""));
  const agent = AGENT.exec(req.url);
  if (!scene && !file && !agent) {
    return end(404);
  }
  const name = agent
    ? `agents/${agent[1]}`
    : scene
    ? `scenes/${scene[1]}`
    : `files/${file[1]}/${file[2]}/${file[3]}`;

  if (req.method === "GET") {
    const stored = await store.read(name);
    if (!stored) {
      return end(404);
    }
    if (!file) {
      await store.touch(name);
    }
    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": stored.body.length,
      "Cache-Control": !file ? "no-store" : "private, max-age=31536000",
      ETag: stored.etag,
    });
    return res.end(stored.body);
  }
  if (!isAllowed(origin)) {
    return end(403);
  }
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET, PUT");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, If-Match, If-None-Match",
    );
    res.setHeader("Access-Control-Max-Age", "86400");
    return end(204);
  }
  if (req.method !== "PUT") {
    return end(405);
  }
  const body = await readBody(
    req,
    agent ? MAX_AGENT : scene ? MAX_SCENE : MAX_FILE,
  );
  if (!body) {
    res.setHeader("Connection", "close");
    return end(413);
  }
  const ifMatch = req.headers["if-match"];
  if (scene && !ifMatch && req.headers["if-none-match"] !== "*") {
    return end(428); // a scene is never replaced unseen
  }
  const { status, etag } = await store.write(
    name,
    body,
    agent
      ? {} // the last one counts
      : scene
      ? { ifMatch, ifNoneMatch: ifMatch ? "" : "*" }
      : { ifNoneMatch: "*" },
  );
  if (etag) {
    res.setHeader("ETag", etag);
  }
  // a file's name comes from its content: it is there already
  return end(file && status === 412 ? 204 : status);
};

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    if (error.code !== "ECONNRESET") {
      console.error(error);
    }
    if (!res.headersSent) {
      res.writeHead(500);
    }
    res.end();
  });
});

const io = new Server(server, {
  cors: { origin: origins.length ? origins : true },
  allowRequest: (req, answer) => answer(null, isAllowed(req.headers.origin)),
  maxHttpBufferSize: MAX_SCENE,
  // a phone that sleeps is gone after 20 seconds instead of 45
  pingInterval: 10_000,
  pingTimeout: 10_000,
  serveClient: false,
});

const isId = (value) =>
  typeof value === "string" && /^[\w-]{1,64}$/.test(value);
const members = (room) => [...(io.sockets.adapter.rooms.get(room) ?? [])];
const followers = (id) => `follow@${id}`;

io.on("connection", (socket) => {
  socket.emit("init-room");

  socket.on("join-room", async (room) => {
    if (!isId(room)) {
      return;
    }
    await socket.join(room);
    store.touch(`scenes/${room}`).catch((error) => console.error(error));
    if (members(room).length <= 1) {
      socket.emit("first-in-room");
    } else {
      socket.to(room).emit("new-user", socket.id);
    }
    io.in(room).emit("room-user-change", members(room));
  });

  // who is new in a room is sent the drawing directly, by connection id
  const isRoommate = (id) => {
    const other = io.sockets.sockets.get(id);
    return [...(other?.rooms ?? [])].some(
      (room) => room !== id && socket.rooms.has(room),
    );
  };
  const relay = (from) => (room, data, iv) => {
    if (
      socket.rooms.has(room) ||
      room === followers(socket.id) ||
      isRoommate(room)
    ) {
      from().to(room).emit("client-broadcast", data, iv);
    }
  };
  socket.on(
    "server-broadcast",
    relay(() => socket.broadcast),
  );
  socket.on(
    "server-volatile-broadcast",
    relay(() => socket.volatile.broadcast),
  );

  socket.on("user-follow", async (payload) => {
    const id = payload?.userToFollow?.socketId;
    if (!isId(id)) {
      return;
    }
    if (payload.action === "FOLLOW") {
      await socket.join(followers(id));
    } else if (payload.action === "UNFOLLOW") {
      await socket.leave(followers(id));
    }
    io.to(id).emit("user-follow-room-change", members(followers(id)));
  });

  socket.on("disconnecting", () => {
    for (const room of socket.rooms) {
      const others = members(room).filter((id) => id !== socket.id);
      if (room.startsWith("follow@")) {
        if (!others.length) {
          io.to(room.slice("follow@".length)).emit("broadcast-unfollow");
        }
      } else if (others.length) {
        socket.to(room).emit("room-user-change", others);
      }
    }
  });
});

// rooms nobody has opened for so long go; the notes on people's devices stay
const keep = Number(KEEP_DAYS) * DAY;
if (keep > 0) {
  const clean = () =>
    store
      .expire(Date.now() - keep, (room) => members(room).length > 0)
      .then((count) => {
        if (count) {
          // eslint-disable-next-line no-console
          console.log(
            `deleted ${count} rooms not opened for ${KEEP_DAYS} days`,
          );
        }
      })
      .catch((error) => console.error(error));
  void clean();
  setInterval(clean, DAY).unref();
}

server.listen(Number(PORT), HOST, () =>
  // eslint-disable-next-line no-console
  console.log(`listening on ${HOST}:${PORT}`),
);
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    io.close();
    setTimeout(() => process.exit(0), 2000).unref();
  });
}
