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

import {
  decrypt,
  encrypt,
  importKey,
  packScene,
  unpackScene,
} from "./cipher.mjs";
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
  const { ids: moving } = await agent("add_elements", {
    elements: [
      { id: "ship", type: "ellipse", animation: [{ for: 2, by: [90, 0] }] },
      {
        type: "rectangle",
        behavior: { drag: true },
        animation: [{ at: 1, hold: "ship" }, { to: "ship" }],
      },
    ],
  });
  const [ship, load] = moving;
  const loaded = (await stored()).find(({ id }) => id === load).customData;
  assert.deepEqual(loaded.animation, [{ at: 1, hold: ship }, { to: ship }]);
  assert.deepEqual(loaded.behavior, { drag: true });
  await agent("update_elements", { updates: [{ id: load, animation: null }] });
  assert.equal(
    (await stored()).find(({ id }) => id === load).customData.animation,
    undefined,
  );
  await assert.rejects(
    agent("update_elements", {
      updates: [{ id: load, animation: [{ fill: "url(x)" }] }],
    }),
  );
  await agent("delete_elements", { ids: moving });

  const bench = await agent("add_elements", {
    elements: [
      { id: "f", type: "frame", x: 0, y: 20_000, width: 800, height: 400 },
      {
        ...{ id: "lamp", type: "line", frameId: "f" },
        points: [
          [50, 20_160],
          [100, 20_160],
        ],
        optics: { is: "source", rays: 5, spread: 10 },
      },
      {
        ...{ id: "lens", type: "line", frameId: "f" },
        points: [
          [400, 20_100],
          [400, 20_300],
        ],
        optics: { is: "lens", focal: 100 },
      },
    ],
  });
  const [lit, , lens] = bench.ids;
  const { mechanism } = await agent("convert_to_scene", {
    frameId: lit,
  });
  assert.equal(mechanism.kind, "native_optics");
  const pond = await agent("add_elements", {
    elements: [
      { id: "g", type: "frame", x: 0, y: 30_000, width: 600, height: 400 },
      {
        ...{ type: "rectangle", frameId: "g", x: 20, y: 30_020 },
        ...{ width: 560, height: 360, wave: { is: "tank", speed: 2 } },
      },
      {
        ...{ type: "ellipse", frameId: "g", x: 100, y: 30_200 },
        ...{ width: 20, height: 20, wave: { is: "source", frequency: 4 } },
      },
    ],
  });
  const water = await agent("convert_to_scene", { frameId: pond.ids[0] });
  assert.equal(water.mechanism.kind, "native_waves");
  assert.equal(water.mechanism.waves.length, 2);
  const board = await agent("add_elements", {
    elements: [
      { id: "h", type: "frame", x: 0, y: 40_000, width: 600, height: 400 },
      {
        ...{ type: "rectangle", frameId: "h", x: 100, y: 40_300 },
        ...{ width: 100, height: 40, circuit: { is: "battery", volts: 6 } },
      },
      {
        ...{ type: "rectangle", frameId: "h", x: 100, y: 40_100 },
        ...{ width: 100, height: 40, circuit: { is: "lamp", ohms: 12 } },
      },
    ],
  });
  const flow = await agent("convert_to_scene", { frameId: board.ids[0] });
  assert.equal(flow.mechanism.kind, "native_circuit");
  assert.equal(flow.mechanism.circuit.length, 2);
  await agent("delete_elements", { ids: [board.ids[0]], contents: true });
  await agent("delete_elements", { ids: [pond.ids[0]], contents: true });
  await agent("update_elements", { updates: [{ id: lens, optics: null }] });
  assert.equal(
    (await stored()).find(({ id }) => id === lens).customData.optics,
    undefined,
  );
  await agent("delete_elements", { ids: [lit], contents: true });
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

