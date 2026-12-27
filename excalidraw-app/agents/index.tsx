/**
 * Agents (MCP): one address for good, and which drawing is open to it. The
 * agent joins the live session of that like a person does (server/mcp), so
 * there has to be one.
 */
import { copyTextToSystemClipboard } from "@excalidraw/excalidraw/clipboard";
import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { FilledButton } from "@excalidraw/excalidraw/components/FilledButton";
import { TextField } from "@excalidraw/excalidraw/components/TextField";
import { useEffect, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { atom, useAtom, useAtomValue } from "../app-jotai";
import { activeRoomLinkAtom, collabAPIAtom } from "../collab/Collab";
import { getCollaborationLinkData } from "../data";
import { useFocusBack } from "../overlay";

import { useAgentMessages } from "./messages";
import { addressOf, makeAgent, openTo, ownAgentAtom } from "./own";
import { recordAgents } from "./undo";

import "./agents.scss";

import type { OwnAgent } from "./own";

export { useAgentMessages } from "./messages";

export const agentsDialogOpenAtom = atom(false);

const AgentsDialog = ({ onClose }: { onClose: () => void }) => {
  const m = useAgentMessages();
  useFocusBack();
  const collabAPI = useAtomValue(collabAPIAtom);
  const roomLink = useAtomValue(activeRoomLinkAtom);
  const [agent, setAgent] = useAtom(ownAgentAtom);
  const [copied, setCopied] = useState<string | null>(null);
  /** waits for a session, which this drawing doesn't have yet */
  const [isOpening, setIsOpening] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const room = roomLink ? getCollaborationLinkData(roomLink) : null;
  const isHere = !!agent?.room && agent.room === room?.roomId;

  const attempt = async (work: () => Promise<OwnAgent>) => {
    setHasFailed(false);
    try {
      setAgent(await work());
    } catch {
      setHasFailed(true);
    }
  };
  useEffect(() => {
    if (!agent) {
      void makeAgent().then(setAgent);
    }
  }, [agent, setAgent]);
  useEffect(() => {
    const opened = roomLink ? getCollaborationLinkData(roomLink) : null;
    if (!isOpening || !agent || !opened) {
      return;
    }
    setIsOpening(false);
    openTo(agent, opened).then(setAgent, () => setHasFailed(true));
  }, [isOpening, agent, roomLink, setAgent]);

  const open = () => {
    setHasFailed(false);
    setIsOpening(true);
    if (!roomLink) {
      void collabAPI?.startCollaboration(null);
    }
  };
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
      <p role="status" data-open={isHere}>
        {isHere ? m.here : agent?.room ? m.elsewhere : m.nowhere}
      </p>
      <div className="mms-agents-dialog__row">
        {!isHere && (
          <FilledButton
            size="large"
            label={m.open}
            disabled={!collabAPI || !agent || isOpening}
            onClick={open}
          />
        )}
        {agent?.room && (
          <FilledButton
            size="large"
            variant="outlined"
            label={m.close}
            onClick={() => attempt(() => openTo(agent, null))}
          />
        )}
      </div>
      {hasFailed && <p role="alert">{m.failed}</p>}
      {agent && (
        <>
          {row(m.address, addressOf(agent))}
          {row(
            "Claude Code",
            `claude mcp add --transport http excalidrawie ${addressOf(agent)}`,
          )}
          <p>{m.privacy}</p>
          <FilledButton
            variant="outlined"
            label={m.renew}
            onClick={() =>
              // the old address leads nowhere before there is a new one
              attempt(async () => {
                await openTo(agent, null);
                return makeAgent();
              })
            }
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
