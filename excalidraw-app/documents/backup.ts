/** Documents as one file that people keep where they like. */
import type { BinaryFileData } from "@excalidraw/excalidraw/types";

import { listTemplates, restoreTemplate } from "../pages/ownTemplates";

import { loadFiles, saveFiles } from "./files";
import {
  assetsOf,
  createMeta,
  DOCUMENT_TYPES,
  newDocumentId,
  summarize,
} from "./model";
import { documentStore } from "./store";
import { readZip, ZipWriter } from "./zip";

import type { OwnTemplate } from "../pages/ownTemplates";
import type { Recording } from "../voice/timeline";
import type { Asset, DocumentMeta, DocumentScene, Folder } from "./model";

const FORMAT = "mmscalidraw-backup";
const VERSION = 1;
export const BACKUP_EXTENSION = ".mmsbackup";

type Manifest = {
  format: typeof FORMAT;
  version: number;
  createdAt: number;
  folders: Folder[];
  documents: DocumentMeta[];
  /** without their files, which are beside; older backups have none */
  templates?: Omit<OwnTemplate, "blob" | "preview">[];
};

export const makeBackup = async (
  ids: readonly string[],
  onProgress: (done: number, count: number) => void = () => {},
  {
    /** they belong to no document */
    templates: withTemplates = false,
    /** a picture, a PDF or a recording that isn't on this device any more */
    onMissing = (_count: number) => {},
  } = {},
) => {
  let missing = 0;
  const zip = new ZipWriter();
  const wanted = new Set(ids);
  const documents = (await documentStore.list()).filter(({ id }) =>
    wanted.has(id),
  );
  const written = new Set<string>();
  const thumbnails = await documentStore.loadThumbnails();
  for (const [i, meta] of documents.entries()) {
    onProgress(i, documents.length);
    const scene = await documentStore.loadScene(meta.id);
    await zip.add(`scenes/${meta.id}.json`, JSON.stringify(scene));
    for (const id of meta.files) {
      const name = `files/${id}.json`;
      if (written.has(name)) {
        continue;
      }
      const [file] = await loadFiles([id]);
      if (!file) {
        missing++;
      } else {
        written.add(name);
        await zip.add(name, JSON.stringify(file));
      }
    }
    const thumbnail = thumbnails.get(meta.id);
    if (thumbnail) {
      await zip.add(`thumbnails/${meta.id}`, thumbnail);
    }
    for (const id of assetsOf(meta)) {
      if (written.has(id)) {
        continue;
      }
      const asset = await documentStore.loadAsset(id);
      if (!asset) {
        missing++;
      } else {
        written.add(id);
        await zip.add(`assets/${id}`, asset.blob);
      }
    }
  }
  const templates: Manifest["templates"] = [];
  for (const template of withTemplates ? await listTemplates() : []) {
    const { blob, preview, ...rest } = template;
    await zip.add(`templates/${rest.id}.pdf`, blob);
    await zip.add(`templates/${rest.id}.png`, preview);
    templates.push(rest);
  }
  const manifest: Manifest = {
    format: FORMAT,
    version: VERSION,
    createdAt: Date.now(),
    folders: await documentStore.listFolders(),
    documents,
    templates,
  };
  await zip.add("manifest.json", JSON.stringify(manifest));
  onMissing(missing);
  return zip.finish();
};

const string = (value: unknown, or: string) =>
  typeof value === "string" ? value.slice(0, 500) : or;
const time = (value: unknown) =>
  Number.isFinite(value) ? (value as number) : Date.now();

/** Something went wrong when some were back already. */
export class RestoreStopped extends Error {
  constructor(readonly restored: number, cause: unknown) {
    super("Not everything of the backup could be saved", { cause });
  }
}

/**
 * Brings the documents of a backup back, next to what is here: a document
 * that is here and different gets a copy, and nothing is overwritten. The
 * whole file is checked before anything is saved.
 */