test("scenes: made once, asked on a device, and a drawing again", async () => {
  const agent = await overHttp();
  const made = await agent("add_elements", {
    elements: [
      { type: "ellipse", id: "b", x: 5000, y: 0, width: 40, height: 40 },
      { type: "rectangle", x: 4900, y: 200, width: 300, height: 10 },
    ],
  });
  const [ball] = made.ids;
  const call = { ids: made.ids, name: "Düşüş", idempotencyKey: "one" };
  const [scene, again] = await Promise.all([
    agent("convert_to_scene", call),
    agent("convert_to_scene", call),
  ]);
  const { sceneId } = scene;
  assert.equal(again.sceneId, sceneId);
  const { scenes, live } = await agent("list_scenes");
  assert.deepEqual(
    scenes.map(({ sceneId, name, parts }) => [sceneId, name, parts]),
    [[sceneId, "Düşüş", 2]],
  );
  // nobody has it open: that is said, and not that it was played
  assert.equal(live.status, "client_closed");
  assert.equal(
    (await agent("play_scene", { sceneId })).status,
    "client_closed",
  );
  assert.equal(
    (await agent("run_scene_test", { sceneId })).status,
    "client_closed",
  );
  const { result } = await agent("snapshot_scene", { sceneId, size: 200 });
  assert.equal(result.content[0].type, "image");
  assert.equal(JSON.parse(result.content[1].text).source, "placeholder");

  await agent("set_scene_parameter", {
    sceneId,
    elementId: ball,
    parameter: "mass",
    value: 3,
  });
  await assert.rejects(
    agent("set_scene_parameter", {
      sceneId,
      elementId: ball,
      parameter: "mass",
      value: -1,
    }),
    /from 0.001 to 10000/,
  );
  await agent("update_scene", { sceneId, speed: 0.5 });
  const { definition, parts } = await agent("get_scene", { sceneId });
  assert.equal(definition.speed, 0.5);
  assert.equal(definition.frame, sceneId);
  assert.equal(parts.find(({ id }) => id === ball).physics.mass, 3);

  // a copy is another scene
  const { ids } = await agent("duplicate_elements", {
    ids: [sceneId],
    dx: 900,
  });
  const copy = await agent("get_scene", { sceneId: ids[0] });
  assert.equal(copy.definition.frame, ids[0]);
  assert.equal(copy.parts.length, 2);
  await agent("delete_elements", { ids, contents: true });

  // ---- a device that has it open ----
  const device = await new Note({
    url: ROOMS,
    origin: ORIGIN,
    roomId: ROOM,
    roomKey: KEY,
    name: "device",
  }).open();
  test.after(() => device.close());
  const asked = [];
  const sent = [];
  device.socket.on("client-broadcast", async (data, iv) => {
    const { type, payload } = JSON.parse(
      await decrypt(key, new Uint8Array(iv), new Uint8Array(data)),
    );
    if (type === "SCENE_UPDATE") {
      sent.push(payload.elements.map(({ index }) => index));
    }
    if (type !== "AGENT_COMMAND") {
      return;
    }
    asked.push(payload.do);
    const value = {
      step: { time: payload.values.count / 120 },
      test: { id: payload.values.testId, status: "running" },
      result: {
        id: payload.values.testId,
        status: "done",
        measured: { steps: 5 },
      },
    }[payload.do];
    const reply = await encrypt(
      key,
      Buffer.from(
        JSON.stringify({
          type: "AGENT_RESULT",
          payload: {
            id: payload.id,
            device: device.socket.id,
            value: value ?? {},
          },
        }),
      ),
    );
    device.socket.emit("server-broadcast", payload.from, reply.data, reply.iv);
  });
  const stepped = await agent("step_scene", { sceneId, count: 12 });
  assert.deepEqual([stepped.status, stepped.time], ["done", 0.1]);
  const before = (await agent("read_note")).revision;
  const { mechanisms } = await agent("get_engine_capabilities");
  assert.equal(
    mechanisms.find(({ id }) => id === "rod").validation,
    "validated",
  );
  assert.ok(
    mechanisms.some(({ validation }) => validation === "not_implemented"),
  );
  await assert.rejects(
    agent("get_engine_capabilities", { mechanism: "warp" }),
    /no mechanism "warp"/,
  );
  // others are answered while the experiments are played
  let proofs = { status: "running" };
  while (proofs.status === "running") {
    const asked = agent("get_validation_results", { fine: 2 });
    const start = performance.now();
    await agent("get_engine_capabilities");
    assert.ok(performance.now() - start < 3000);
    proofs = await asked;
  }
  assert.deepEqual(
    [proofs.ranOn, proofs.passed, proofs.of > 15],
    ["server", proofs.of, true],
  );
  const run = { sceneId, steps: 5, idempotencyKey: "two" };
  const tested = await agent("run_scene_test", run);
  assert.deepEqual([tested.status, tested.measured.steps], ["done", 5]);
  assert.equal((await agent("run_scene_test", run)).testId, tested.testId);
  assert.equal(asked.filter((what) => what === "test").length, 1);
  assert.equal(
    (await agent("get_test_result", { testId: tested.testId })).measured.steps,
    5,
  );
  assert.equal((await agent("read_note")).revision, before);
  // the app gives new places to what isn't sent back to front
  const fresh = await agent("add_elements", {
    elements: [
      { type: "frame", id: "f", x: 5000, y: 0, width: 300, height: 300 },
      { type: "ellipse", frameId: "f", x: 5010, y: 0, width: 40, height: 40 },
      { type: "ellipse", frameId: "f", x: 5110, y: 0, width: 40, height: 40 },
      {
        type: "line",
        frameId: "f",
        points: [
          [5000, 200],
          [5300, 200],
        ],
      },
    ],
  });
  await agent("convert_to_scene", { frameId: fresh.ids[0] });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.ok(sent.length >= 2);
  for (const places of sent) {
    assert.deepEqual(places, [...places].sort());
  }
  await agent("delete_elements", { ids: [fresh.ids[0]], contents: true });
  device.close();
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(
    (await agent("pause_scene", { sceneId })).status,
    "client_closed",
  );

  await agent("detach_scene", { sceneId });
  assert.deepEqual((await agent("list_scenes")).scenes, []);
  await agent("delete_elements", { ids: [sceneId], contents: true });
});

