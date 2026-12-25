/** What the matter of a thing is called, for a person to read. */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { ELEMENTS } from "./elements";
import { readMatter } from "./model";

import type { MatterMessages } from "./messages";
import type { PresetName } from "./presets";

export const matterNameOf = (
  element: Pick<ExcalidrawElement, "customData">,
  messages: MatterMessages,
  isTurkish: boolean,
): string | null => {
  const matter = readMatter(element);
  if (!matter) {
    return null;
  }
  const { of, name } = element.customData!.matter;
  if (typeof name === "string" && name) {
    return name;
  }
  const known = ELEMENTS.find(({ symbol }) => symbol === of);
  if (known) {
    return isTurkish ? known.turkish : known.name;
  }
  return Object.hasOwn(messages.presets, of)
    ? messages.presets[of as PresetName]
    : null;
};
