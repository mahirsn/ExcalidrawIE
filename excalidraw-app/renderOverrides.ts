/**
 * What the screen shows otherwise than the document says. The editor keeps
 * one such list; several modules hide or move things for a while, and none
 * of them is to wipe out what another has said.
 */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

type Overrides = NonNullable<
  Parameters<ExcalidrawImperativeAPI["setElementRenderOverrides"]>[0]
>;

const lists = new WeakMap<ExcalidrawImperativeAPI, Map<string, Overrides>>();

/** `owner` is the module; null ends what it said. The last one counts. */
export const overrideRender = (
  api: ExcalidrawImperativeAPI,
  owner: string,
  overrides: Overrides | null,
) => {
  const all = lists.get(api) ?? new Map<string, Overrides>();
  lists.set(api, all);
  if (!overrides && !all.has(owner)) {
    return;
  }
  all.delete(owner);
  if (overrides?.size) {
    all.set(owner, overrides);
  }
  if (all.size < 2) {
    api.setElementRenderOverrides([...all.values()][0] ?? null);
    return;
  }
  const joined = new Map<string, { opacity?: number }>();
  for (const list of all.values()) {
    for (const [id, override] of list) {
      joined.set(id, { ...joined.get(id), ...override });
    }
  }
  api.setElementRenderOverrides(joined);
};