test("controls: made, tied, wrong ties told, in one call or many", async () => {
  const agent = await overHttp();
  const [cos, sin] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
  // the ramp with its block, slider and display in one call
  const { ids } = await agent("add_elements", {
    elements: [
      { id: "f", type: "frame", x: 9000, y: 0, width: 700, height: 500 },
      {
        ...{ id: "ramp", type: "line", frameId: "f" },
        points: [
          [9040, 440],
          [9040 + 500 * cos, 440 - 500 * sin],
        ],
      },
      {
        ...{ id: "block", type: "rectangle", frameId: "f", angle: -30 },
        x: 9040 + 300 * cos - 20 * sin - 40,
        y: 440 - 300 * sin - 20 * cos - 20,
        ...{ width: 80, height: 40, physics: { mass: 2 } },
      },
      {
        ...{ type: "rectangle", frameId: "f", x: 9400, y: 300 },
        ...{ width: 260, height: 60 },
        control: {
          ...{ kind: "slider", name: "theta", label: "Eğim", unit: "°" },
          ...{ min: 0, max: 90, step: 1, value: 30 },
          bindings: [
            { to: [{ of: "ramp", property: "tilt" }], with: ["block"] },
          ],
        },
      },
    ],
  });
  const [frameId, ramp, block, slider] = ids;
  const { sceneId } = await agent("convert_to_scene", { frameId });
  const { controls, problems } = await agent("list_controls", { sceneId });
  assert.deepEqual(problems, []);
  assert.equal(controls[0].controlId, slider);
  assert.equal(controls[0].bindings[0].to[0].of, ramp);
  assert.deepEqual(controls[0].bindings[0].with, [block]);
  // it is drawn, and all of it belongs to it
  const shapes = (await stored()).filter(
    ({ customData }) => customData?.controlShape,
  );
  assert.ok(shapes.length >= 4);
  assert.ok(
    shapes.every(
      ({ frameId: own, id, customData }) =>
        own === sceneId && customData.scenePart === id,
    ),
  );

  const { properties } = await agent("list_bindable_properties", {
    sceneId,
    of: [block],
  });
  const friction = properties.find(({ property }) => property === "friction");
  assert.deepEqual(
    [friction.default, friction.writable, friction.live],
    [0.5, true, true],
  );
  const both = await agent("list_bindable_properties", {
    sceneId,
    of: [block, ramp],
  });
  assert.ok(both.properties.some(({ property }) => property === "friction"));
  assert.ok(!both.properties.some(({ property }) => property === "mass"));

  const made = await agent("create_control", {
    ...{ sceneId, kind: "slider", name: "mu", label: "Sürtünme" },
    ...{ min: 0, max: 1, step: 0.01, value: 0.2 },
  });
  const { bindingId } = await agent("create_binding", {
    ...{ sceneId, controlId: "mu" },
    to: [{ of: block, property: "friction" }],
  });
  const value = async (property) =>
    (await agent("get_property_value", { sceneId, of: block, property })).value;
  assert.equal(await value("friction"), 0.2);
  const wrong = await agent("update_binding", {
    ...{ sceneId, controlId: "mu", bindingId },
    formula: "value * nobody",
  });
  assert.equal(wrong.problems[0].what, "formula");
  assert.equal((await agent("validate_bindings", { sceneId })).valid, false);
  await agent("update_binding", {
    ...{ sceneId, controlId: "mu", bindingId },
    formula: "value * 2",
  });
  assert.equal(await value("friction"), 0.4);
  await agent("set_control_value", {
    ...{ sceneId, controlId: "mu", value: 0.3, keep: true },
  });
  assert.equal(await value("friction"), 0.6);
  assert.equal(
    (await agent("get_control_value", { sceneId, controlId: "mu" })).source,
    "document",
  );
  await agent("remove_binding", { sceneId, controlId: "mu", bindingId });
  assert.equal(await value("friction"), 0.5);
  assert.equal((await agent("list_bindings", { sceneId })).bindings.length, 1);

  const gauge = await agent("create_measurement", {
    ...{ sceneId, of: block, property: "speed" },
  });
  const graph = await agent("create_live_graph", {
    sceneId,
    series: [{ of: block, property: "speed" }],
  });
  await agent("bind_graph_axis", {
    ...{ sceneId, controlId: graph.controlId, axis: "y" },
    ...{ of: block, property: "kinetic" },
  });
  const listed = (await agent("list_controls", { sceneId })).controls;
  assert.equal(listed.length, 4);
  assert.equal(
    listed.find(({ controlId }) => controlId === graph.controlId).series.length,
    2,
  );
  const places = listed.map(({ x, y, width, height }) => [x, y, width, height]);
  for (const [i, a] of places.entries()) {
    for (const b of places.slice(i + 1)) {
      assert.ok(
        a[0] + a[2] <= b[0] ||
          b[0] + b[2] <= a[0] ||
          a[1] + a[3] <= b[1] ||
          b[1] + b[3] <= a[1],
        "controls lie on each other",
      );
    }
  }

  // a copy is tied to the copies; what is deleted is told
  const copied = await agent("duplicate_elements", {
    ids: [sceneId],
    dy: 2000,
  });
  const [copy] = copied.ids;
  const other = await agent("list_controls", { sceneId: copy });
  assert.deepEqual(other.problems, []);
  assert.ok(!other.controls.some(({ controlId }) => controlId === slider));
  assert.notEqual(
    other.controls.find(({ name }) => name === "theta").bindings[0].to[0].of,
    ramp,
  );
  await agent("delete_elements", { ids: [block] });
  const broken = await agent("validate_bindings", { sceneId });
  assert.ok(broken.problems.every(({ what }) => what === "missing"));
  assert.ok(broken.problems.length >= 3);
  await agent("undo");
  assert.ok((await agent("validate_bindings", { sceneId })).valid);
  await agent("update_control", {
    ...{ sceneId, controlId: made.controlId, label: "Kinetik sürtünme" },
  });
  assert.ok(
    (await stored()).some(({ text }) => /^Kinetik sür/.test(text ?? "")),
  );
  assert.ok(gauge.controlId);
  await agent("delete_elements", { ids: [sceneId, copy], contents: true });
});

