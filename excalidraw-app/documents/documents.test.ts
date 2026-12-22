import { Blob as NodeBlob } from "node:buffer";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { makeBackup, restoreBackup } from "./backup";
import { createMeta, newDocumentId, summarize } from "./model";
import { documentStore } from "./store";
import { readZip, ZipWriter } from "./zip";

import type { DocumentMeta } from "./model";

// jsdom's can't be read
vi.stubGlobal("Blob", NodeBlob);

const text = (value: string) =>
  ({
    id: value,
    type: "text",
    text: value,
    originalText: value,
  } as unknown as ExcalidrawElement);

const add = async (
  title: string,
  words: string[] = [],
  props: Partial<DocumentMeta> = {},
) => {
  const id = newDocumentId();
  const elements = words.map(text);
  await documentStore.create(
    createMeta({
      id,
      type: "canvas",
      title,
      ...summarize(elements),
      ...props,
    }),
    { id, elements, view: null },
  );
  return id;
};
const save = (id: string, words: string[]) => {
  const elements = words.map(text);
  return documentStore.saveScene(id, {
    scene: { elements, ...summarize(elements) },
    view: { scrollX: 5 },
    pages: null,
  });
};
const words = async (id: string) =>
  (await documentStore.loadScene(id))?.elements.map((element) => element.id);

beforeEach(async () => {
  await documentStore.remove((await documentStore.list()).map((m) => m.id));
  for (const { id } of await documentStore.listFolders()) {
    await documentStore.removeFolder(id);
  }
});

describe("the document store", () => {
  it("saves one document without touching another", async () => {
    const a = await add("a", ["one"]);
    const b = await add("b", ["two"]);
    await save(a, ["one", "more"]);
    expect(await words(a)).toEqual(["one", "more"]);
    expect(await words(b)).toEqual(["two"]);
    const meta = await documentStore.get(a);
    expect(meta).toMatchObject({ rev: 2, text: "one\nmore\n" });
    expect((await documentStore.loadScene(a))?.view).toEqual({ scrollX: 5 });
  });

  it("doesn't bring a deleted document back by saving", async () => {
    const a = await add("a");
    await documentStore.remove([a]);
    await expect(save(a, ["x"])).rejects.toThrow("gone");
    expect(await documentStore.loadScene(a)).toBeUndefined();
    expect(await documentStore.list()).toEqual([]);
  });

  it("keeps the version of the last opening, also when all is erased", async () => {
    const a = await add("a", ["first"]);
    await documentStore.takeSnapshot(a);
    await save(a, []);
    await documentStore.takeSnapshot(a);
    expect((await documentStore.loadSnapshot(a))?.elements).toHaveLength(1);
  });

  it("moves what was in a deleted folder up", async () => {
    const folder = { name: "f", createdAt: 1 };
    await documentStore.putFolder({ ...folder, id: "top", parentId: null });
    await documentStore.putFolder({ ...folder, id: "mid", parentId: "top" });
    await documentStore.putFolder({ ...folder, id: "low", parentId: "mid" });
    const a = await add("a", [], { folderId: "mid" });
    await documentStore.removeFolder("mid");
    expect((await documentStore.get(a))?.folderId).toBe("top");
    const folders = await documentStore.listFolders();
    expect(folders.find(({ id }) => id === "low")?.parentId).toBe("top");
  });
});

describe("a zip", () => {
  it("gives back what was put in, and notices damage", async () => {
    const zip = new ZipWriter();
    await zip.add("a/ğüş.txt", "içerik");
    await zip.add("empty", "");
    const file = zip.finish();
    const files = await readZip(file);
    expect([...files.keys()]).toEqual(["a/ğüş.txt", "empty"]);
    expect(await (await files.get("a/ğüş.txt")!.check()).text()).toBe("içerik");

    await expect(readZip(file.slice(0, file.size - 5))).rejects.toThrow();
    const bytes = new Uint8Array(await file.arrayBuffer());
    bytes[45] ^= 1;
    const damaged = await readZip(new Blob([bytes]));
    await expect(damaged.get("a/ğüş.txt")!.check()).rejects.toThrow();
  });
});

describe("a backup", () => {
  it("brings deleted documents back with their folder", async () => {
    await documentStore.putFolder({
      id: "f",
      name: "Fizik",
      parentId: null,
      createdAt: 1,
    });
    const a = await add("Sarkaç", ["salınım"], { folderId: "f" });
    const file = await makeBackup([a]);
    await documentStore.remove([a]);
    await documentStore.removeFolder("f");

    expect(await restoreBackup(file, (t) => t)).toEqual({
      restored: 1,
      same: 0,
    });
    expect(await documentStore.get(a)).toMatchObject({
      title: "Sarkaç",
      folderId: "f",
      text: "salınım\n",
    });
    expect(await words(a)).toEqual(["salınım"]);
  });

  it("overwrites nothing", async () => {
    const a = await add("a", ["old"], { updatedAt: 1 });
    const file = await makeBackup([a]);
    expect((await restoreBackup(file, (t) => t)).same).toBe(1);
    await save(a, ["new"]);
    await restoreBackup(file, (title) => `${title} (yedek)`);
    expect(await words(a)).toEqual(["new"]);
    const all = await documentStore.list();
    expect(all.map(({ title }) => title).sort()).toEqual(["a", "a (yedek)"]);
  });

  it("changes nothing when the file is broken", async () => {
    const a = await add("a", ["x"]);
    const file = await makeBackup([a]);
    await documentStore.remove([a]);
    const bytes = new Uint8Array(await file.arrayBuffer());
    bytes[80] ^= 1; // in the drawing, after the header and its name
    await expect(restoreBackup(new Blob([bytes]), (t) => t)).rejects.toThrow();
    expect(await documentStore.list()).toEqual([]);
  });
});
