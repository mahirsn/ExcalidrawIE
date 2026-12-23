/**
 * Links of a PDF, followed with a tap: one to another page goes there and
 * offers the way back, one to the web says first where it leads.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useHostSlot } from "../hostSlot";
import { LinkChip, placeLinks } from "../links/LinkChip";
import { textUnder } from "../links/textAt";
import { watchTaps } from "../pens/tape";

import { findGoal, heightOf, linkAt, pdfLinks } from "./linkTargets";
import { usePageMessages } from "./messages";

import type { Page } from "./layout";
import type { PdfBackground } from "./pdfFiles";

/** a finger is so far from the link it means, in screen pixels */
const NEAR = 8;
/** how long the way back is offered */
const BACK_MS = 10_000;

type PdfPage = Page & { background: PdfBackground };
type Offer =
  | { url: string; x: number; y: number }
  | { page: number; back: () => void };

const isPdf = (page: Page): page is PdfPage => page.background.kind === "pdf";

export const PdfLinks = ({
  api,
  pages,
  top,
  onFollow,
}: {
  api: ExcalidrawImperativeAPI;
  pages: readonly Page[];
  top: number;
  /** goes there, and tells which page was left and how to return */
  onFollow: (page: Page, y: number | null) => { page: number; back(): void };
}) => {
  const slot = useHostSlot("mms-links-slot", placeLinks);
  const m = usePageMessages();
  const [offer, setOffer] = useState<Offer | null>(null);
  const latest = useRef({ pages, onFollow, m });
  latest.current = { pages, onFollow, m };

  useEffect(() => {
    let alive = true;
    const follow = async (x: number, y: number) => {
      const page = latest.current.pages
        .filter(isPdf)
        .find(
          (page) =>
            x >= page.x &&
            x <= page.x + page.width &&
            y >= page.y &&
            y <= page.y + page.height,
        );
      // what was typed over a link is what the finger means
      if (!page || textUnder(api, x, y)) {
        return;
      }
      const { zoom } = api.getAppState();
      const link = linkAt(
        await pdfLinks(page.background, page.width),
        x - page.x,
        y - page.y,
        NEAR / zoom.value,
      );
      const now = api.getAppState();
      // the tap took hold of something that lies on the link
      if (!alive || !link || Object.keys(now.selectedElementIds).length) {
        return;
      }
      if ("url" in link) {
        setOffer({
          url: link.url,
          x: (page.x + link.x + link.width / 2 + now.scrollX) * now.zoom.value,
          y: (page.y + link.y + link.height + now.scrollY) * now.zoom.value,
        });
        return;
      }
      const { asset } = page.background;
      const goal = await findGoal(asset, link.goal);
      const target =
        goal &&
        latest.current.pages
          .filter(isPdf)
          .find(
            ({ background }) =>
              background.asset === asset && background.number === goal.number,
          );
      if (!target) {
        api.setToast({ message: latest.current.m.linkGone, duration: 2000 });
        return;
      }
      const height = goal.point
        ? await heightOf(target.background, target.width, goal.point)
        : null;
      if (alive) {
        setOffer(latest.current.onFollow(target, height));
      }
    };
    const unwatch = watchTaps(api, (x, y) => {
      follow(x, y).catch((error) => console.warn(error));
    });
    return () => {
      alive = false;
      unwatch();
    };
  }, [api]);

  const close = useCallback(() => setOffer(null), []);
  useEffect(() => {
    if (offer && !("url" in offer)) {
      const timer = window.setTimeout(close, BACK_MS);
      return () => window.clearTimeout(timer);
    }
  }, [offer, close]);

  if (!offer) {
    return null;
  }
  if ("url" in offer) {
    return <LinkChip api={api} {...offer} onClose={close} />;
  }
  return createPortal(
    <button
      type="button"
      className="mms-link mms-link--back Island"
      style={{ top: top + 56 }}
      onClick={() => {
        offer.back();
        close();
      }}
    >
      {m.linkBack(offer.page)}
    </button>,
    slot,
  );
};