test("a control that is deleted leaves nothing behind", async () => {
  const agent = await overHttp();
  const make = async () => {
    const { ids } = await agent("add_elements", {
      elements: [
        { id: "f", type: "frame", x: 20000, y: 0, width: 700, height: 500 },
        ...[
          { id: "ball", type: "ellipse", x: 20040, y: 40 },
          { id: "slider", type: "rectangle", x: 20040, y: 200 },
          { id: "gauge", type: "rectangle", x: 20040, y: 300 },
        ].map((element) => ({
          ...{ ...element, frameId: "f", width: 60, height: 60 },
          ...(element.id === "slider" && {
            ...{ width: 260, control: { kind: "slider", name: "m" } },
          }),
          ...(element.id === "gauge" && {
            ...{ width: 260, control: { kind: "value", name: "v" } },
          }),
        })),
      ],
    });
    await agent("convert_to_scene", { frameId: ids[0] });
    return ids;
  };
  const shapes = async () =>
    (await stored()).filter(({ customData }) => customData?.controlShape);
  assert.equal((await shapes()).length, 0);

  // one alone
  const [frame, ball, slider, gauge] = await make();
  const all = (await shapes()).length;
  await agent("delete_elements", { ids: [slider] });
  const left = await shapes();
  assert.ok(left.length > 0 && left.length < all);
  await agent("undo");
  assert.equal((await shapes()).length, all);

  // gravity is for what falls
  const { changed } = await agent("set_scene_parameter", {
    ...{ sceneId: frame, parameter: "gravity", value: 4 },
  });
  assert.deepEqual(changed, [ball]);
  assert.ok((await shapes()).every(({ customData }) => !customData.physics));

  // with the frame, but without its contents: the ball stays
  await agent("delete_elements", { ids: [frame, slider, gauge] });
  assert.equal((await shapes()).length, 0);
  assert.ok((await stored()).some(({ id }) => id === ball));
  await agent("delete_elements", { ids: [ball] });

  // with all that is in it
  const [other] = await make();
  await agent("delete_elements", { ids: [other], contents: true });
  assert.equal((await shapes()).length, 0);
});

