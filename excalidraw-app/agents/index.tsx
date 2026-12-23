/**
 * Agents (MCP): the address with which an agent works on the drawing. It
 * joins the live session like a person does (server/mcp), so there has to be
 * one.
 */
import { copyTextToSystemClipboard } from "@excalidraw/excalidraw/clipboard";
import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { FilledButton } from "@excalidraw/excalidraw/components/FilledButton";
import { TextField } from "@excalidraw/excalidraw/components/TextField";
import { useEffect, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { atom, useAtom, useAtomValue } from "../app-jotai";
import { activeRoomLinkAtom, collabAPIAtom } from "../collab/Collab";

import { useAgentMessages } from "./messages";
import { recordAgents } from "./undo";

import "./agents.scss";

export { useAgentMessages } from "./messages";

export const agentsDialogOpenAtom = atom(false);

export const agentAddress = (roomLink: string) => {
  const room = /#room=([\w-]+),([\w-]+)$/.exec(roomLink);
  return (
    room &&
    `${import.meta.env.VITE_APP_WS_SERVER_URL}/mcp/${room[1]}/${room[2]}`
  );
};

const AgentsDialog = ({ onClose }: { onClose: () => void }) => {
  const m = useAgentMessages();
  const collabAPI = useAtomValue(collabAPIAtom);
  const roomLink = useAtomValue(activeRoomLinkAtom);
  const [copied, setCopied] = useState<string | null>(null);
  const address = roomLink && agentAddress(roomLink);

  const row = (label: string, value: string) => (
    <div className="mms-agents-dialog__row">
      <TextField label={label} readonly fullWidth value={value} />
      <FilledButton
        size="large"
        label={copied === value ? m.copied : m.copy}
        onClick={async () => {
          await copyTextToSystemClipboard(value);
          setCopied(value);
        }}
      />
    </div>
  );

  return (
    <Dialog
      title={m.title}
      size="small"
      className="mms-agents-dialog"
      onCloseRequest={onClose}
    >
      <p>{m.about}</p>
      {address ? (
        <>
          {row(m.address, address)}
          {row(
            "Claude Code",
            `claude mcp add --transport http mmscalidraw ${address}`,
          )}
          <p>{m.privacy}</p>
        </>
      ) : (
        <>
          <p>{m.session}</p>
          <FilledButton
            size="large"
            label={m.start}
            disabled={!collabAPI}
            onClick={() => void collabAPI?.startCollaboration(null)}
          />
        </>
      )}
    </Dialog>
  );
};

export const Agents = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => {
  const [open, setOpen] = useAtom(agentsDialogOpenAtom);
  useEffect(
    () => (excalidrawAPI ? recordAgents(excalidrawAPI) : undefined),
    [excalidrawAPI],
  );
  return open ? <AgentsDialog onClose={() => setOpen(false)} /> : null;
};