export const restoreBackup = async (
  file: Blob,
  copyName: (title: string) => string,
) => {
  const files = await readZip(file);
  const json = async <T>(name: string): Promise<T> => {
    const entry = files.get(name);
    if (!entry) {
      throw new Error(`${name} is missing`);
    }
    return JSON.parse(await (await entry.check()).text());
  };
  const manifest = await json<Manifest>("manifest.json");
  if (
    manifest.format !== FORMAT ||
    !Array.isArray(manifest.documents) ||
    !Array.isArray(manifest.folders)
  ) {
    throw new Error("This is not a backup of ExcalidrawIE");
  }
  if (manifest.version > VERSION) {
    throw new Error("A newer version made this backup");
  }
  for (const { check } of files.values()) {
    await check();
  }
  const sceneOf = async (id: string) => {
    const scene = await json<DocumentScene>(`scenes/${id}.json`);
    if (!Array.isArray(scene?.elements)) {
      throw new Error("A drawing in the backup can't be read");
    }
    return scene;
  };
  const imagesOf = async (ids: readonly string[]) => {
    const images: BinaryFileData[] = [];
    for (const id of ids) {
      if (files.has(`files/${id}.json`)) {
        const image = await json<BinaryFileData>(`files/${id}.json`);
        if (image?.id === id && /^data:image\//.test(image.dataURL)) {
          images.push(image);
        }
      }
    }
    return images;
  };
  for (const { id } of manifest.documents) {
    await imagesOf(summarize((await sceneOf(id)).elements).files);
  }
  const done = { restored: 0 };
  try {
    return await restoreAll(manifest, files, copyName, sceneOf, imagesOf, done);
  } catch (error) {
    throw new RestoreStopped(done.restored, error);
  }
};

const voiceOf = (
  saved: DocumentMeta,
  files: Awaited<ReturnType<typeof readZip>>,
): Recording[] =>
  (Array.isArray(saved.voice) ? saved.voice : [])
    .filter(({ id }) => files.has(`assets/${id}`))
    .map((recording) => ({
      id: string(recording.id, newDocumentId()),
      title: string(recording.title, "?"),
      createdAt: time(recording.createdAt),
      duration: Math.max(0, Number(recording.duration) || 0),
      type: /^audio\/[\w.+-]+$/.test(recording.type ?? "")
        ? recording.type
        : "audio/webm",
    }));