test("a scene says what makes it go", async () => {
  const agent = await overHttp();
  const { ids } = await agent("add_elements", {
    elements: [
      { id: "f", type: "frame", x: 30000, y: 0, width: 400, height: 400 },
      ...[30040, 30140].map((x, i) => ({
        ...{ type: "ellipse", frameId: "f", x, y: 40, width: 40, height: 40 },
        ...(i && { physics: { mass: 1 } }),
      })),
    ],
  });
  const { sceneId, mechanism } = await agent("convert_to_scene", {
    frameId: ids[0],
  });
  assert.equal(mechanism.kind, "native_physics");
  assert.deepEqual(mechanism.automatic, [ids[1]]);
  const { id } = await agent("add_simulation", {
    ...{ source: "<p>a</p>", x: 31000, y: 0 },
  });
  const page = await agent("convert_to_scene", { ids: [id] });
  assert.equal(page.mechanism.kind, "html_simulation");
  await assert.rejects(
    agent("set_scene_parameter", {
      ...{ sceneId: page.sceneId, parameter: "gravity", value: 4 },
    }),
    /Nothing in this scene moves/,
  );
  const { scenes } = await agent("list_scenes");
  assert.deepEqual(
    [sceneId, page.sceneId].map(
      (own) => scenes.find((scene) => scene.sceneId === own).kind,
    ),
    ["native_physics", "html_simulation"],
  );
  await agent("delete_elements", {
    ids: [sceneId, page.sceneId],
    contents: true,
  });
});

test("schemas that every client can read", async () => {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${MCP}/${ROOM}/${KEY}`)),
  );
  test.after(() => client.close());
  const { tools } = await client.listTools();
  assert.equal(tools.length, 52);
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

test("one address for good leads to what is open to it, and nowhere else", async () => {
  const ID = "fedcba98765432100000";
  const OWN = "BBBBBBBBBBBBBBBBBBBBBA";
  const leave = async (what) => {
    const response = await fetch(`${ROOMS}/collab/agents/${ID}`, {
      method: "PUT",
      headers: { Origin: ORIGIN },
      body: await packScene(await importKey(OWN), what),
    });
    assert.equal(response.status, 204);
  };
  const agent = await overHttp(`me/${ID}`, OWN);
  await assert.rejects(agent("read_note"), /No drawing is open/);

  // two drawings, one after the other, and the address stays
  const other = "aaaabbbbccccdddd0000";
  const otherKey = "CCCCCCCCCCCCCCCCCCCCCA";
  await fetch(`${ROOMS}/collab/scenes/${other}`, {
    method: "PUT",
    headers: { Origin: ORIGIN, "If-None-Match": "*" },
    body: await packScene(await importKey(otherKey), []),
  });
  await leave({ room: other, key: otherKey });
  assert.equal((await agent("read_note")).count, 0);
  await agent("add_elements", {
    elements: [{ type: "rectangle", x: 0, y: 0, width: 10, height: 10 }],
  });
  assert.equal((await agent("read_note")).count, 1);
  await leave({ room: ROOM, key: KEY });
  const { revision } = await agent("read_note");
  assert.equal(revision, (await (await overHttp())("read_note")).revision);

  await leave({});
  await assert.rejects(agent("read_note"), /No drawing is open/);
  // with another key it is no address at all
  const wrong = await overHttp(`me/${ID}`, KEY);
  await assert.rejects(wrong("read_note"));
});

test("a copy of a ruler measures the copies, and its label stays as written", async () => {
  const { copiedData } = await import("./scenes.mjs");
  const names = new Map([
    ["ball", "new-ball"],
    ["wall", "new-wall"],
  ]);
  const { control } = copiedData(
    {
      control: {
        ...{ kind: "ruler", name: "far", label: "ball", bindings: [] },
        value: "0,0@ball 100,0@wall",
      },
    },
    names,
  );
  assert.equal(control.value, "0,0@new-ball 100,0@new-wall");
  assert.equal(control.label, "ball");
});
