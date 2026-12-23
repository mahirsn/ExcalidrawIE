/**
 * Pages: the canvas as sheets of paper one below the other, with PDF files
 * opened as pages to write on and pages saved as a PDF. It is a view of the
 * same drawing: turning it off gives the infinite canvas back.
 */
import {
  CaptureUpdateAction,
  Region,
  useEditorInterface,
} from "@excalidraw/excalidraw";
import {
  collapseDownIcon,
  collapseUpIcon,
  LockedIcon,
  UnlockedIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import clsx from "clsx";
import throttle from "lodash.throttle";
import { useCallback, useEffect, useRef, useState } from "react";

import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { useAtom, useSetAtom } from "../app-jotai";
import { documentMessages } from "../documents/messages";
import { getActiveDocument, isFirstShow } from "../documents/session";
import { documentStore } from "../documents/store";

import { arrangePages } from "./arrange";
import { layoutPages, originFor, storedPages } from "./layout";
import { usePageMessages } from "./messages";
import { PageLayer } from "./PageLayer";
import { PagesDialog } from "./PagesDialog";
import { PAGES_PANEL, PagesPanel } from "./PagesPanel";
import { PdfSearch } from "./PdfSearch";
import { handlePagePointers, limitView, viewOf } from "./pointer";
import { keepLocked } from "./record";
import { NO_SEARCH, pdfSearchAtom } from "./search";
import {
  canvasLockedAtom,
  pagesDialogOpenAtom,
  pageSettingsAtom,
} from "./state";
import { ZoomPill } from "./ZoomPill";

import "./pages.scss";

import type { Layout, Page, Rect } from "./layout";
import type { PageLimits } from "./pointer";
import type { Paper } from "./state";

export { usePageMessages } from "./messages";
export { pagesDialogOpenAtom } from "./state";

/** Room for the editor's bars around the pages, in screen pixels. */
const OFFSETS = { top: 72, right: 8, bottom: 140, left: 8 };
/** Off phones, the pens are at the top too. */
const WIDE_OFFSETS = { ...OFFSETS, top: 128 };

/** So far the end is pulled up for another page, in screen pixels. */
const PULL = 120;

const useOffsets = () =>
  useEditorInterface().formFactor === "phone" ? OFFSETS : WIDE_OFFSETS;

const sameLayout = (a: Layout | null, b: Layout) =>
  JSON.stringify(a) === JSON.stringify(b);

const showPage = (
  api: ExcalidrawImperativeAPI,
  y: number,
  layout: Layout,
  offsets: typeof OFFSETS,
  fit: false | "start" | "width" | "page" = false,
) => {
  const { width, height, zoom: current } = api.getAppState();
  const page = layout.pages.find((page) => page.y === y) ?? layout.pages[0];
  const wide = (width - offsets.left - offsets.right) / page.width;
  const tall = (height - offsets.top - offsets.bottom) / page.height;
  const zoom = !fit
    ? current.value
    : fit === "start"
    ? Math.min(1, wide)
    : fit === "width"
    ? wide
    : Math.min(wide, tall);
  api.updateScene({
    appState: {
      zoom: { value: zoom } as typeof current,
      scrollX: width / 2 / zoom - (page.x + page.width / 2),
      scrollY: offsets.top / zoom - y,
    },
  });
};

const PageView = ({
  api,
  layout,
  paper,
  growing,
}: {
  api: ExcalidrawImperativeAPI;
  layout: Layout;
  paper: Paper;
  /** there is an empty page after the last one anyway */
  growing: boolean;
}) => {
  const m = usePageMessages();
  const phone = useEditorInterface().formFactor === "phone";
  const [, setOpen] = useAtom(pagesDialogOpenAtom);
  const setSearch = useSetAtom(pdfSearchAtom);
  const offsets = useOffsets();
  const [index, setIndex] = useState(0);
  const { pages, bounds } = layout;
  const { width, height } = useUIAppState();
  const widest = Math.max(...pages.map((page) => page.width));
  const tallest = Math.max(...pages.map((page) => page.height));
  // zooming out ends where a whole page fits
  const minZoom = Math.max(
    0.1,
    Math.min(
      1,
      (width - offsets.left - offsets.right) / widest,
      (height - offsets.top - offsets.bottom) / tallest,
    ),
  );

  const limitsRef = useRef<PageLimits>(null!);
  const [locked, setLocked] = useAtom(canvasLockedAtom);
  const [pulled, setPulled] = useState<"pull" | "release" | null>(null);

  const addLastPage = () => {
    const next = arrangePages(
      api.getSceneElementsIncludingDeleted(),
      { pages },
      [...pages.map((_, page) => ({ page })), "blank"],
    );
    api.updateScene({
      elements: next.elements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    const { y } = next.pages[next.pages.length - 1];
    showPage(api, y, { ...layout, pages: next.pages }, offsets);
  };
  const onPull = (pixels: number, done: boolean) => {
    const far = pixels >= PULL;
    if (done && far) {
      addLastPage();
    }
    setPulled(done || pixels < PULL / 6 ? null : far ? "release" : "pull");
  };
  limitsRef.current = {
    pages,
    bounds,
    offsets,
    minZoom,
    locked,
    onPull: growing ? null : onPull,
  };
  useEffect(() => handlePagePointers(api, () => limitsRef.current), [api]);

  // pages are where the canvas ends
  useEffect(() => {
    const lock = () => {
      const view = limitView(viewOf(api.getAppState()), limitsRef.current, {
        width,
        height,
      });
      api.updateScene({
        appState: {
          scrollX: view.scrollX,
          scrollY: view.scrollY,
          zoom: { value: view.zoom } as AppState["zoom"],
          scrollConstraints: {
            ...bounds,
            lockScroll: true,
            lockZoom: true,
            zoom: minZoom,
            overscroll: 0,
            offsets,
          },
        },
      });
    };
    lock();
    // loading or clearing a drawing resets the editor's state
    return api.onChange((_, appState) => {
      if (!appState.scrollConstraints) {
        lock();
      }
    });
  }, [api, bounds, offsets, minZoom, width, height]);
  useEffect(() => () => api.setViewport(null), [api]);

  useEffect(() => {
    const update = () => {
      const { scrollY, zoom, height } = api.getAppState();
      const middle = height / 2 / zoom.value - scrollY;
      const next = pages.findIndex((page) => page.y + page.height > middle);
      setIndex(next < 0 ? pages.length - 1 : next);
    };
    update();
    return api.onScrollChange(update);
  }, [api, pages]);

  /** Brings a part of a page into view, a third down, unless it is. */
  const showPart = (page: Page, part: Rect) => {
    const state = api.getAppState();
    const zoom = state.zoom.value;
    const x = (page.x + part.x + state.scrollX) * zoom;
    const y = (page.y + part.y + state.scrollY) * zoom;
    const seen =
      x >= 0 &&
      x + part.width * zoom <= state.width &&
      y >= offsets.top + 56 &&
      y + part.height * zoom <= state.height - offsets.bottom;
    if (!seen) {
      const view = limitView(
        {
          zoom,
          scrollX: state.width / 2 / zoom - page.x - part.x - part.width / 2,
          scrollY: state.height / 3 / zoom - page.y - part.y,
        },
        limitsRef.current,
        state,
      );
      api.updateScene({
        appState: { scrollX: view.scrollX, scrollY: view.scrollY },
      });
    }
  };

  const go = (to: number) => showPage(api, pages[to].y, layout, offsets);

  return (
    <>
      <PdfSearch
        layout={layout}
        current={index}
        top={offsets.top}
        onShow={showPart}
      />
      <ZoomPill
        api={api}
        top={offsets.top}
        onFit={() =>
          showPage(api, pages[index]?.y ?? 0, layout, offsets, "width")
        }
      />
      <PagesPanel
        api={api}
        layout={layout}
        paper={paper}
        current={index}
        onGo={({ y }) => showPage(api, y, layout, offsets)}
        onFit={({ y }, whole) =>
          showPage(api, y, layout, offsets, whole ? "page" : "width")
        }
        onSettings={() => setOpen(true)}
        onSearch={() => {
          api.toggleSidebar({ name: PAGES_PANEL, force: false });
          setSearch({ ...NO_SEARCH, open: true });
        }}
      />
      <Region area={phone ? "top-left" : "bottom-left"}>
        <Region.Item order={20}>
          <div className="mms-page-pill Island">
            {pulled && (
              <span
                role="status"
                className={clsx("mms-page-pull", {
                  "is-far": pulled === "release",
                })}
              >
                {m[pulled]}
              </span>
            )}
            <button
              type="button"
              title={m.previous}
              aria-label={m.previous}
              disabled={index === 0}
              onClick={() => go(index - 1)}
            >
              {collapseUpIcon}
            </button>
            <button
              type="button"
              title={m.panel}
              onClick={() => api.toggleSidebar({ name: PAGES_PANEL })}
            >
              {Math.min(index, pages.length - 1) + 1} / {pages.length}
            </button>
            <button
              type="button"
              title={m.next}
              aria-label={m.next}
              disabled={index >= pages.length - 1}
              onClick={() => go(index + 1)}
            >
              {collapseDownIcon}
            </button>
            <button
              type="button"
              title={m.lock}
              aria-label={m.lock}
              aria-pressed={locked}
              onClick={() => setLocked(!locked)}
            >
              {locked ? LockedIcon : UnlockedIcon}
            </button>
          </div>
        </Region.Item>
      </Region>
    </>
  );
};

const PagesOf = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const [settings, setSettings] = useAtom(pageSettingsAtom);
  const [open, setOpen] = useAtom(pagesDialogOpenAtom);
  const [layout, setLayout] = useState<Layout | null>(null);
  const { enabled, origin, paper } = settings;
  const offsets = useOffsets();

  // a PDF ends with its last page
  const growing = getActiveDocument()?.type !== "pdf";
  const getLayout = useCallback(
    () => layoutPages(api.getSceneElements(), origin, growing),
    [api, origin, growing],
  );
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  useEffect(() => {
    if (!enabled) {
      setLayout(null);
      return;
    }
    const update = () => {
      // pages of a drawing that isn't there yet would move the view to them
      if (api.getAppState().isLoading) {
        return;
      }
      const next = getLayout();
      if (!sameLayout(layoutRef.current, next)) {
        setLayout(next);
      }
      const locked = keepLocked(api.getSceneElementsIncludingDeleted());
      if (locked) {
        api.updateScene({
          elements: locked,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      }
      // the pages of a PDF are paper: tapping one offers no unlocking
      const tapped = api.getAppState().activeLockedId;
      if (
        tapped &&
        api.getSceneElementsMapIncludingDeleted().get(tapped as any)?.customData
          ?.mmsPage
      ) {
        api.updateScene({ appState: { activeLockedId: null } });
      }
    };
    update();
    const later = throttle(update, 150);
    const unsubscribe = api.onChange(later);
    return () => {
      unsubscribe();
      later.cancel();
    };
  }, [api, enabled, getLayout]);

  // a PDF shows on the infinite canvas too, e.g. where somebody joined
  const [free, setFree] = useState<Page[]>([]);
  useEffect(() => {
    if (enabled) {
      return;
    }
    const update = () => {
      const pages = storedPages(api.getSceneElements()).filter(
        ({ background }) => background.kind === "pdf",
      );
      setFree((before) =>
        JSON.stringify(before) === JSON.stringify(pages) ? before : pages,
      );
    };
    update();
    const later = throttle(update, 150);
    const unsubscribe = api.onChange(later);
    return () => {
      unsubscribe();
      later.cancel();
    };
  }, [api, enabled]);

  /** Turns the pages on, starting from what is on the canvas. */
  const enable = (y?: number) => {
    const next = enabled ? origin : originFor(api.getSceneElements());
    setSettings({ enabled: true, origin: next });
    const pages = layoutPages(api.getSceneElements(), next, growing);
    showPage(api, y ?? pages.pages[0].y, pages, offsets, "start");
  };

  const enableRef = useRef(enable);
  enableRef.current = enable;
  // a new document starts on its first page, with the pages of its PDF
  useEffect(() => {
    const meta = getActiveDocument();
    if (
      !meta?.pages?.enabled ||
      !(isFirstShow() || meta.pdf?.opened === false)
    ) {
      return;
    }
    let started = false;
    const start = async () => {
      if (started || api.isDestroyed || api.getAppState().isLoading) {
        return;
      }
      started = true;
      enableRef.current();
      if (meta.pdf?.opened !== false) {
        return;
      }
      const m = documentMessages();
      const toast = (message: string, duration = Infinity) =>
        api.setToast({ message, duration, closable: duration !== Infinity });
      try {
        const asset = await documentStore.loadAsset(meta.pdf.assetId);
        const { importPdf } = await import("./pdfImport");
        const y = await importPdf(
          api,
          asset!.blob,
          layoutPages(api.getSceneElements(), meta.pages!.origin),
          (page, count) => toast(m.importing(page, count)),
          meta.pdf.assetId,
        );
        api.setToast(null);
        enableRef.current(y);
        const pdf = { ...meta.pdf, opened: true };
        meta.pdf = pdf;
        await documentStore.update([meta.id], () => ({ pdf }));
      } catch (error: any) {
        if (!api.isDestroyed) {
          console.error(error);
          toast(
            error?.name === "PasswordException" ? m.password : m.importFailed,
            10_000,
          );
        }
      }
    };
    void start();
    const unsubscribe = api.onChange(() => void start());
    return () => {
      started = true;
      unsubscribe();
    };
  }, [api]);

  return (
    <>
      {enabled && layout && (
        <>
          <PageLayer api={api} pages={layout.pages} paper={paper} />
          <PageView api={api} layout={layout} paper={paper} growing={growing} />
        </>
      )}
      {!enabled && free.length > 0 && (
        <PageLayer api={api} pages={free} paper={paper} free />
      )}
      {open && (
        <PagesDialog
          api={api}
          settings={settings}
          getLayout={() =>
            enabled
              ? getLayout()
              : layoutPages(
                  api.getSceneElements(),
                  originFor(api.getSceneElements()),
                )
          }
          onChange={(change) => {
            if (change.enabled) {
              enable();
            } else {
              setSettings(change);
            }
          }}
          onOpened={(y) => {
            setOpen(false);
            enable(y);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
};

export const Pages = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (excalidrawAPI ? <PagesOf api={excalidrawAPI} /> : null);
