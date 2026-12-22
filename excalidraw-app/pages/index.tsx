/**
 * Pages: the canvas as sheets of paper one below the other, with PDF files
 * opened as pages to write on and pages saved as a PDF. It is a view of the
 * same drawing: turning it off gives the infinite canvas back.
 */
import { Region, useEditorInterface } from "@excalidraw/excalidraw";
import {
  collapseDownIcon,
  collapseUpIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import throttle from "lodash.throttle";
import { useCallback, useEffect, useRef, useState } from "react";

import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { useAtom } from "../app-jotai";
import { documentMessages } from "../documents/messages";
import { getActiveDocument, isFirstShow } from "../documents/session";
import { documentStore } from "../documents/store";

import { layoutPages, originFor, PAGE_HEIGHT, PAGE_WIDTH } from "./layout";
import { usePageMessages } from "./messages";
import { PageLayer } from "./PageLayer";
import { PagesDialog } from "./PagesDialog";
import { handlePagePointers, limitView, viewOf } from "./pointer";
import { pagesDialogOpenAtom, pageSettingsAtom } from "./state";

import "./pages.scss";

import type { Layout } from "./layout";
import type { PageLimits } from "./pointer";

export { usePageMessages } from "./messages";
export { pagesDialogOpenAtom } from "./state";

/** Room for the editor's bars around the pages, in screen pixels. */
const OFFSETS = { top: 72, right: 8, bottom: 140, left: 8 };
/** Off phones, the pens are at the top too. */
const WIDE_OFFSETS = { ...OFFSETS, top: 128 };

const useOffsets = () =>
  useEditorInterface().formFactor === "phone" ? OFFSETS : WIDE_OFFSETS;

const sameLayout = (a: Layout | null, b: Layout) =>
  JSON.stringify(a) === JSON.stringify(b);

const showPage = (
  api: ExcalidrawImperativeAPI,
  y: number,
  layout: Layout,
  offsets: typeof OFFSETS,
  fit = false,
) => {
  const { width, zoom: current } = api.getAppState();
  const zoom = fit
    ? Math.min(1, (width - offsets.left - offsets.right) / PAGE_WIDTH)
    : current.value;
  api.updateScene({
    appState: {
      zoom: { value: zoom } as typeof current,
      scrollX: width / 2 / zoom - (layout.pages[0].x + PAGE_WIDTH / 2),
      scrollY: offsets.top / zoom - y,
    },
  });
};

const PageView = ({
  api,
  layout,
}: {
  api: ExcalidrawImperativeAPI;
  layout: Layout;
}) => {
  const m = usePageMessages();
  const phone = useEditorInterface().formFactor === "phone";
  const [, setOpen] = useAtom(pagesDialogOpenAtom);
  const offsets = useOffsets();
  const [index, setIndex] = useState(0);
  const { pages, bounds } = layout;
  const { width, height } = useUIAppState();
  // zooming out ends where a whole page fits
  const minZoom = Math.max(
    0.1,
    Math.min(
      1,
      (width - offsets.left - offsets.right) / PAGE_WIDTH,
      (height - offsets.top - offsets.bottom) / PAGE_HEIGHT,
    ),
  );

  const limitsRef = useRef<PageLimits>(null!);
  limitsRef.current = { pages, bounds, offsets, minZoom };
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

  const go = (to: number) => showPage(api, pages[to].y, layout, offsets);

  return (
    <Region area={phone ? "top-left" : "bottom-left"}>
      <Region.Item order={20}>
        <div className="mms-page-pill Island">
          <button
            type="button"
            title={m.previous}
            aria-label={m.previous}
            disabled={index === 0}
            onClick={() => go(index - 1)}
          >
            {collapseUpIcon}
          </button>
          <button type="button" title={m.title} onClick={() => setOpen(true)}>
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
        </div>
      </Region.Item>
    </Region>
  );
};

const PagesOf = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const [settings, setSettings] = useAtom(pageSettingsAtom);
  const [open, setOpen] = useAtom(pagesDialogOpenAtom);
  const [layout, setLayout] = useState<Layout | null>(null);
  const { enabled, origin, paper } = settings;
  const offsets = useOffsets();

  const getLayout = useCallback(
    () => layoutPages(api.getSceneElements(), origin),
    [api, origin],
  );
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  useEffect(() => {
    if (!enabled) {
      setLayout(null);
      return;
    }
    const update = () => {
      const next = getLayout();
      if (!sameLayout(layoutRef.current, next)) {
        setLayout(next);
      }
      // the pages of a PDF are paper: tapping one offers no unlocking
      const locked = api.getAppState().activeLockedId;
      if (
        locked &&
        api.getSceneElementsMapIncludingDeleted().get(locked as any)?.customData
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

  /** Turns the pages on, starting from what is on the canvas. */
  const enable = (y?: number) => {
    const next = enabled ? origin : originFor(api.getSceneElements());
    setSettings({ enabled: true, origin: next });
    const pages = layoutPages(api.getSceneElements(), next);
    showPage(api, y ?? pages.pages[0].y, pages, offsets, true);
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
          <PageLayer api={api} layout={layout} paper={paper} />
          <PageView api={api} layout={layout} />
        </>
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
