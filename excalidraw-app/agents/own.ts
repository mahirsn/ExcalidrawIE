/**
 * The address of one's own agent. It is given to the agent once and stays the
 * same; which drawing it leads to is chosen here, one at a time, and left on
 * the server encrypted with the key in the address. Nothing else is open to it.
 */
import { encryptData } from "@excalidraw/excalidraw/data/encryption";

import { atom } from "../app-jotai";
import { generateCollaborationLinkData } from "../data";

const SERVER = import.meta.env.VITE_APP_WS_SERVER_URL;
const STORED = "mms-agent";

type Room = { roomId: string; roomKey: string };
export type OwnAgent = {
  id: string;
  key: string;
  /** the room that is open to it */
  room: string | null;
};

const isText = (value: unknown): value is string => typeof value === "string";

const read = (): OwnAgent | null => {
  try {
    const { id, key, room } = JSON.parse(localStorage.getItem(STORED) ?? "");
    return isText(id) && isText(key)
      ? { id, key, room: isText(room) ? room : null }
      : null;
  } catch {
    return null;
  }
};

export const ownAgentAtom = atom<OwnAgent | null>(read());

const keep = (agent: OwnAgent) => {
  localStorage.setItem(STORED, JSON.stringify(agent));
  return agent;
};

export const makeAgent = async (): Promise<OwnAgent> => {
  const { roomId, roomKey } = await generateCollaborationLinkData();
  return keep({ id: roomId, key: roomKey, room: null });
};

/** Opens a room to the agent instead of the one before, or none. */
export const openTo = async (
  agent: OwnAgent,
  room: Room | null,
): Promise<OwnAgent> => {
  const { encryptedBuffer, iv } = await encryptData(
    agent.key,
    new TextEncoder().encode(
      JSON.stringify(room ? { room: room.roomId, key: room.roomKey } : {}),
    ),
  );
  const response = await fetch(`${SERVER}/collab/agents/${agent.id}`, {
    method: "PUT",
    body: new Blob([iv, encryptedBuffer]),
  });
  if (!response.ok) {
    throw new Error(`${response.status}`);
  }
  return keep({ ...agent, room: room?.roomId ?? null });
};

export const addressOf = ({ id, key }: OwnAgent) =>
  `${SERVER}/mcp/me/${id}/${key}`;
