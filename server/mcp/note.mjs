/**
 * A drawing of mmscalidraw that is shared by link: joins its room like a
 * person does, so changes show at once on every screen.
 */
import { io } from "socket.io-client";

import { Draft } from "./draft.mjs";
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
  /** what agents changed: pairs of before and after, the latest last */
  #history = [];
  #saving = Promise.resolve();
  /** who is in the session, and which of them last answered an agent */
  #members = [];
  #device = null;
  /** what was changed since a device last answered, and to which version */
  #fresh = new Map();
  /** what was asked of devices, by the id of the question */
  #asked = new Map();
  /** calls that are to be done once, and tests, for tools.mjs */
  calls = new Map();
  tests = new Map();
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
          if (type === "AGENT_RESULT") {
            this.#asked.get(payload.id)?.(payload);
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
        this.#members = members;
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

  /** Also when it is deleted. */
  find(id) {
    return this.#elements.get(id);
  }

  /** Changes with everything anybody does. */
  get revision() {
    let sum = 0;
    for (const { version, versionNonce } of this.#elements.values()) {
      sum = (sum * 31 + version * 7 + (versionNonce ?? 0)) % 2 ** 48;
    }
    return sum.toString(36);
  }

  /**
   * Does several things as one: all of them, or none if one fails. With
   * `ifRevision`, only if nobody has changed the drawing since.
   */
  async edit(work, { ifRevision } = {}) {
    if (ifRevision !== undefined && ifRevision !== this.revision) {
      throw new Error(
        "The drawing has changed since that revision: read it again first.",
      );
    }
    const draft = new Draft(this);
    const result = work(draft);
    const pairs = draft.finish().map((element) => {
      const before = this.find(element.id);
      return {
        before,
        after: before
          ? { ...element, version: before.version + 1 }
          : { seed: randomInt(), ...element, version: 1 },
      };
    });
    await this.#commit(pairs);
    for (const { after } of pairs) {
      const { version, versionNonce } = this.find(after.id);
      this.#fresh.set(after.id, [version, versionNonce]);
    }
    this.#history.push(
      pairs.map(({ before, after }) => ({
        before,
        after: this.find(after.id),
      })),
    );
    this.#history.splice(0, this.#history.length - 50);
    return result;
  }

  /** Takes the last edit back, except for what others have changed since. */
  async undo() {
    const pairs = this.#history.pop();
    if (!pairs) {
      return null;
    }
    const mine = pairs.filter(({ after }) => {
      const now = this.find(after.id);
      return (
        now.version === after.version && now.versionNonce === after.versionNonce
      );
    });
    await this.#commit(
      mine.map(({ before, after }) => ({
        before: after,
        after: {
          ...(before ?? { ...after, isDeleted: true }),
          version: after.version + 1,
        },
      })),
    );
    // these are as the edits before left them: those can be taken back next
    for (const { before } of mine) {
      const earlier =
        before &&
        this.#history
          .flat()
          .findLast(
            ({ after }) =>
              after.id === before.id &&
              after.version === before.version &&
              after.versionNonce === before.versionNonce,
          );
      if (earlier) {
        earlier.after = this.find(before.id);
      }
    }
    return { undone: mine.length, changedByOthers: pairs.length - mine.length };
  }

  async #commit(pairs) {
    if (!pairs.length) {
      return;
    }
    try {
      await this.#change(pairs.map(({ after }) => after));
    } catch (error) {
      // it wasn't saved: people who are here must not keep half of it
      await this.#change(
        pairs.map(({ before, after }) => ({
          ...(before ?? { ...after, isDeleted: true }),
          version: after.version + 1,
        })),
        { save: false },
      );
      throw error;
    }
  }

  add(elements, options) {
    return this.edit((draft) => draft.add(elements, options));
  }

  /** `changes`: [id, props] each */
  async update(changes) {
    await this.edit((draft) =>
      changes.forEach(([id, props]) => draft.set(id, props)),
    );
  }

  /**
   * Asks a device where the drawing is open to do something with a scene.
   * Nothing is asked twice: whether to try again is up to who called.
   */
  async ask(what, values, { device, seconds = 10 } = {}) {
    const others = this.#members.filter((id) => id !== this.socket.id);
    if (!others.length || (device && !others.includes(device))) {
      return { status: "client_closed" };
    }
    if (!device && !others.includes(this.#device)) {
      // the first that answers: other agents don't, nor do old versions
      const found = await this.#question("hello", {}, undefined, 4);
      if (!found) {
        return { status: "timeout", error: "No open app answered." };
      }
      this.#device = found.device;
    }
    const to = device ?? this.#device;
    // a long change may be read later than a short question that followed it
    const needs = [...this.#fresh]
      .slice(-500)
      .map(([id, which]) => [id, ...which]);
    const answer = await this.#question(
      what,
      { ...values, needs },
      to,
      seconds,
    );
    if (!answer) {
      this.#device = null;
      return {
        status: "timeout",
        error: "The app didn't answer: it may be in the background.",
      };
    }
    if (!answer.error) {
      needs.forEach(([id]) => this.#fresh.delete(id));
    }
    return answer.error
      ? { status: "failed", error: String(answer.error), device: to }
      : { status: "done", value: answer.value, device: to };
  }

  async #question(what, values, to, seconds) {
    const id = crypto.randomUUID();
    let timer;
    const answered = new Promise((resolve) => {
      this.#asked.set(id, resolve);
      timer = setTimeout(() => resolve(null), seconds * 1000);
    });
    try {
      await this.#send(
        {
          type: "AGENT_COMMAND",
          payload: { id, from: this.socket.id, do: what, values },
        },
        to,
      );
      return await answered;
    } finally {
      clearTimeout(timer);
      this.#asked.delete(id);
    }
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

  async #change(elements, { save = true } = {}) {
    const now = Date.now();
    // back to front: the app gives new places to what comes in another order,
    // tells nobody of it, and may then take the next change for an older one
    const changed = elements
      .map((element) => ({
        ...element,
        versionNonce: randomInt(),
        updated: now,
      }))
      .sort(byIndex);
    this.#merge(changed);
    await this.#send({
      type: "SCENE_UPDATE",
      // the app sees by it that a person may undo this (agents/undo.ts)
      payload: { elements: changed, socketId: `agent:${this.socket.id}` },
    });
    if (!save) {
      return;
    }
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
