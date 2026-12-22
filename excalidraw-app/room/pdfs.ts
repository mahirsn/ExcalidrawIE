/**
 * The PDFs of a shared drawing. While people draw together, a PDF whose pages
 * are in the drawing goes to the others through the room's file storage: in
 * pieces, encrypted like everything in a room, with the key that is only in
 * the link. Outside a session, no PDF leaves the device.
 */
import {
  decryptData,
  encryptData,
  IV_LENGTH_BYTES,
} from "@excalidraw/excalidraw/data/encryption";
import throttle from "lodash.throttle";
import { useEffect } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { appJotaiStore } from "../app-jotai";
import { activeRoomLinkAtom } from "../collab/Collab";
import { getCollaborationLinkData } from "../data";
import { findPdf, keepPdf } from "../pages/pdfFiles";
import { readRecord } from "../pages/record";

/** The server takes 6 MB at a time. */
const PIECE = 4 * 1024 * 1024;
const MAX_PIECES = 50;
/** Ids become part of an address. */
const ID = /^[\w-]{8,48}$/;

type Room = { roomId: string; roomKey: string };

const url = ({ roomId }: Room, name: string) =>
  `${
    import.meta.env.VITE_APP_WS_SERVER_URL
  }/collab/files/rooms/${roomId}/${name}`;

const put = async (room: Room, name: string, data: ArrayBuffer) => {
  const { encryptedBuffer, iv } = await encryptData(room.roomKey, data);
  const response = await fetch(url(room, name), {
    method: "PUT",
    body: new Blob([iv, encryptedBuffer]),
  });
  if (!response.ok) {
    throw new Error(`Couldn't share a PDF (${response.status})`);
  }
};

const get = async (room: Room, name: string) => {
  // one that isn't there yet may be soon
  const response = await fetch(url(room, name), { cache: "no-cache" });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Couldn't load a shared PDF (${response.status})`);
  }
  const data = await response.arrayBuffer();
  return decryptData(
    new Uint8Array(data.slice(0, IV_LENGTH_BYTES)),
    data.slice(IV_LENGTH_BYTES),
    room.roomKey,
  );
};

/** Comes after the pieces: where it is, they all are. */
const listName = (id: string) => `${id}-pdf`;
const pieceName = (id: string, i: number) => `${id}-pdf-${i}`;

const send = async (room: Room, id: string, blob: Blob) => {
  const pieces = Math.ceil(blob.size / PIECE);
  if (pieces > MAX_PIECES) {
    throw new Error("This PDF is too large to share");
  }
  if (await get(room, listName(id))) {
    return;
  }
  for (let i = 0; i < pieces; i++) {
    await put(
      room,
      pieceName(id, i),
      await blob.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer(),
    );
  }
  const list = new TextEncoder().encode(JSON.stringify({ pieces }));
  await put(room, listName(id), list.buffer as ArrayBuffer);
};

/** Returns whether it was there. */
const receive = async (room: Room, id: string) => {
  const list = await get(room, listName(id));
  if (!list) {
    return false;
  }
  const { pieces } = JSON.parse(new TextDecoder().decode(list));
  if (!Number.isInteger(pieces) || pieces < 1 || pieces > MAX_PIECES) {
    throw new Error("Not a shared PDF");
  }
  const parts: ArrayBuffer[] = [];
  for (let i = 0; i < pieces; i++) {
    const part = await get(room, pieceName(id, i));
    if (!part) {
      return false;
    }
    parts.push(part);
  }
  await keepPdf(id, new Blob(parts, { type: "application/pdf" }));
  return true;
};

const sharePdfs = (api: ExcalidrawImperativeAPI, room: Room) => {
  const done = new Set<string>();
  const tries = new Map<string, number>();
  let working = false;
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const work = async () => {
    if (working || closed) {
      return;
    }
    working = true;
    let missing = false;
    const ids = new Set<string>();
    for (const element of api.getSceneElements()) {
      const background = readRecord(element)?.background;
      if (background?.kind === "pdf" && ID.test(background.asset)) {
        ids.add(background.asset);
      }
    }
    for (const id of ids) {
      if (done.has(id) || closed) {
        continue;
      }
      try {
        const blob = await findPdf(id);
        if (blob) {
          await send(room, id, blob);
          done.add(id);
        } else if (await receive(room, id)) {
          done.add(id);
        } else {
          missing = true;
        }
      } catch (error) {
        console.error(error);
        // the network may be back later; a file that can't be sent stays so
        const count = (tries.get(id) ?? 0) + 1;
        tries.set(id, count);
        if (count >= 5) {
          done.add(id);
        } else {
          missing = true;
        }
      }
    }
    working = false;
    if (missing && !closed) {
      clearTimeout(timer);
      timer = setTimeout(work, 4000);
    }
  };

  const later = throttle(() => void work(), 1500);
  later();
  const unsubscribe = api.onChange(later);
  return () => {
    closed = true;
    unsubscribe();
    later.cancel();
    clearTimeout(timer);
  };
};

export const RoomPdfs = ({
  excalidrawAPI: api,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => {
  useEffect(() => {
    if (!api) {
      return;
    }
    let stop: (() => void) | null = null;
    let current: string | null = null;
    const update = () => {
      const link = appJotaiStore.get(activeRoomLinkAtom);
      const room = link ? getCollaborationLinkData(link) : null;
      // the address in the link may change, the room doesn't
      if ((room?.roomId ?? null) === current) {
        return;
      }
      current = room?.roomId ?? null;
      stop?.();
      stop = room ? sharePdfs(api, room) : null;
    };
    update();
    const unsubscribe = appJotaiStore.sub(activeRoomLinkAtom, update);
    return () => {
      unsubscribe();
      stop?.();
    };
  }, [api]);
  return null;
};
