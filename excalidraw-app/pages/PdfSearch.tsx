/** Searching the PDFs of a drawing: a field, how many, and from hit to hit. */
import {
  CloseIcon,
  collapseDownIcon,
  collapseUpIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useAtom } from "../app-jotai";
import { useHostSlot } from "../hostSlot";

import { usePageMessages } from "./messages";
import { holdPdfFiles } from "./pdfFiles";
import { pdfHits, pdfTextOf } from "./pdfText";
import { findAll, foldQuery, NO_SEARCH, pdfSearchAtom } from "./search";

import type { Layout, Page, Rect } from "./layout";
import type { PdfBackground } from "./pdfFiles";
import type { Hit } from "./search";

/** Results show while the rest is still read, so often, in ms. */
const SHOW_EVERY = 150;

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

const isPdf = (page: Page): page is Page & { background: PdfBackground } =>
  page.background.kind === "pdf";

const SearchBar = ({
  layout,
  current,
  top,
  onShow,
}: {
  layout: Layout;
  /** the page in view */
  current: number;
  top: number;
  onShow: (page: Page, part: Rect) => void;
}) => {
  const slot = useHostSlot("mms-search-slot", place);
  const m = usePageMessages();
  const [search, setSearch] = useAtom(pdfSearchAtom);
  const [text, setText] = useState("");
  const [counts, setCounts] = useState<{ page: string; count: number }[]>([]);
  const [reading, setReading] = useState(false);
  const { query } = search;

  const pages = layout.pages.filter(isPdf);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  // what is on the pages, not where they are
  const key = JSON.stringify(
    pages.map(({ id, background: { asset, number } }) => [id, asset, number]),
  );
  const startRef = useRef(current);
  startRef.current = current;

  useEffect(() => holdPdfFiles(), []);
  useEffect(() => () => setSearch(NO_SEARCH), [setSearch]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const query = foldQuery(text);
      setSearch((search) =>
        search.query === query ? search : { ...search, query, current: null },
      );
    }, 200);
    return () => window.clearTimeout(timer);
  }, [text, setSearch]);

  useEffect(() => {
    setCounts([]);
    if (!query) {
      setReading(false);
      return;
    }
    let wanted = true;
    const read = async () => {
      setReading(true);
      const found: { page: string; count: number }[] = [];
      let shown = performance.now();
      for (const page of pagesRef.current) {
        try {
          const { length } = findAll(await pdfTextOf(page.background), query);
          if (length) {
            found.push({ page: page.id!, count: length });
          }
        } catch {
          // a PDF that isn't here, or a broken page: the others go on
        }
        if (!wanted) {
          return;
        }
        if (performance.now() - shown > SHOW_EVERY) {
          setCounts([...found]);
          shown = performance.now();
        }
      }
      setCounts(found);
      setReading(false);
    };
    void read();
    return () => {
      wanted = false;
    };
  }, [query, key]);

  const show = async (hit: Hit) => {
    setSearch((search) => ({ ...search, current: hit }));
    const page = pagesRef.current.find(({ id }) => id === hit.page);
    if (page) {
      const hits = await pdfHits(page.background, page.width, query);
      if (hits[hit.nth]?.length) {
        onShow(page, hits[hit.nth][0]);
      }
    }
  };
  const showRef = useRef(show);
  showRef.current = show;

  // the first one from the page in view on
  const shownHit = search.current;
  useEffect(() => {
    if (shownHit || !counts.length) {
      return;
    }
    const here = layout.pages[startRef.current]?.y ?? 0;
    const later = counts.find(
      ({ page }) => pagesRef.current.find(({ id }) => id === page)!.y >= here,
    );
    if (later || !reading) {
      void showRef.current({ page: (later ?? counts[0]).page, nth: 0 });
    }
  }, [counts, reading, shownHit, layout]);

  const total = counts.reduce((sum, { count }) => sum + count, 0);
  let index = -1;
  if (shownHit) {
    let before = 0;
    for (const { page, count } of counts) {
      if (page === shownHit.page) {
        index = before + shownHit.nth;
        break;
      }
      before += count;
    }
  }
  const step = (by: number) => {
    if (!total) {
      return;
    }
    let to = (Math.max(index, 0) + by + total) % total;
    for (const { page, count } of counts) {
      if (to < count) {
        void show({ page, nth: to });
        return;
      }
      to -= count;
    }
  };
  const close = () => setSearch(NO_SEARCH);

  return createPortal(
    <div className="mms-search Island" role="search" style={{ top }}>
      <input
        // opened to be written in
        ref={(input) => {
          if (input && !input.dataset.seen) {
            input.dataset.seen = "true";
            input.focus();
          }
        }}
        type="text"
        enterKeyHint="search"
        placeholder={m.searchPdf}
        aria-label={m.searchPdf}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") {
            step(event.shiftKey ? -1 : 1);
          } else if (event.key === "Escape") {
            close();
          }
        }}
      />
      <span role="status">
        {query && (reading || total > 0) ? `${index + 1} / ${total}` : ""}
        {query && reading ? "…" : ""}
        {query && !reading && !total ? m.noHits : ""}
      </span>
      <button
        type="button"
        title={m.previousHit}
        aria-label={m.previousHit}
        disabled={!total}
        onClick={() => step(-1)}
      >
        {collapseUpIcon}
      </button>
      <button
        type="button"
        title={m.nextHit}
        aria-label={m.nextHit}
        disabled={!total}
        onClick={() => step(1)}
      >
        {collapseDownIcon}
      </button>
      <button
        type="button"
        title={m.closeSearch}
        aria-label={m.closeSearch}
        onClick={close}
      >
        {CloseIcon}
      </button>
    </div>,
    slot,
  );
};

export const PdfSearch = (props: Parameters<typeof SearchBar>[0]) => {
  const [{ open }] = useAtom(pdfSearchAtom);
  return open ? <SearchBar {...props} /> : null;
};
