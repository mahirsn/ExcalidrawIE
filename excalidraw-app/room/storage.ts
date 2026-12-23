/**
 * Keeps the drawings and images of live collaboration, and the images of
 * share links, on our own server (server/room) instead of Excalidraw's
 * Firebase. The build puts it in the place of `data/firebase.ts`
 * (`plugin.ts`), which it answers for: same functions, same encryption.
 */
import { reconcileElements } from "@excalidraw/excalidraw";
import { MIME_TYPES, toBrandedType } from "@excalidraw/common";
import {
  compressData,
  decompressData,
} from "@excalidraw/excalidraw/data/encode";
import {
  decryptData,
  encryptData,
  IV_LENGTH_BYTES,
} from "@excalidraw/excalidraw/data/encryption";
import { restoreElements } from "@excalidraw/excalidraw/data/restore";
import { getSceneVersion } from "@excalidraw/element";

import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import type {
  ExcalidrawElement,
  FileId,
  OrderedExcalidrawElement,
} from "@excalidraw/element/types";
import type {
  BinaryFileData,
  BinaryFileMetadata,
  DataURL,
} from "@excalidraw/excalidraw/types";

import { getSyncableElements } from "../data/syncable";
import { loadFiles } from "../documents/files";
import { getActiveDocument } from "../documents/session";
import { documentStore } from "../documents/store";

import type * as Firebase from "../data/firebase";
import type { SyncableExcalidrawElement } from "../data/syncable";
import type { Socket } from "socket.io-client";

const COLLAB_URL = `${import.meta.env.VITE_APP_WS_SERVER_URL}/collab`;

const savedVersions = new WeakMap<Socket, number>();

const encrypt = async (key: string, elements: readonly ExcalidrawElement[]) => {
  const { encryptedBuffer, iv } = await encryptData(
    key,
    new TextEncoder().encode(JSON.stringify(elements)),
  );
  return new Blob([iv, encryptedBuffer]);
};

const decrypt = async (
  key: string,
  data: ArrayBuffer,
): Promise<readonly ExcalidrawElement[]> => {
  const iv = new Uint8Array(data.slice(0, IV_LENGTH_BYTES));
  const decrypted = await decryptData(iv, data.slice(IV_LENGTH_BYTES), key);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(decrypted)));
};

const sceneUrl = (roomId: string) => `${COLLAB_URL}/scenes/${roomId}`;

const fetchScene = async (roomId: string) => {
  const response = await fetch(sceneUrl(roomId), { cache: "no-store" });
  if (response.status === 404) {
    return null;
  }
  const etag = response.headers.get("ETag");
  if (!response.ok || !etag) {
    throw new Error(`Couldn't load the room's drawing (${response.status})`);
  }
  return { etag, data: await response.arrayBuffer() };
};

export const isSavedToFirebase: typeof Firebase.isSavedToFirebase = (
  { socket, roomId, roomKey },
  elements,
) =>
  !socket ||
  !roomId ||
  !roomKey ||
  savedVersions.get(socket) === getSceneVersion(elements);

export const saveToFirebase: typeof Firebase.saveToFirebase = async (
  portal,
  elements,
  appState,
) => {
  const { roomId, roomKey, socket } = portal;
  if (!roomId || !roomKey || !socket || isSavedToFirebase(portal, elements)) {
    return null;
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const previous = await fetchScene(roomId);
    let next: readonly SyncableExcalidrawElement[] = elements;
    if (previous) {
      const stored = getSyncableElements(
        restoreElements(await decrypt(roomKey, previous.data), null),
      );
      next = getSyncableElements(
        reconcileElements(
          elements,
          stored as OrderedExcalidrawElement[] as RemoteExcalidrawElement[],
          appState,
        ),
      );
    }
    // read back below: the elements may change while they are being saved
    const body = await encrypt(roomKey, next);
    const response = await fetch(sceneUrl(roomId), {
      method: "PUT",
      headers: previous
        ? { "If-Match": previous.etag }
        : { "If-None-Match": "*" },
      body,
    });
    if (response.status === 412) {
      // somebody else saved in the meantime
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 300));
      continue;
    }
    if (!response.ok) {
      throw new Error(`Couldn't save the room's drawing (${response.status})`);
    }
    const saved = getSyncableElements(
      restoreElements(await decrypt(roomKey, await body.arrayBuffer()), null),
    );
    savedVersions.set(socket, getSceneVersion(saved));
    return toBrandedType<RemoteExcalidrawElement[]>(saved);
  }
  throw new Error("Couldn't save the room's drawing: it keeps changing");
};

