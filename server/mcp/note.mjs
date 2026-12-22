/**
 * A drawing of mmscalidraw that is shared by link: joins its room like a
 * person does, so changes show at once on every screen.
 */
import { generateNKeysBetween } from "fractional-indexing";
import { io } from "socket.io-client";

import {
  decrypt,
  encrypt,
  importKey,
  packFile,
  packScene,
  unpackFile,
  unpackScene,
} from "./cipher.mjs";

const DAY = 24 * 60 * 60 * 1000;
const LINK = /^(https?:\/\/[^/#?]+)\/?[^#]*#room=([\w-]{8,64}),([\w-]{22})$/;

export const parseLink = (link) => {
  const match = LINK.exec(link?.trim() ?? "");
  if (!match) {
    throw new Error(
      "This is not a link of a live session (…/#room=…). In the app: menu, Agents (MCP).",
    );
  }
  return { url: match[1], roomId: match[2], roomKey: match[3] };
};

const randomInt = () => Math.floor(Math.random() * 2 ** 31);

const within = (promise, ms, message) => {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
};

/** The one everybody keeps of two revisions (excalidraw's reconcile.ts). */
const isNewer = (a, b) =>
  !b ||
  a.version > b.version ||
  (a.version === b.version && a.versionNonce < b.versionNonce);

const byIndex = (a, b) => {
  if (a.index && b.index && a.index !== b.index) {
    return a.index < b.index ? -1 : 1;
  }
  return a.index && b.index ? (a.id < b.id ? -1 : 1) : 0;
};

export class Note {
  #elements = new Map();
  #files = new Map();
  #saving = Promise.resolve();
  #reading = Promise.resolve();

  /** `origin` is what the room server lets in; the site itself by default */
  constructor({ url, origin = url, roomId, roomKey, name = "Agent" }) {
    Object.assign(this, { url, origin, roomId, roomKey, name });
  }

  async open() {
    this.key = await importKey(this.roomKey);
    this.socket = io(this.url, {
      transports: ["websocket"],
      extraHeaders: { Origin: this.origin },
      forceNew: true,
    });
    const { socket } = this;
    let resolveScene;
    const sent = new Promise((resolve) => (resolveScene = resolve));

    socket.on("client-broadcast", (data, iv) => {
      // in the order they came: a later revision may build on an earlier one
      this.#reading = this.#reading
        .then(async () => {
          const { type, payload } = JSON.parse(
            await decrypt(this.key, new Uint8Array(iv), new Uint8Array(data)),
          );
          if (type === "SCENE_INIT" || type === "SCENE_UPDATE") {
            this.#merge(payload.elements);
          }
          if (type === "SCENE_INIT") {
            resolveScene();
          }
        })
        .catch(() => {}); // not for this key, or not a message
    });
    socket.on("new-user", (id) => {
      void this.#send(
        { type: "SCENE_INIT", payload: { elements: this.all() } },
        id,
      );
      void this.#greet();
    });
    socket.on("init-room", () => socket.emit("join-room", this.roomId));
    // also after the connection was lost for a while
    const joined = new Promise((resolve) => {
      socket.on("room-user-change", (members) => {
        void this.#greet();
        resolve(members);
      });
    });

    try {
      const members = await within(
        joined,
        10_000,
        "The server doesn't answer.",
      );
      const stored = await this.#load();
      const isAlone = members.length < 2;
      const isLive =
        !isAlone &&
        (await within(sent, 4000, "").then(
          () => true,
          () => false,
        ));
      if (!stored && !isLive) {
        throw new Error(
          "There is no such drawing: the link is wrong, or its session never started.",
        );
      }
    } catch (error) {
      this.close();
      throw error;
    }
    return this;
  }

  close() {
    this.socket?.close();
  }

  /** Every element, back to front, with those deleted lately. */
  all() {
    return [...this.#elements.values()].sort(byIndex);
  }

  elements() {
    return this.all().filter((element) => !element.isDeleted);
  }

  get(id) {
    const element = this.#elements.get(id);
    if (!element || element.isDeleted) {
      throw new Error(`There is no element "${id}".`);
    }
    return element;
  }

  /** Adds elements in front, or behind everything. */
  async add(elements, { behind = false } = {}) {
    const all = this.all();
    const indices = behind
      ? generateNKeysBetween(null, all[0]?.index ?? null, elements.length)
      : generateNKeysBetween(all.at(-1)?.index ?? null, null, elements.length);
    await this.#change(
      elements.map((element, i) => ({
        ...element,
        index: indices[i],
        seed: randomInt(),
        version: 1,
      })),
    );
  }

  /** `changes`: [id, props] each */
  async update(changes) {
    const next = new Map();
    for (const [id, props] of changes) {
      const element = next.get(id) ?? this.get(id);
      next.set(id, { ...element, ...props, version: element.version + 1 });
    }
    await this.#change([...next.values()]);
  }

  async addFile(id, dataURL, mimeType) {
    const body = await packFile(this.key, dataURL, {
      id,
      mimeType,
      created: Date.now(),
      lastRetrieved: Date.now(),
    });
    const response = await this.#fetch(`files/rooms/${this.roomId}/${id}`, {
      method: "PUT",
      body,
    });
    if (!response.ok) {
      throw new Error(`The image couldn't be saved (${response.status}).`);
    }
    this.#files.set(id, dataURL);
  }

  /** An image as a data URL; null when its owner hasn't sent it yet. */
  async file(id) {
    if (!this.#files.has(id)) {
      const response = await this.#fetch(
        `files/rooms/${this.roomId}/${encodeURIComponent(id)}`,
      );
      if (!response.ok) {
        return null;
      }
      this.#files.set(
        id,
        await unpackFile(this.key, Buffer.from(await response.arrayBuffer())),
      );
    }
    return this.#files.get(id);
  }

  #fetch(path, options = {}) {
    return fetch(`${this.url}/collab/${path}`, {
      ...options,
      headers: { Origin: this.origin, ...options.headers },
      signal: AbortSignal.timeout(20_000),
    });
  }

  #merge(elements) {
    for (const element of Array.isArray(elements) ? elements : []) {
      if (
        typeof element?.id === "string" &&
        isNewer(element, this.#elements.get(element.id))
      ) {
        this.#elements.set(element.id, element);
      }
    }
  }

  async #change(elements) {
    const now = Date.now();
    const changed = elements.map((element) => ({
      ...element,
      versionNonce: randomInt(),
      updated: now,
    }));
    this.#merge(changed);
    await this.#send({ type: "SCENE_UPDATE", payload: { elements: changed } });
    this.#saving = this.#saving.catch(() => {}).then(() => this.#save());
    await this.#saving;
  }

  async #send(message, to = this.roomId) {
    const { iv, data } = await encrypt(
      this.key,
      Buffer.from(JSON.stringify(message)),
    );
    this.socket.emit("server-broadcast", to, data, iv);
  }

  /** Others see who it is. */
  #greet() {
    return this.#send({
      type: "IDLE_STATUS",
      payload: {
        socketId: this.socket.id,
        userState: "active",
        username: this.name,
      },
    });
  }

  /** What the room has saved, merged into what is here. */
  async #load() {
    const response = await this.#fetch(`scenes/${this.roomId}`);
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`The drawing couldn't be loaded (${response.status}).`);
    }
    const body = Buffer.from(await response.arrayBuffer());
    let elements;
    try {
      elements = await unpackScene(this.key, body);
    } catch {
      throw new Error("The key in the link is wrong.");
    }
    this.#merge(elements);
    return response.headers.get("etag");
  }

  async #save() {
    for (let attempt = 0; attempt < 8; attempt++) {
      const etag = await this.#load();
      const response = await this.#fetch(`scenes/${this.roomId}`, {
        method: "PUT",
        headers: etag ? { "If-Match": etag } : { "If-None-Match": "*" },
        body: await packScene(
          this.key,
          this.all().filter(
            (element) =>
              !element.isDeleted || element.updated > Date.now() - DAY,
          ),
        ),
      });
      if (response.ok) {
        return;
      }
      if (response.status !== 412) {
        throw new Error(`The drawing couldn't be saved (${response.status}).`);
      }
      // somebody else saved in the meantime
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 300));
    }
    throw new Error("The drawing couldn't be saved: it keeps changing.");
  }
}
