/**
 * Where documents are kept: on this device only. What belongs together is
 * written in one transaction, so a crash leaves the old or the new state,
 * never half of one. The PDF a document came from is written once, apart
 * from the drawing.
 */
import { assetsOf, summarize } from "./model";

import type {
  Asset,
  DocumentMeta,
  DocumentScene,
  DocumentView,
  Folder,
} from "./model";
import type { PageSettings } from "../pages/state";

export type SceneChange = {
  scene?: Pick<DocumentScene, "elements"> &
    Pick<DocumentMeta, "files" | "assets" | "text">;
  view: DocumentView;
  pages: PageSettings | null;
  room?: string | null;
};

/** The one thing a sync, or another place to keep files, has to provide. */
export interface DocumentStore {
  list(): Promise<DocumentMeta[]>;
  get(id: string): Promise<DocumentMeta | undefined>;
  create(
    meta: DocumentMeta,
    scene: DocumentScene,
    assets?: readonly Asset[],
  ): Promise<void>;
  /** changes what the list shows; not the drawing */
  update(
    ids: readonly string[],
    change: (meta: DocumentMeta) => Partial<DocumentMeta>,
  ): Promise<void>;
  /** for good */
  remove(ids: readonly string[]): Promise<void>;

  loadScene(id: string): Promise<DocumentScene | undefined>;
  saveScene(id: string, change: SceneChange): Promise<void>;
  /** the drawing as it was when it was last opened */
  loadSnapshot(id: string): Promise<DocumentScene | undefined>;
  takeSnapshot(id: string): Promise<void>;

  loadAsset(id: string): Promise<Asset | undefined>;
  putAsset(asset: Asset): Promise<void>;
  /** a file that is still growing: its parts, from 0, are kept apart */
  putPart(asset: Asset, part: number): Promise<void>;
  /** deletes PDFs older than a day that no document has */
  removeUnusedAssets(): Promise<void>;
  loadThumbnails(): Promise<Map<string, Blob>>;
  saveThumbnail(id: string, blob: Blob): Promise<void>;

  listFolders(): Promise<Folder[]>;
  putFolder(folder: Folder): Promise<void>;
  /** what is in it moves to where it was */
  removeFolder(id: string): Promise<void>;
}

const NAME = "mms-documents";
const STORES = [
  "documents",
  "scenes",
  "snapshots",
  "assets",
  "thumbnails",
  "folders",
] as const;
type StoreName = typeof STORES[number];