const restoreAll = async (
  manifest: Manifest,
  files: Awaited<ReturnType<typeof readZip>>,
  copyName: (title: string) => string,
  sceneOf: (id: string) => Promise<DocumentScene>,
  imagesOf: (ids: readonly string[]) => Promise<BinaryFileData[]>,
  done: { restored: number },
) => {
  const here = new Map((await documentStore.list()).map((m) => [m.id, m]));
  const folders = new Set((await documentStore.listFolders()).map((f) => f.id));
  const known = new Set(manifest.folders.map((folder) => folder.id));
  for (const { id, name, parentId, createdAt } of manifest.folders) {
    if (typeof id === "string" && !folders.has(id)) {
      await documentStore.putFolder({
        id,
        name: string(name, "?"),
        parentId: parentId && known.has(parentId) ? parentId : null,
        createdAt: time(createdAt),
      });
    }
    folders.add(id);
  }

  let same = 0;
  /** what the documents speak of and the backup doesn't have */
  let missing = 0;
  for (const saved of manifest.documents) {
    const present = here.get(saved.id);
    const voice = voiceOf(saved, files);
    if (
      present &&
      present.updatedAt === saved.updatedAt &&
      // these change without the drawing
      present.title === saved.title &&
      JSON.stringify(present.pages ?? null) ===
        JSON.stringify(saved.pages ?? null)
    ) {
      // the drawing is the same, but a recording may have been deleted
      const known = new Set((present.voice ?? []).map(({ id }) => id));
      const gone = voice.filter(({ id }) => !known.has(id));
      for (const { id, type } of gone) {
        const buffer = await files.get(`assets/${id}`)!.blob.arrayBuffer();
        await documentStore.putAsset({
          id,
          blob: new Blob([buffer], { type }),
          createdAt: Date.now(),
        });
      }
      if (gone.length) {
        await documentStore.update([present.id], (meta) => ({
          voice: [...(meta.voice ?? []), ...gone],
        }));
        done.restored++;
      } else {
        same++;
      }
      continue;
    }
    const scene = await sceneOf(saved.id);
    const { files: found, assets: used, text } = summarize(scene.elements);
    const images = await imagesOf(found);
    // another picture may go by the same name here: it keeps it
    const own = new Map(
      (await loadFiles(found)).map(({ id, dataURL }) => [id, dataURL]),
    );
    const names = new Map(
      images.flatMap(({ id, dataURL }) =>
        own.has(id) && own.get(id) !== dataURL
          ? [[id as string, newDocumentId() as typeof id]]
          : [],
      ),
    );
    await saveFiles(
      images.map((image) => ({
        ...image,
        id: names.get(image.id) ?? image.id,
      })),
    );
    const elements = scene.elements.map((element) =>
      element.type === "image" && element.fileId && names.has(element.fileId)
        ? { ...element, fileId: names.get(element.fileId)! }
        : element,
    );
    const ids = found.map((id) => names.get(id) ?? id);
    const has = new Set([...images.map(({ id }) => id), ...own.keys()]);
    missing += found.filter(
      (id) => !has.has(id as typeof images[0]["id"]),
    ).length;
    missing +=
      (Array.isArray(saved.voice) ? saved.voice.length : 0) - voice.length;
    const id = present ? newDocumentId() : string(saved.id, newDocumentId());
    const title = string(saved.title, "?");
    const recorded = new Map(voice.map(({ id, type }) => [id, type]));
    const assets: Asset[] = [];
    const wanted = new Set([
      ...used,
      ...(saved.pdf ? [String(saved.pdf.assetId)] : []),
      ...recorded.keys(),
    ]);
    for (const asset of wanted) {
      const entry = files.get(`assets/${asset}`);
      if (entry) {
        assets.push({
          id: asset,
          blob: new Blob([await entry.blob.arrayBuffer()], {
            type: recorded.get(asset) ?? "application/pdf",
          }),
        });
      } else {
        missing++;
      }
    }
    await documentStore.create(
      createMeta({
        id,
        type: DOCUMENT_TYPES.includes(saved.type) ? saved.type : "canvas",
        title: present ? copyName(title) : title,
        folderId: folders.has(saved.folderId!) ? saved.folderId : null,
        favorite: saved.favorite === true,
        trashedAt: saved.trashedAt ? time(saved.trashedAt) : null,
        createdAt: time(saved.createdAt),
        updatedAt: time(saved.updatedAt),
        openedAt: time(saved.openedAt),
        pages: saved.pages ?? null,
        files: ids,
        assets: used,
        voice,
        text,
        pdf: assets.some(({ id }) => id === saved.pdf?.assetId)
          ? saved.pdf
          : null,
      }),
      { id, elements, view: scene.view ?? null },
      assets,
    );
    const thumbnail = files.get(`thumbnails/${saved.id}`);
    if (thumbnail) {
      await documentStore.saveThumbnail(
        id,
        new Blob([await thumbnail.blob.arrayBuffer()], { type: "image/jpeg" }),
      );
    }
    done.restored++;
  }

  let templates = 0;
  for (const saved of Array.isArray(manifest.templates)
    ? manifest.templates
    : []) {
    const pdf = files.get(`templates/${saved.id}.pdf`);
    const preview = files.get(`templates/${saved.id}.png`);
    const heights = Array.isArray(saved.heights) ? saved.heights : [];
    if (
      typeof saved.id === "string" &&
      pdf &&
      preview &&
      heights.length &&
      heights.every((height) => Number.isFinite(height) && height > 0) &&
      (await restoreTemplate({
        id: saved.id,
        name: string(saved.name, "?"),
        blob: new Blob([await pdf.blob.arrayBuffer()], {
          type: "application/pdf",
        }),
        heights,
        preview: new Blob([await preview.blob.arrayBuffer()], {
          type: "image/png",
        }),
        createdAt: time(saved.createdAt),
      }))
    ) {
      templates++;
    }
  }
  return { restored: done.restored, same, templates, missing };
};
