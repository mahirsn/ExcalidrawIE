import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import { importKey, packScene, unpackScene } from "./cipher.mjs";
import { Note } from "./note.mjs";

const ORIGIN = "https://app.test";
const ROOMS = "http://127.0.0.1:3978";
const MCP = "http://127.0.0.1:3979/mcp";
const ROOM = "0123456789abcdef0123";
const KEY = "AAAAAAAAAAAAAAAAAAAAAA";
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAAlAAH/v7ZpAAAAAElFTkSuQmCC";
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mcp-"));

const start = async (file, env) => {
  const child = spawn(process.execPath, [file], {
    cwd: import.meta.dirname,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await once(child.stdout, "data");
  test.after(() => child.kill());
};
await start("../room/index.mjs", { PORT: "3978", STATE_DIRECTORY: dir });
await start("http.mjs", {
  PORT: "3979",
  ROOM_URL: ROOMS,
  ORIGIN,
  IDLE_SECONDS: "3",
});

const key = await importKey(KEY);
const stored = async () => {
  const response = await fetch(`${ROOMS}/collab/scenes/${ROOM}`);
  const elements = await unpackScene(
    key,
    Buffer.from(await response.arrayBuffer()),
  );
  return elements.filter((element) => !element.isDeleted);
};
await fetch(`${ROOMS}/collab/scenes/${ROOM}`, {
  method: "PUT",
  headers: { Origin: ORIGIN, "If-None-Match": "*" },
  body: await packScene(key, [
    {
      ...{ id: "first", type: "rectangle", x: 0, y: 0, width: 100, height: 50 },
      ...{ index: "a0", version: 3, versionNonce: 1, updated: Date.now() },
      ...{ isDeleted: false, strokeColor: "#1e1e1e", strokeWidth: 2 },
    },
  ]),
});

const connect = async (transport) => {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(transport);
  test.after(() => client.close());
  return async (name, input = {}) => {
    const result = await client.callTool({ name, arguments: input });
    const { text, data } = result.content.find((c) => c.type !== "image") ?? {};
    if (result.isError) {
      throw new Error(text);
    }
    return { ...JSON.parse(text ?? data), result };
  };
};
const overHttp = (room = ROOM, k = KEY) =>
  connect(new StreamableHTTPClientTransport(new URL(`${MCP}/${room}/${k}`)));

const until = async (condition) => {
  for (let i = 0; i < 60; i++) {
    if (await condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail("didn't happen");
};

test("an agent and a person work on one drawing", async () => {
  // a person, who is there first
  const person = await new Note({
    url: ROOMS,
    roomId: ROOM,
    roomKey: KEY,
    name: "Person",
  }).open();
  test.after(() => person.close());

  const agent = await overHttp();
  const before = await agent("read_note");
  assert.deepEqual(
    before.elements.map(({ id, type }) => [id, type]),
    [["first", "rectangle"]],
  );

  const { ids } = await agent("add_elements", {
    elements: [
      { type: "rectangle", x: 200, y: 0, text: "Merhaba", angle: 90 },
      {
        type: "arrow",
        points: [
          [100, 25],
          [200, 40],
        ],
      },
      {
        type: "freedraw",
        points: [
          [0, 100],
          [20, 120],
          [40, 90],
        ],
      },
    ],
  });
  await until(() => person.elements().length === 5);
  const box = person.get(ids[0]);
  const [bound] = box.boundElements;
  assert.equal(person.get(bound.id).containerId, box.id);
  assert.ok(Math.abs(box.angle - Math.PI / 2) < 1e-9);
  assert.deepEqual(person.get(ids[1]).points, [
    [0, 0],
    [100, 15],
  ]);
  assert.ok(
    person.elements().every(({ index }) => index),
    "all have an order",
  );

  await agent("update_elements", {
    updates: [
      { id: ids[0], x: 300, text: "Selam" },
      { id: "first", backgroundColor: "#ffc9c9" },
    ],
  });
  await until(() => person.get(bound.id).text === "Selam");
  assert.equal(person.get("first").version, 4);
  const label = person.get(bound.id);
  assert.ok(Math.abs(label.x + label.width / 2 - (300 + box.width / 2)) < 1);

  // the person's change reaches the agent
  await person.update([["first", { x: -50 }]]);
  await until(
    async () =>
      (await agent("read_note")).elements.find(({ id }) => id === "first").x ===
      -50,
  );

  await agent("delete_elements", { ids: [ids[0]] });
  await until(() => person.elements().length === 3);
  assert.equal((await stored()).length, 3, "saved as well");
});

const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`);

test("how things move, for a person to start", async () => {
  const agent = await overHttp();
  const { ids } = await agent("add_elements", {
    elements: [
      {
        type: "line",
        points: [
          [0, 9000],
          [0, 9180],
        ],
        physics: { behaves: "spring", stiffness: 40 },
        data: { part: "spring" },
      },
      { type: "ellipse", x: -20, y: 9180, width: 40, height: 40 },
    ],
  });
  const of = async (id) =>
    (await stored()).find((element) => element.id === id).customData;
  assert.deepEqual(await of(ids[0]), {
    data: { part: "spring" },
    physics: { behaves: "spring", stiffness: 40 },
  });
  await agent("update_elements", {
    updates: [
      { id: ids[0], physics: { stiffness: 80 } },
      { id: ids[1], physics: { weight: 3 } },
    ],
  });
  assert.deepEqual((await of(ids[0])).physics, {
    behaves: "spring",
    stiffness: 80,
  });
  assert.equal((await of(ids[0])).data.part, "spring");
  assert.deepEqual(await of(ids[1]), { physics: { weight: 3 } });
  await agent("delete_elements", { ids });
});

test("an exercise: pieces, places and a button", async () => {
  const agent = await overHttp();
  const { ids } = await agent("add_elements", {
    elements: [
      { id: "place", type: "rectangle", x: 0, y: 12000 },
      {
        id: "piece",
        type: "rectangle",
        x: 0,
        y: 12200,
        text: "Ekzon 1",
        behavior: { drag: true, target: "place", step: 1 },
      },
      { id: "hint", type: "text", text: "İpucu", behavior: { hidden: true } },
      {
        type: "ellipse",
        x: 0,
        y: 12400,
        behavior: { click: [{ do: "toggle", ids: ["hint"] }] },
      },
    ],
  });
  const [place, piece, hint, button] = ids;
  const of = async (id) =>
    (await stored()).find((element) => element.id === id).customData?.behavior;
  assert.deepEqual(await of(piece), { drag: true, target: place, step: 1 });
  assert.deepEqual(await of(hint), { hidden: true });
  assert.deepEqual(await of(button), {
    click: [{ do: "toggle", ids: [hint] }],
  });
  const read = await agent("read_note", { search: "İpucu" });
  assert.deepEqual(read.elements[0].behavior, { hidden: true });
  await agent("update_elements", { updates: [{ id: hint, behavior: null }] });
  assert.equal(await of(hint), undefined);
  await assert.rejects(
    agent("update_elements", {
      updates: [{ id: hint, behavior: { click: [{ do: "eval" }] } }],
    }),
  );
  await agent("delete_elements", { ids });
});

test("frames, tied arrows and groups", async () => {
  const agent = await overHttp();
  const at = async (id) =>
    (await stored()).find((element) => element.id === id);
  const { ids } = await agent("add_elements", {
    elements: [
      { id: "f", type: "frame", name: "Deney", x: 0, y: 5000 },
      { id: "a", type: "rectangle", x: 50, y: 5050, frameId: "f", text: "A" },
      { id: "b", type: "ellipse", x: 400, y: 5050, frameId: "f" },
      { type: "arrow", start: "a", end: "b", frameId: "f", text: "bağ" },
    ],
  });
  const [frame, a, b, arrow] = ids;
  const scene = await stored();
  assert.ok(
    scene.every((element) => !element.locked),
    "nothing an agent makes is locked",
  );
  const order = scene
    .sort((x, y) => (x.index < y.index ? -1 : 1))
    .map(({ id }) => id);
  assert.equal(new Set(scene.map(({ index }) => index)).size, scene.length);
  const inside = scene.filter(({ frameId }) => frameId === frame);
  assert.equal(inside.length, 5, "texts are in the frame too");
  assert.ok(
    inside.every(({ id }) => order.indexOf(id) < order.indexOf(frame)),
    "what is in a frame is below it",
  );

  // from edge to edge, with the editor's gap: 5 and half a stroke
  let line = await at(arrow);
  near(line.x, 50 + 160 + 6);
  near(line.x + line.points[1][0], 400 - 6);
  assert.equal(line.startBinding.elementId, a);
  assert.ok((await at(b)).boundElements.some(({ id }) => id === arrow));

  // it follows its shape, and a frame takes everything along
  await agent("update_elements", { updates: [{ id: b, x: 500 }] });
  line = await at(arrow);
  near(line.x + line.points[1][0], 500 - 6);
  await agent("update_elements", { updates: [{ id: frame, x: 100 }] });
  near((await at(a)).x, 150);
  near((await at(b)).x, 600);
  near((await at(arrow)).x, 150 + 160 + 6);

  // the copy is tied to the copies
  const copy = await agent("duplicate_elements", { ids: [frame], dy: 1000 });
  const copied = (await stored()).filter(
    ({ frameId }) => frameId === copy.ids[0],
  );
  assert.equal(copied.length, 5);
  const copiedArrow = copied.find(({ type }) => type === "arrow");
  assert.ok(copied.some(({ id }) => id === copiedArrow.startBinding.elementId));

  await agent("arrange_elements", {
    ids: [a, b],
    align: "bottom",
    group: true,
  });
  const [first, second] = [await at(a), await at(b)];
  near(first.y + first.height, second.y + second.height);
  assert.deepEqual(first.groupIds, second.groupIds);
  await agent("transform_elements", { ids: [a, b], scale: 2, dx: 5 });
  near((await at(b)).width, 2 * second.width);

  // free of what is deleted, and what was in the frame stays
  await agent("delete_elements", { ids: [frame, b] });
  assert.equal((await at(a)).frameId, null);
  assert.equal((await at(arrow)).endBinding, null);
  assert.equal(
    (await agent("delete_elements", { ids: [copy.ids[0]], contents: true }))
      .deleted,
    6,
  );
});

test("one call is one step: all of it or nothing, and back", async () => {
  const agent = await overHttp();
  const before = await agent("read_note");
  await assert.rejects(
    agent("add_elements", {
      elements: [
        { type: "rectangle" },
        { type: "arrow", start: "nobody", end: "nobody" },
      ],
    }),
    /no element "nobody"/,
  );
  assert.equal((await agent("read_note")).revision, before.revision);

  const { ids, revision } = await agent("add_elements", {
    elements: [
      { type: "rectangle", x: 0, y: 8000, data: { step: 1 } },
      { type: "rectangle", x: 0, y: 8200 },
    ],
  });
  assert.equal((await stored()).length, before.count + 2);
  await agent("arrange_elements", { ids: [ids[0]], order: "front" });
  await assert.rejects(
    agent("delete_elements", { ids, ifRevision: revision }),
    /has changed/,
  );
  const scene = await stored();
  const indexOf = (id) => scene.find((element) => element.id === id).index;
  assert.ok(indexOf(ids[0]) > indexOf(ids[1]));

  // a person changes one of them: undoing leaves it to them
  await agent("undo");
  const person = await new Note({
    url: ROOMS,
    roomId: ROOM,
    roomKey: KEY,
  }).open();
  test.after(() => person.close());
  await person.update([[ids[1], { x: 33 }]]);
  await until(
    async () =>
      (await agent("read_note")).elements.find(({ id }) => id === ids[1]).x ===
      33,
  );
  const result = await agent("undo");
  assert.equal(result.undone, 1);
  assert.equal(result.changedByOthers, 1);
  await until(() => person.elements().length === before.count + 1);
});

test("simulations", async () => {
  const agent = await overHttp();
  const source =
    "<!doctype html><title>Sarkaç</title><canvas></canvas><script>1</script>";
  const { id } = await agent("add_simulation", { source, x: 0, y: 300 });
  const [saved] = (await stored()).filter((element) => element.id === id);
  assert.equal(saved.type, "embeddable");
  assert.match(saved.link, /^https:\/\/sim\.mmsnotes\.invalid\//);
  assert.equal(saved.customData.simulation.title, "Sarkaç");
  await agent("update_simulation", {
    id,
    source: `${source}<p>2</p>`,
    running: false,
  });
  const read = await agent("get_simulation", { id });
  assert.equal(read.source, `${source}<p>2</p>`);
  assert.equal(read.running, false);
  assert.equal(
    (await agent("read_note", { search: "sarkaç" })).elements[0].type,
    "simulation",
  );
});

test("images and pictures", async () => {
  const agent = await overHttp();
  const { id } = await agent("add_image", {
    data: PNG,
    mimeType: "image/png",
    x: 0,
    y: 700,
    width: 50,
    height: 50,
  });
  // read back from the room, not from memory
  const other = await new Note({
    url: ROOMS,
    roomId: ROOM,
    roomKey: KEY,
  }).open();
  assert.equal(
    await other.file(other.get(id).fileId),
    `data:image/png;base64,${PNG}`,
  );
  other.close();

  // a text leaves ink: there is a font for it
  const area = { x: 0, y: 2000, width: 400, height: 100 };
  const size = async () => {
    const { result } = await agent("view_note", { area });
    return result.content[0].data?.length ?? 0;
  };
  await agent("add_elements", {
    elements: [{ type: "text", x: 10, y: 2020, text: " " }],
  });
  const blank = await size();
  await agent("add_elements", {
    elements: [{ type: "text", x: 10, y: 2020, text: "Görünür yazı" }],
  });
  assert.ok((await size()) > blank + 1000);

  const { result } = await agent("view_note");
  const [image] = result.content;
  const png = Buffer.from(image.data, "base64");
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.ok(png.readUInt32BE(16) <= 1400 && png.readUInt32BE(20) <= 1400);
});

test("only with the right link, and only what is allowed", async () => {
  await assert.rejects(
    (
      await overHttp(ROOM, "BAAAAAAAAAAAAAAAAAAAAA")
    )("read_note"),
    /key in the link is wrong/,
  );
  await assert.rejects(
    (
      await overHttp("ffffffffffffffffffff")
    )("read_note"),
    /no such drawing/,
  );
  const agent = await overHttp();
  for (const element of [
    { type: "rectangle", strokeColor: '"/><script>' },
    { type: "rectangle", link: "data:text/html,x" },
    { type: "text", x: 1e9, text: "far" },
    { type: "line" },
  ]) {
    await assert.rejects(agent("add_elements", { elements: [element] }));
  }
  const post = (url, headers) =>
    fetch(url, { method: "POST", headers, body: "{}" });
  assert.equal((await post(`${MCP}/${ROOM}`)).status, 404);
  assert.equal(
    (await post(`${MCP}/${ROOM}/${KEY}`, { Origin: "https://other.test" }))
      .status,
    403,
  );
  assert.equal((await fetch(`${MCP}/${ROOM}/${KEY}`)).status, 405);
});

test("schemas that every client can read", async () => {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${MCP}/${ROOM}/${KEY}`)),
  );
  test.after(() => client.close());
  const { tools } = await client.listTools();
  assert.equal(tools.length, 14);
  const check = (schema, where) => {
    assert.ok(!("$ref" in schema), `${where} refers to another part`);
    assert.ok(!Array.isArray(schema.items), `${where} is a tuple`);
    for (const [key, value] of Object.entries(schema)) {
      if (value && typeof value === "object") {
        check(value, `${where}.${key}`);
      }
    }
  };
  for (const { name, inputSchema, annotations } of tools) {
    check(inputSchema, name);
    for (const hint of ["readOnlyHint", "destructiveHint", "openWorldHint"]) {
      assert.equal(typeof annotations[hint], "boolean", `${name} ${hint}`);
    }
  }
});

test("on the agent's own computer", async () => {
  const agent = await connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["stdio.mjs", `${ROOMS}/#room=${ROOM},${KEY}`],
      cwd: import.meta.dirname,
    }),
  );
  assert.ok((await agent("read_note")).count > 0);
});
