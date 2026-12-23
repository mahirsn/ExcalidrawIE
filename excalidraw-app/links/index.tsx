/** Addresses in typed text lead somewhere, without being made links first. */
import { useCallback, useEffect, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { watchTaps } from "../pens/tape";

import { LinkChip } from "./LinkChip";
import { linkUnder } from "./textAt";

export const TextLinks = ({
  excalidrawAPI: api,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => {
  const [link, setLink] = useState<{ url: string; x: number; y: number }>();
  const close = useCallback(() => setLink(undefined), []);
  useEffect(
    () =>
      api
        ? watchTaps(api, (x, y) => {
            const url = linkUnder(api, x, y);
            if (url) {
              const { scrollX, scrollY, zoom } = api.getAppState();
              setLink({
                url,
                x: (x + scrollX) * zoom.value,
                y: (y + scrollY) * zoom.value + 16,
              });
            }
          })
        : undefined,
    [api],
  );
  return api && link ? <LinkChip api={api} {...link} onClose={close} /> : null;
};
