/** Images of all documents, in the place where Excalidraw keeps them. */
import {
  createStore,
  delMany,
  entries,
  getMany,
  keys,
  setMany,
} from "idb-keyval";

import type { BinaryFileData } from "@excalidraw/excalidraw/types";

import { documentStore } from "./store";

const filesStore = createStore("files-db", "files-store");
const DAY = 24 * 3600 * 1000;

export const loadFiles = async (ids: readonly string[]) =>
  (await getMany<BinaryFileData | undefined>([...ids], filesStore)).filter(
    (file): file is BinaryFileData => !!file,
  );

export const saveFiles = (files: readonly BinaryFileData[]) =>
  setMany(
    files.map((file) => [file.id, { ...file, lastRetrieved: Date.now() }]),
    filesStore,
  );

export const storedFileIds = async () =>
  new Set((await keys(filesStore)) as string[]);

/**
 * Deletes images that no document has, the trash included. Not those of the
 * last day: a change that brings them back may still be on its way.
 */
export const removeUnusedFiles = async () => {
  await documentStore.removeUnusedAssets();
  const used = new Set((await documentStore.list()).flatMap((m) => m.files));
  for (const { id } of await documentStore.list()) {
    const snapshot = await documentStore.loadSnapshot(id);
    for (const element of snapshot?.elements ?? []) {
      if (element.type === "image" && element.fileId) {
        used.add(element.fileId);
      }
    }
  }
  const old = Date.now() - DAY;
  const unused = ((await entries(filesStore)) as [string, BinaryFileData][])
    .filter(
      ([id, file]) =>
        !used.has(id) && Math.max(file.lastRetrieved ?? 0, file.created) < old,
    )
    .map(([id]) => id);
  if (unused.length) {
    await delMany(unused, filesStore);
  }
  return unused.length;
};
