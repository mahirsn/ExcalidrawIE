/**
 * What an agent asks of the device a drawing is open on: to play a scene, to
 * say where things are. It comes through the shared session, encrypted like
 * all else there, so only who was given the link can ask; and only what the
 * handler knows is done. Nothing of it is ever run as a program.
 */
export type AgentCommand = {
  id: string;
  do: string;
  /** the rest as it came: the handler checks what it needs of it */
  values: Record<string, unknown>;
};
type Handler = (command: AgentCommand) => Promise<unknown>;
type Portal = {
  socket: { id?: string } | null;
  _broadcastSocketData(data: any, volatile?: boolean, to?: string): unknown;
};

/** more at once would be no agent at work, but something gone wrong */
const MOST = 8;
let handler: Handler | null = null;
let busy = 0;

/** Returns what ends it. */
export const answerAgents = (next: Handler) => {
  handler = next;
  return () => {
    if (handler === next) {
      handler = null;
    }
  };
};

/** Whether it was a message of an agent; the session knows them not. */
export const hearAgent = (message: unknown, portal: Portal): boolean => {
  const { type, payload } = (message ?? {}) as Record<string, any>;
  if (type === "AGENT_RESULT") {
    // the answer of another device
    return true;
  }
  if (type !== "AGENT_COMMAND") {
    return false;
  }
  const { id, from, do: what, values } = payload ?? {};
  if (
    typeof id !== "string" ||
    typeof from !== "string" ||
    typeof what !== "string"
  ) {
    return true;
  }
  const answer = (result: Record<string, unknown>) =>
    portal._broadcastSocketData(
      {
        type: "AGENT_RESULT",
        payload: { id, device: portal.socket?.id, ...result },
      },
      false,
      from,
    );
  if (!handler || busy >= MOST) {
    void answer({ error: "busy" });
    return true;
  }
  busy++;
  handler({
    id,
    do: what,
    values: values && typeof values === "object" ? values : {},
  })
    .then(
      (value) => answer({ value }),
      (error) => answer({ error: String(error?.message ?? error) }),
    )
    .finally(() => {
      busy--;
    });
  return true;
};
