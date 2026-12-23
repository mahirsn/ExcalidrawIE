import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { io } from "socket.io-client";

import { createStore } from "./store.mjs";

const ORIGIN = "https://app.test";
const URL = "http://127.0.0.1:3977";
const ROOM = "0123456789abcdef0123";
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "room-"));

const start = async () => {
  const child = spawn(process.execPath, ["index.mjs"], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      PORT: "3977",
      STATE_DIRECTORY: dir,
      ORIGINS: ORIGIN,
      MAX_STORED_MB: "2",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await once(child.stdout, "data");
  return child;
};
let server = await start();
test.after(async () => {
  server.kill();
  await fs.rm(dir, { recursive: true });
});

const put = (url, body, headers = {}) =>
  fetch(`${URL}/collab/${url}`, {
    method: "PUT",
    headers: { Origin: ORIGIN, ...headers },
    body,
  });
const next = (socket, event) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ${event}`)), 3000);
    socket.once(event, (...args) => {
      clearTimeout(timer);
      resolve(args);
    });
  });
const connect = (origin = ORIGIN) =>
  io(URL, {
    transports: ["websocket"],
    extraHeaders: { Origin: origin },
    forceNew: true,
    reconnection: false,
  });

test("a scene is only replaced by who has seen it", async () => {
  const url = `scenes/${ROOM}`;
  assert.equal((await fetch(`${URL}/collab/${url}`)).status, 404);
  assert.equal((await put(url, "one")).status, 428);
  const first = await put(url, "one", { "If-None-Match": "*" });
  assert.equal(first.status, 204);
  assert.equal((await put(url, "x", { "If-None-Match": "*" })).status, 412);
  const etag = first.headers.get("etag");
  const both = await Promise.all(
    ["two", "three"].map((body) => put(url, body, { "If-Match": etag })),
  );
  assert.deepEqual(both.map((r) => r.status).sort(), [204, 412]);
  assert.equal(await (await fetch(`${URL}/collab/${url}`)).text(), "two");
});

test("where an agent works is replaced each time, and small", async () => {
  const url = "agents/0123456789abcdef4567";
  assert.equal((await fetch(`${URL}/collab/${url}`)).status, 404);
  assert.equal((await put(url, "one")).status, 204);
  assert.equal((await put(url, "two")).status, 204);
  assert.equal(await (await fetch(`${URL}/collab/${url}`)).text(), "two");
  assert.equal((await put(url, "x".repeat(2000))).status, 413);
  assert.equal(
    (await put(url, "x", { Origin: "https://other.test" })).status,
    403,
  );
});

test("files stay as they were first saved", async () => {
  const url = `files/rooms/${ROOM}/aaaaaaaaaaaa`;
  assert.equal((await put(url, "image")).status, 204);
  assert.equal((await put(url, "other")).status, 204);
  assert.equal(await (await fetch(`${URL}/collab/${url}`)).text(), "image");
});

test("limits", async () => {
  const headers = { Origin: "https://other.test", "If-None-Match": "*" };
  assert.equal((await put(`scenes/${ROOM}x`, "x", headers)).status, 403);
  for (const url of ["scenes/..%2f..%2fetc", "files/other/aaaaaaaa/aaaaaaaa"]) {
    assert.equal((await put(url, "x")).status, 404);
  }
  const big = Buffer.alloc(1.5 * 1024 * 1024);
  const file = (id) => `files/shareLinks/${ROOM}/${id}`;
  assert.equal((await put(file("bbbbbbbb"), big)).status, 204);
  assert.equal((await put(file("cccccccc"), big)).status, 507);
  const tooBig = await put(file("dddddddd"), Buffer.alloc(7e6)).catch(
    () => null,
  );
  assert.ok(!tooBig || tooBig.status === 413);
  assert.equal((await fetch(`${URL}/collab/${file("dddddddd")}`)).status, 404);
  const [error] = await next(connect("https://other.test"), "connect_error");
  assert.ok(error);
});

test("a room relays between its members only", async () => {
  const [a, b, stranger] = [connect(), connect(), connect()];
  await Promise.all([a, b, stranger].map((s) => next(s, "init-room")));
  a.emit("join-room", ROOM);
  await next(a, "first-in-room");
  const joined = next(a, "new-user");
  b.emit("join-room", ROOM);
  assert.deepEqual(await joined, [b.id]);

  let leaked = false;
  a.on("client-broadcast", (data) => (leaked ||= String(data) === "stranger"));
  stranger.emit(
    "server-broadcast",
    ROOM,
    Buffer.from("stranger"),
    Buffer.from("iv"),
  );
  const received = next(b, "client-broadcast");
  a.emit("server-broadcast", ROOM, Buffer.from("hello"), Buffer.from("iv"));
  assert.deepEqual((await received).map(String), ["hello", "iv"]);

  const direct = next(b, "client-broadcast");
  stranger.emit("server-broadcast", b.id, Buffer.from("no"), Buffer.from("iv"));
  await new Promise((resolve) => setTimeout(resolve, 100));
  a.emit("server-broadcast", b.id, Buffer.from("scene"), Buffer.from("iv"));
  assert.equal(String((await direct)[0]), "scene");

  const followed = next(a, "user-follow-room-change");
  b.emit("user-follow", { userToFollow: { socketId: a.id }, action: "FOLLOW" });
  assert.deepEqual(await followed, [[b.id]]);
  const bounds = next(b, "client-broadcast");
  a.emit(
    "server-volatile-broadcast",
    `follow@${a.id}`,
    Buffer.from("bounds"),
    Buffer.from("iv"),
  );
  assert.equal(String((await bounds)[0]), "bounds");

  const left = Promise.all([
    next(a, "room-user-change"),
    next(a, "broadcast-unfollow"),
  ]);
  b.close();
  assert.deepEqual((await left)[0], [[a.id]]);
  assert.equal(leaked, false);
  a.close();
  stranger.close();
});

test("rooms nobody opens go, with their files", async (t) => {
  const place = await fs.mkdtemp(path.join(os.tmpdir(), "rooms-"));
  t.after(() => fs.rm(place, { recursive: true }));
  const store = await createStore(place, 100);
  const names = ["unused01", "opened01", "within01", "newfile1"].flatMap(
    (room) => [`scenes/${room}`, `files/rooms/${room}/aaaaaaaa`],
  );
  names.push("files/rooms/nodrawing/aaaaaaaa", "files/shareLinks/x/aaaaaaaa");
  const old = new Date(Date.now() - 1e9);
  for (const name of names) {
    await store.write(name, Buffer.from("12345678"), {});
    await fs.utimes(path.join(place, name), old, old);
  }
  const more = Buffer.alloc(40);
  assert.equal((await store.write("scenes/more", more, {})).status, 507);
  await store.touch("scenes/opened01");
  await store.touch("scenes/missing1");
  const now = new Date();
  await fs.utimes(path.join(place, names[7]), now, now);
  const count = await store.expire(Date.now() - 1e8, (r) => r === "within01");
  assert.equal(count, 2);
  const left = await Promise.all(names.map((name) => store.read(name)));
  assert.deepEqual(
    names.filter((_, i) => left[i]),
    [...names.slice(2, 8), names[9]],
  );
  assert.equal((await store.write("scenes/more", more, {})).status, 204);
});

test("what is saved outlives a restart", async () => {
  server.kill();
  await once(server, "exit");
  server = await start();
  const saved = await fetch(`${URL}/collab/scenes/${ROOM}`);
  assert.equal(await saved.text(), "two");
});