const request = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      for (const name of STORES) {
        if (!req.result.objectStoreNames.contains(name)) {
          req.result.createObjectStore(name, { keyPath: "id" });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const DAY = 24 * 3600 * 1000;

/** The parts of a file have its id, a slash and their number. */
const partsOf = (id: string) =>
  IDBKeyRange.bound(`${id}/`, `${id}0`, true, true);

/** PDFs of all documents, and of the versions before their last opening. */
const assetsInUse = async (store: (name: StoreName) => IDBObjectStore) => {
  const metas = await request<DocumentMeta[]>(store("documents").getAll());
  const used = new Set(metas.flatMap(assetsOf));
  for (const { id } of metas) {
    const snapshot = await request<DocumentScene | undefined>(
      store("snapshots").get(id),
    );
    summarize(snapshot?.elements ?? []).assets.forEach((id) => used.add(id));
  }
  return used;
};

export class IndexedDBStore implements DocumentStore {
  private db: Promise<IDBDatabase> | null = null;

  private connect() {
    this.db ??= open().then(
      (db) => {
        const forget = () => (this.db = null);
        db.onclose = forget;
        // another tab brings a newer version of the app
        db.onversionchange = () => {
          db.close();
          forget();
        };
        return db;
      },
      (error) => {
        this.db = null;
        throw error;
      },
    );
    return this.db;
  }

  /** All of what `work` does, or nothing of it. */
  private async change<T>(
    names: StoreName[],
    work: (store: (name: StoreName) => IDBObjectStore) => Promise<T>,
  ): Promise<T> {
    const db = await this.connect();
    const tx = db.transaction(names, "readwrite");
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Nothing was saved"));
    });
    try {
      const result = await work((name) => tx.objectStore(name));
      await done;
      return result;
    } catch (error) {
      done.catch(() => {});
      try {
        tx.abort();
      } catch {
        // it has ended already
      }
      // a full disk shows on the transaction
      throw tx.error ?? error;
    }
  }

  private async read<T>(
    name: StoreName,
    work: (store: IDBObjectStore) => IDBRequest<T>,
  ) {
    const db = await this.connect();
    return request(work(db.transaction(name).objectStore(name)));
  }

  list() {
    return this.read<DocumentMeta[]>("documents", (store) => store.getAll());
  }

  get(id: string) {
    return this.read<DocumentMeta | undefined>("documents", (store) =>
      store.get(id),
    );
  }

  create(
    meta: DocumentMeta,
    scene: DocumentScene,
    assets: readonly Asset[] = [],
  ) {
    return this.change(["documents", "scenes", "assets"], async (store) => {
      store("documents").add(meta);
      store("scenes").add(scene);
      for (const asset of assets) {
        // files never change, and what is here is known to be good
        if (!(await request(store("assets").getKey(asset.id)))) {
          store("assets").put({ createdAt: Date.now(), ...asset });
        }
      }
    });
  }

  update(
    ids: readonly string[],
    change: (meta: DocumentMeta) => Partial<DocumentMeta>,
  ) {
    return this.change(["documents"], async (store) => {
      const documents = store("documents");
      for (const id of ids) {
        const meta = await request<DocumentMeta | undefined>(documents.get(id));
        if (meta) {
          documents.put({ ...meta, ...change(meta), id, rev: meta.rev + 1 });
        }
      }
    });
  }

  remove(ids: readonly string[]) {
    return this.change([...STORES], async (store) => {
      const before = await assetsInUse(store);
      for (const id of ids) {
        for (const name of [
          "documents",
          "scenes",
          "snapshots",
          "thumbnails",
        ] as const) {
          store(name).delete(id);
        }
      }
      // a copy of a document shares its PDF
      const used = await assetsInUse(store);
      for (const id of before) {
        if (!used.has(id)) {
          store("assets").delete(id);
          store("assets").delete(partsOf(id));
        }
      }
    });
  }

  loadScene(id: string) {
    return this.read<DocumentScene | undefined>("scenes", (store) =>
      store.get(id),
    );
  }

  saveScene(id: string, { scene, view, pages, room }: SceneChange) {
    return this.change(["documents", "scenes"], async (store) => {
      const meta = await request<DocumentMeta | undefined>(
        store("documents").get(id),
      );
      const saved = await request<DocumentScene | undefined>(
        store("scenes").get(id),
      );
      if (!meta || !saved) {
        throw new Error("The document is gone");
      }
      store("scenes").put({
        id,
        elements: scene?.elements ?? saved.elements,
        view,
      });
      store("documents").put({
        ...meta,
        pages,
        rev: meta.rev + 1,
        room: room ?? meta.room,
        ...(scene && {
          // a page that was deleted may still be brought back
          assets: [
            ...new Set([...(meta.assets ?? []), ...(scene.assets ?? [])]),
          ],
          files: scene.files,
          text: scene.text,
          updatedAt: Date.now(),
        }),
      });
    });
  }

  loadSnapshot(id: string) {
    return this.read<DocumentScene | undefined>("snapshots", (store) =>
      store.get(id),
    );
  }

  takeSnapshot(id: string) {
    return this.change(["scenes", "snapshots"], async (store) => {
      const scene = await request<DocumentScene | undefined>(
        store("scenes").get(id),
      );
      // an emptied drawing doesn't push out what was on it
      if (scene?.elements.length) {
        store("snapshots").put(scene);
      }
    });
  }

  async loadAsset(id: string) {
    const whole = await this.read<Asset | undefined>("assets", (store) =>
      store.get(id),
    );
    if (whole) {
      return whole;
    }
    const parts = await this.read<Asset[]>("assets", (store) =>
      store.getAll(partsOf(id)),
    );
    return parts.length
      ? {
          id,
          createdAt: parts[0].createdAt,
          blob: new Blob(
            parts.map(({ blob }) => blob),
            { type: parts[0].blob.type },
          ),
        }
      : undefined;
  }

  putAsset(asset: Asset) {
    return this.change(["assets"], async (store) => {
      store("assets").put(asset);
    });
  }

  putPart(asset: Asset, part: number) {
    // in order, as text
    const id = `${asset.id}/${String(part).padStart(6, "0")}`;
    return this.putAsset({ ...asset, id });
  }

  removeUnusedAssets() {
    return this.change([...STORES], async (store) => {
      const used = await assetsInUse(store);
      const assets = store("assets");
      for (const key of await request(assets.getAllKeys())) {
        if (!used.has(String(key).split("/")[0])) {
          const asset = await request<Asset>(assets.get(key));
          if ((asset.createdAt ?? 0) < Date.now() - DAY) {
            assets.delete(key);
          }
        }
      }
    });
  }

  async loadThumbnails() {
    const all = await this.read<{ id: string; blob: Blob }[]>(
      "thumbnails",
      (store) => store.getAll(),
    );
    return new Map(all.map(({ id, blob }) => [id, blob]));
  }

  saveThumbnail(id: string, blob: Blob) {
    return this.change(["documents", "thumbnails"], async (store) => {
      if (await request(store("documents").getKey(id))) {
        store("thumbnails").put({ id, blob });
      }
    });
  }

  listFolders() {
    return this.read<Folder[]>("folders", (store) => store.getAll());
  }

  putFolder(folder: Folder) {
    return this.change(["folders"], async (store) => {
      store("folders").put(folder);
    });
  }

  removeFolder(id: string) {
    return this.change(["folders", "documents"], async (store) => {
      const folders = store("folders");
      const folder = await request<Folder | undefined>(folders.get(id));
      const parentId = folder?.parentId ?? null;
      for (const child of await request<Folder[]>(folders.getAll())) {
        if (child.parentId === id) {
          folders.put({ ...child, parentId });
        }
      }
      const documents = store("documents");
      for (const meta of await request<DocumentMeta[]>(documents.getAll())) {
        if (meta.folderId === id) {
          documents.put({ ...meta, folderId: parentId, rev: meta.rev + 1 });
        }
      }
      folders.delete(id);
    });
  }
}

export const documentStore: DocumentStore = new IndexedDBStore();
