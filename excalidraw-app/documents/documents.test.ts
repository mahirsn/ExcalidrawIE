import { Blob as NodeBlob } from "node:buffer";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { BinaryFileData } from "@excalidraw/excalidraw/types";

import { makeBackup, restoreBackup } from "./backup";
import { loadFiles, saveFiles } from "./files";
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
      templates: 0,
      missing: 0,
    });
    expect(await documentStore.get(a)).toMatchObject({
      title: "Sarkaç",
      folderId: "f",
      text: "salınım\n",
    });
    expect(await words(a)).toEqual(["salınım"]);
  });

  it("tells what a backup doesn't have", async () => {
    const image = {
      ...{ id: "i", type: "image", fileId: "nowhere" },
    } as unknown as ExcalidrawElement;
    const a = newDocumentId();
    const recording = { id: "sound", title: "Ders", createdAt: 1, duration: 5 };
    await documentStore.create(
      createMeta({
        ...{ id: a, type: "canvas", title: "a", voice: [recording] },
        ...summarize([image]),
        pdf: {
          assetId: "pdf",
          name: "x.pdf",
        } as unknown as DocumentMeta["pdf"],
      }),
      { id: a, elements: [image], view: null },
    );
    let missing = 0;
    const file = await makeBackup([a], undefined, {
      onMissing: (count) => (missing = count),
    });
    expect(missing).toBe(3);
    await documentStore.remove([a]);
    expect(await restoreBackup(file, (t) => t)).toMatchObject({
      ...{ restored: 1, missing: 3 },
    });
  });

  it("keeps the picture that is here when another goes by its name", async () => {
    const image = (fileId: string) =>
      ({ id: "i", type: "image", fileId } as unknown as ExcalidrawElement);
    const picture = (dataURL: string) =>
      ({
        ...{ id: "same", mimeType: "image/png", created: 1, dataURL },
      } as unknown as BinaryFileData);
    const a = newDocumentId();
    await documentStore.create(
      createMeta({
        id: a,
        type: "canvas",
        title: "a",
        ...summarize([image("same")]),
      }),
      { id: a, elements: [image("same")], view: null },
    );
    await saveFiles([picture("data:image/png;base64,QUJD")]);
    const file = await makeBackup([a]);
    await documentStore.remove([a]);
    await saveFiles([picture("data:image/png;base64,REVG")]);
    await restoreBackup(file, (t) => t);
    expect((await loadFiles(["same"]))[0].dataURL).toMatch(/REVG$/);
    const [back] = (await documentStore.loadScene(a))!.elements;
    const { fileId } = back as unknown as { fileId: string };
    expect(fileId).not.toBe("same");
    expect((await loadFiles([fileId]))[0].dataURL).toMatch(/QUJD$/);
    expect((await documentStore.get(a))!.files).toEqual([fileId]);
  });

  it("brings back an older name, next to the new one", async () => {
    const a = await add("önce", ["x"]);
    const file = await makeBackup([a]);
    await documentStore.update([a], () => ({ title: "sonra" }));
    expect(await restoreBackup(file, (t) => `${t} (yedek)`)).toMatchObject({
      ...{ restored: 1, same: 0 },
    });
    const all = await documentStore.list();
    expect(all.map(({ title }) => title).sort()).toEqual([
      ...["sonra", "önce (yedek)"],
    ]);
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

  it("brings back a recording that was deleted since", async () => {
    const recording = { id: "sound", title: "Ders", createdAt: 1, duration: 5 };
    const a = await add("a", ["x"], { voice: [recording] });
    // files can't be stored here
    const blob = new Blob(["la"]);
    const load = vi
      .spyOn(documentStore, "loadAsset")
      .mockResolvedValue({ id: "sound", blob });
    const put = vi.spyOn(documentStore, "putAsset").mockResolvedValue();
    const file = await makeBackup([a]);
    await documentStore.update([a], () => ({ voice: [] }));
    expect(await restoreBackup(file, (t) => t)).toMatchObject({
      restored: 1,
      same: 0,
    });
    expect((await documentStore.get(a))?.voice).toMatchObject([
      { id: "sound", title: "Ders" },
    ]);
    expect(await documentStore.list()).toHaveLength(1);
    expect(put).toHaveBeenCalledTimes(1);
    expect((await restoreBackup(file, (t) => t)).same).toBe(1);
    load.mockRestore();
    put.mockRestore();
  });

  it("saves nothing if a later drawing can't be read", async () => {
    const [a, b] = [await add("a", ["x"]), await add("b", ["y"])];
    const zip = new ZipWriter();
    for (const [name, { blob }] of await readZip(await makeBackup([a, b]))) {
      await zip.add(name, name === `scenes/${b}.json` ? "{}" : blob);
    }
    await documentStore.remove([a, b]);
    await expect(restoreBackup(zip.finish(), (t) => t)).rejects.toThrow();
    expect(await documentStore.list()).toEqual([]);
  });

  it("says how many are back when there is no more room", async () => {
    const [a, b] = [await add("a", ["x"]), await add("b", ["y"])];
    const file = await makeBackup([a, b]);
    await documentStore.remove([a, b]);
    const create = documentStore.create.bind(documentStore);
    const full = vi
      .spyOn(documentStore, "create")
      .mockImplementationOnce(create)
      .mockRejectedValueOnce(new Error("full"));
    await expect(restoreBackup(file, (t) => t)).rejects.toMatchObject({
      restored: 1,
    });
    full.mockRestore();
    expect(await documentStore.list()).toHaveLength(1);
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

describe("PDF files", () => {
  const page = (asset: string) =>
    ({
      id: asset,
      type: "line",
      customData: { mmsPage: { asset, number: 1 } },
    } as unknown as ExcalidrawElement);
  const put = (id: string, createdAt: number) =>
    documentStore.putAsset({
      id,
      createdAt,
      // blobs can't be stored in the tests' database
      blob: id as unknown as Blob,
    });
  const exists = async (id: string) => !!(await documentStore.loadAsset(id));

  it("stay as long as a document has pages of them", async () => {
    await put("both", 1);
    await put("one", 1);
    const elements = [page("both"), page("one")];
    const a = newDocumentId();
    const b = newDocumentId();
    const meta = { type: "pdf", title: "x" } as const;
    await documentStore.create(
      createMeta({ ...meta, id: a, ...summarize(elements) }),
      { id: a, elements, view: null },
    );
    await documentStore.create(
      createMeta({ ...meta, id: b, ...summarize([page("both")]) }),
      { id: b, elements: [page("both")], view: null },
    );
    await documentStore.remove([a]);
    expect([await exists("both"), await exists("one")]).toEqual([true, false]);
    await documentStore.remove([b]);
    expect(await exists("both")).toBe(false);
  });

  it("stay when their pages were deleted just now", async () => {
    await put("gone", 1);
    const id = newDocumentId();
    await documentStore.create(
      createMeta({ id, type: "pdf", title: "x", ...summarize([page("gone")]) }),
      { id, elements: [page("gone")], view: null },
    );
    await save(id, []);
    await documentStore.removeUnusedAssets();
    expect(await exists("gone")).toBe(true);
  });

  it("go when nobody has them, but not at once", async () => {
    await put("old", 1);
    await put("new", Date.now());
    await documentStore.removeUnusedAssets();
    expect([await exists("old"), await exists("new")]).toEqual([false, true]);
  });

  it("are put together from the parts of a recording", async () => {
    // fake ones: this database can't keep real ones
    const part = (blob: string, number: number) =>
      documentStore.putPart(
        { id: "voice", blob: blob as unknown as Blob, createdAt: 1 },
        number,
      );
    await part("c", 10);
    await part("a", 0);
    await part("b", 2);
    await put("voice2", Date.now());
    const asset = await documentStore.loadAsset("voice");
    expect(await asset!.blob.text()).toBe("abc");
    const id = newDocumentId();
    const voice = [
      {
        id: "voice",
        title: "x",
        createdAt: 1,
        duration: 1,
        type: "audio/webm",
      },
    ];
    await documentStore.create(
      createMeta({ id, type: "canvas", title: "x", voice }),
      { id, elements: [], view: null },
    );
    await documentStore.removeUnusedAssets();
    expect(await exists("voice")).toBe(true);
    await documentStore.remove([id]);
    expect([await exists("voice"), await exists("voice2")]).toEqual([
      false,
      true,
    ]);
  });
});