/**
 * The server deletes rooms that aren't opened for long: the note on this
 * device brings its room back, as it was before it was opened.
 */
const loadOwn = async (roomId: string) => {
  const meta = getActiveDocument();
  const own =
    meta?.room === roomId ? await documentStore.loadSnapshot(meta.id) : null;
  return own?.elements.length
    ? getSyncableElements(restoreElements(own.elements, null))
    : null;
};

export const loadFromFirebase: typeof Firebase.loadFromFirebase = async (
  roomId,
  roomKey,
  socket,
) => {
  const stored = await fetchScene(roomId);
  if (!stored) {
    return loadOwn(roomId);
  }
  const elements = getSyncableElements(
    restoreElements(await decrypt(roomKey, stored.data), null, {
      deleteInvisibleElements: true,
    }),
  );
  if (socket) {
    savedVersions.set(socket, getSceneVersion(elements));
  }
  return elements;
};

/** `prefix` is "/files/rooms/<id>" or "/files/shareLinks/<id>" */
const fileUrl = (prefix: string, id: FileId) =>
  `${COLLAB_URL}/${prefix.replace(/^\//, "")}/${id}`;

export const saveFilesToFirebase: typeof Firebase.saveFilesToFirebase = async ({
  prefix,
  files,
}) => {
  const savedFiles: FileId[] = [];
  const erroredFiles: FileId[] = [];
  await Promise.all(
    files.map(async ({ id, buffer }) => {
      const response = await fetch(fileUrl(prefix, id), {
        method: "PUT",
        body: new Blob([buffer as Uint8Array<ArrayBuffer>]),
      }).catch(() => null);
      (response?.ok ? savedFiles : erroredFiles).push(id);
    }),
  );
  return { savedFiles, erroredFiles };
};

/** An image that went with its room, for the others in it. */
const saveOwn = async (
  prefix: string,
  encryptionKey: string,
  { id, dataURL, mimeType, created }: BinaryFileData,
) => {
  const buffer = await compressData<BinaryFileMetadata>(
    new TextEncoder().encode(dataURL),
    {
      encryptionKey,
      metadata: { id, mimeType, created, lastRetrieved: Date.now() },
    },
  );
  await saveFilesToFirebase({ prefix, files: [{ id: id as FileId, buffer }] });
};

export const loadFilesFromFirebase: typeof Firebase.loadFilesFromFirebase =
  async (prefix, decryptionKey, filesIds) => {
    const loadedFiles: BinaryFileData[] = [];
    const erroredFiles = new Map<FileId, true>();
    await Promise.all(
      [...new Set(filesIds)].map(async (id) => {
        try {
          const response = await fetch(fileUrl(prefix, id));
          if (!response.ok) {
            const [own] = await loadFiles([id]);
            if (own) {
              loadedFiles.push(own);
              await saveOwn(prefix, decryptionKey, own);
            } else {
              erroredFiles.set(id, true);
            }
            return;
          }
          const { data, metadata } = await decompressData<BinaryFileMetadata>(
            new Uint8Array(await response.arrayBuffer()),
            { decryptionKey },
          );
          const created = metadata?.created || Date.now();
          loadedFiles.push({
            mimeType: metadata.mimeType || MIME_TYPES.binary,
            id,
            dataURL: new TextDecoder().decode(data) as DataURL,
            created,
            lastRetrieved: created,
          });
        } catch (error: any) {
          erroredFiles.set(id, true);
          console.error(error);
        }
      }),
    );
    return { loadedFiles, erroredFiles };
  };
