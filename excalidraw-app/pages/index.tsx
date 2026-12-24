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
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import {
  collapseDownIcon,
  collapseUpIcon,
  LockedIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import clsx from "clsx";
import throttle from "lodash.throttle";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { useAtom, useAtomValue, useSetAtom } from "../app-jotai";
import { documentMessages } from "../documents/messages";
import { getActiveDocument, isFirstShow } from "../documents/session";
import { documentStore } from "../documents/store";
import { ergonomicsAtom } from "../ergonomics/state";
import { toolsGiveWayAtom } from "../fullScreen/state";

import { arrangePages } from "./arrange";
import {
  columnsOf,
  layoutPages,
  originFor,
  rowOf,
  storedPages,
} from "./layout";
import { usePageMessages } from "./messages";
import { PageLayer } from "./PageLayer";
import { PagesDialog } from "./PagesDialog";
import { PAGES_PANEL, PagesPanel } from "./PagesPanel";
import { PdfSearch } from "./PdfSearch";
import { PdfLinks } from "./PdfLinks";
import { PdfTextSelection } from "./PdfTextSelection";
import { handlePagePointers, limitView, viewOf } from "./pointer";
import { keepBehind } from "./behind";
import { keepLocked } from "./record";
import { refit } from "./refit";
import { ScrollBar } from "./ScrollBar";
import { takeUnfinished } from "./unfinished";
import { NO_SEARCH, pdfSearchAtom } from "./search";
import {
  canvasLockedAtom,
  currentPageAtom,
  pagesDialogOpenAtom,
  pageSettingsAtom,
  pageTurner,
  panelDockedAtom,
} from "./state";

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

/** With the tools out of the way, a page can be as tall as the screen. */
const CLEAR = { top: 24, bottom: 72 };

/** What lies at the sides of a page that is zoomed in, with some room. */
const SIDES = { left: 80, right: 64 };
const LEFT_HANDED_SIDES = { left: SIDES.right, right: SIDES.left };
const PHONE_SIDES = { left: 24, right: 24 };

/** With the tools at the bottom, above the editor's other buttons there. */
const LOW_OFFSETS = { ...OFFSETS, bottom: 196 };

/** So far the end is pulled up for another page, in screen pixels. */
const PULL = 120;

/** What the panel takes, in screen pixels. */
const PANEL_WIDTH = 294;

const useOffsets = () => {
  const { low } = useAtomValue(ergonomicsAtom);
  return useEditorInterface().formFactor === "phone"
    ? OFFSETS
    : low
    ? LOW_OFFSETS
    : WIDE_OFFSETS;
};

const sameLayout = (a: Layout | null, b: Layout) =>
  JSON.stringify(a) === JSON.stringify(b);

const showPage = (
  api: ExcalidrawImperativeAPI,
  at: number | Pick<Page, "x" | "y">,
  layout: Layout,
  offsets: typeof OFFSETS,
  fit: false | "start" | "width" | "page" = false,
) => {
  const { width, height, zoom: current } = api.getAppState();
  const found = layout.pages.findIndex((page) =>
    typeof at === "number" ? page.y === at : page.x === at.x && page.y === at.y,
  );
  const page = layout.pages[Math.max(found, 0)];
  const y = typeof at === "number" ? at : at.y;
  // two side by side are fitted together
  const row = rowOf(layout.pages, Math.max(found, 0));
  const wide = (width - offsets.left - offsets.right) / row.width;
  const tall = (height - offsets.top - offsets.bottom) / row.height;
  const zoom = !fit
    ? current.value
    : fit === "start"
    ? Math.min(1, wide)
    : fit === "width"
    ? wide
    : Math.min(wide, tall);
  // zoomed in, only the one that was meant
  const middle =
    zoom <= wide * 1.001 ? row.x + row.width / 2 : page.x + page.width / 2;
  api.updateScene({
    appState: {
      zoom: { value: zoom } as typeof current,
      scrollX: (width + offsets.left - offsets.right) / 2 / zoom - middle,
      scrollY: offsets.top / zoom - y,
    },
  });
};

const PageView = ({
  api,
  layout,
  paper,
  turning,
  columns,
}: {
  api: ExcalidrawImperativeAPI;
  layout: Layout;
  paper: Paper;
  /** one page at a time, turned sideways */
  turning: boolean;
  /** how many are to lie side by side */
  columns: 1 | 2;
}) => {
  const m = usePageMessages();
  const phone = useEditorInterface().formFactor === "phone";
  const [, setOpen] = useAtom(pagesDialogOpenAtom);
  const setSearch = useSetAtom(pdfSearchAtom);
  const base = useOffsets();
  const { width, height, openSidebar } = useUIAppState();
  const wasOpen = useRef(false);
  // the panel stays open beside the pages
  const beside =
    useAtomValue(panelDockedAtom) &&
    width > 3 * PANEL_WIDTH &&
    openSidebar?.name === PAGES_PANEL;
  const offsets = useMemo(
    () => (beside ? { ...base, right: base.right + PANEL_WIDTH } : base),
    [base, beside],
  );
  const giveWay = useAtomValue(toolsGiveWayAtom) && !phone;
  /** what a page is fitted into */
  const fitted = useMemo(
    () => (giveWay ? { ...offsets, ...CLEAR } : offsets),
    [giveWay, offsets],
  );
  const isLeftHanded = useAtomValue(ergonomicsAtom).left;
  const sides = phone ? PHONE_SIDES : isLeftHanded ? LEFT_HANDED_SIDES : SIDES;
  const [inView, setIndex] = useState(0);
  const { pages } = layout;
  // the page that is turned to, by where it is: others may go or come
  const [shown, setShown] = useState<number | null>(null);
  let index = Math.min(inView, pages.length - 1);
  if (turning && shown !== null) {
    const found = pages.findIndex((page) => page.y >= shown - 1);
    index = found < 0 ? pages.length - 1 : found;
  }
  const only = turning ? pages[index] : null;
  const onlyKey = only && [only.x, only.y, only.width, only.height].join();
  const bounds = useMemo(() => {
    const [x, y, width, height] = (onlyKey ?? "").split(",").map(Number);
    return onlyKey ? { x, y, width, height } : layout.bounds;
  }, [onlyKey, layout.bounds]);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const indexRef = useRef(index);
  indexRef.current = index;
  const setCurrent = useSetAtom(currentPageAtom);
  useEffect(() => setCurrent(index), [index, setCurrent]);
  const widest =
    only?.width ?? Math.max(...pages.map((_, i) => rowOf(pages, i).width));
  const tallest = only?.height ?? Math.max(...pages.map((page) => page.height));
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

  /** Shows a page, having turned to it if there is one at a time. */
  const show = (
    at: number | Pick<Page, "x" | "y">,
    fit: Parameters<typeof showPage>[4] = turning ? "page" : false,
    now: Layout = layout,
  ) => {
    if (turning) {
      flushSync(() => setShown(typeof at === "number" ? at : at.y));
    }
    showPage(api, at, now, fit ? fitted : offsets, fit);
  };

  const turnRef = useRef<(by: 1 | -1) => void>(null!);
  turnRef.current = (by) => {
    const page = pages[index + by];
    if (page) {
      show(page);
    }
  };
  const setTurner = useSetAtom(pageTurner);
  useEffect(() => {
    setTurner({ turn: (by) => turnRef.current(by) });
    return () => setTurner({ turn: null });
  }, [setTurner]);

  const addLastPage = () => {
    const next = arrangePages(
      api.getSceneElementsIncludingDeleted(),
      { pages },
      [...pages.map((_, page) => ({ page })), "blank"],
      columnsOf(pages, columns),
    );
    api.updateScene({
      elements: next.elements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    const last = next.pages[next.pages.length - 1];
    show(last, undefined, { ...layout, pages: next.pages });
  };
  const onPull = (pixels: number, done: boolean) => {
    if (turning) {
      return;
    }
    const far = pixels >= PULL;
    if (done && far) {
      addLastPage();
    }
    setPulled(done || pixels < PULL / 6 ? null : far ? "release" : "pull");
  };
  const { container } = useExcalidrawContainer();
  const slide = (pixels: number, to?: number) => {
    for (const element of container?.querySelectorAll<HTMLElement>(
      ".mms-pages, .excalidraw__canvas",
    ) ?? []) {
      element.style.translate = to === undefined && pixels ? `${pixels}px` : "";
      if (to !== undefined) {
        element.animate(
          [{ translate: `${pixels}px` }, { translate: `${to}px` }],
          { duration: 220, easing: "ease-out" },
        );
      }
    }
  };
  const onTurn = (pixels: number, done: boolean, speed: number) => {
    const next = index + (pixels < 0 ? 1 : -1);
    const beyond = next >= pages.length;
    const far = Math.abs(pixels) >= PULL;
    if (!done) {
      // where there is no page, it gives way less
      slide(next < 0 || beyond ? pixels / 3 : pixels);
      setPulled(
        beyond && Math.abs(pixels) > PULL / 6
          ? far
            ? "release"
            : "pull"
          : null,
      );
      return;
    }
    setPulled(null);
    const flung =
      Math.abs(speed) > 0.3 && Math.sign(speed) === Math.sign(pixels);
    if (beyond ? far : next >= 0 && pixels && (far || flung)) {
      if (beyond) {
        addLastPage();
      } else {
        show(pages[next].y);
      }
      // the next one comes from where it lies
      slide((pixels < 0 ? 1 : -1) * width + pixels, 0);
    } else if (pixels) {
      slide(next < 0 || beyond ? pixels / 3 : pixels, 0);
    }
  };
  // the ink of the pages before and after isn't seen beside this one
  useEffect(() => {
    if (!container || !only) {
      return;
    }
    const clip = () => {
      const { scrollX, scrollY, zoom, width, height } = api.getAppState();
      const x = (only.x + scrollX) * zoom.value;
      const y = (only.y + scrollY) * zoom.value;
      const sides = [
        y,
        width - x - only.width * zoom.value,
        height - y - only.height * zoom.value,
        x,
      ];
      container.style.setProperty(
        "--mms-only",
        `inset(${sides.map((side) => `${Math.max(0, side)}px`).join(" ")})`,
      );
    };
    clip();
    container.classList.add("mms-turning");
    const unsubscribe = api.onScrollChange(clip);
    return () => {
      unsubscribe();
      container.classList.remove("mms-turning");
    };
  }, [api, container, only, width, height]);

  limitsRef.current = {
    pages: only ? [only] : pages,
    bounds,
    offsets,
    sides,
    minZoom,
    locked,
    onPull,
    onTurn: turning ? onTurn : null,
  };
  useEffect(() => handlePagePointers(api, () => limitsRef.current), [api]);

  // the editor's own limits, which a wheel meets
  const [isWide, setWide] = useState(false);
  const boundsWidth = bounds.width;
  useEffect(() => {
    const measure = () => {
      const { zoom, width } = api.getAppState();
      const room = width - offsets.left - offsets.right;
      setWide(boundsWidth * zoom.value > room + sides.left);
    };
    measure();
    return api.onScrollChange(measure);
  }, [api, boundsWidth, offsets, sides]);

  /** how wide the room for the pages was */
  const roomRef = useRef<number | null>(null);
  const widestRef = useRef(widest);
  widestRef.current = widest;

  // pages are where the canvas ends
  useEffect(() => {
    const lock = () => {
      const now = viewOf(api.getAppState());
      const room = width - offsets.left - offsets.right;
      const before = roomRef.current;
      roomRef.current = room;
      if (before !== null) {
        const zoom = refit(now.zoom, widestRef.current, before, room);
        // what is at the top stays there
        now.scrollY += offsets.top / zoom - offsets.top / now.zoom;
        now.zoom = zoom;
      }
      const view = limitView(now, limitsRef.current, {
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
            offsets: isWide
              ? {
                  ...offsets,
                  left: offsets.left + sides.left,
                  right: offsets.right + sides.right,
                }
              : offsets,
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
  }, [api, bounds, offsets, sides, isWide, minZoom, width, height]);
  // turning begins with the page in view, as a whole: after the view was
  // locked to it
  useEffect(() => {
    if (turning) {
      const { y } = layoutRef.current.pages[indexRef.current];
      setShown(y);
      showPage(api, y, layoutRef.current, fitted, "page");
    } else {
      setShown(null);
    }
  }, [api, turning, fitted]);

  useEffect(() => () => api.setViewport(null), [api]);

  useEffect(() => {
    const update = () => {
      const { scrollX, scrollY, zoom, width, height } = api.getAppState();
      const middle = height / 2 / zoom.value - scrollY;
      const across = width / 2 / zoom.value - scrollX;
      let next = pages.findIndex((page) => page.y + page.height > middle);
      if (next < 0) {
        next = pages.length - 1;
      }
      // of two, the left one, unless only the other is seen
      const beside = pages[next + 1];
      if (
        beside?.y === pages[next].y &&
        (across - beside.x) * zoom.value > width * 0.1
      ) {
        next++;
      }
      setIndex(next);
    };
    update();
    return api.onScrollChange(update);
  }, [api, pages]);

  /** Brings a part of a page into view, a third down, unless it is. */
  const showPart = (page: Page, part: Rect) => {
    if (turning && page.y !== only?.y) {
      show(page.y);
    }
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

  /** To where a link leads; what it returns leads back. */
  const follow = (page: Page, y: number | null) => {
    const { scrollX, scrollY } = api.getAppState();
    const from = pages[index];
    if (y === null) {
      show(page);
    } else {
      showPart(page, { x: 0, y, width: page.width, height: 24 });
    }
    return {
      page: index + 1,
      back: () => {
        if (turning) {
          show(from);
        } else {
          api.updateScene({ appState: { scrollX, scrollY } });
        }
      },
    };
  };

  const row = rowOf(pages, index);
  const go = (to: number) => show(pages[to]);

  return (
    <>
      <PdfTextSelection api={api} pages={pages} />
      <PdfLinks api={api} pages={pages} top={offsets.top} onFollow={follow} />
      <PdfSearch
        layout={layout}
        current={index}
        top={offsets.top}
        onShow={showPart}
      />
      <ScrollBar
        api={api}
        limits={limitsRef}
        locked={locked || turning}
        page={Math.min(index, pages.length - 1) + 1}
        count={pages.length}
        top={offsets.top}
      />
      <PagesPanel
        api={api}
        layout={layout}
        paper={paper}
        columns={columns}
        current={index}
        onGo={(page) => show(page)}
        onFit={(page, whole) => show(page, whole ? "page" : "width")}
        onSettings={() => setOpen(true)}
        onAdd={addLastPage}
        onSearch={() => {
          api.toggleSidebar({ name: PAGES_PANEL, force: false });
          setSearch({ ...NO_SEARCH, open: true });
        }}
      />
      <Region area={phone ? "top-left" : "bottom-left"}>
        <Region.Item order={20}>
          <div className="mms-page-pill">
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
              disabled={row.from === 0}
              onClick={() => go(rowOf(pages, row.from - 1).from)}
            >
              {collapseUpIcon}
            </button>
            <button
              type="button"
              title={m.panel}
              // a press beside a panel that isn't docked closes it already
              onPointerDown={() => {
                wasOpen.current = openSidebar?.name === PAGES_PANEL;
              }}
              onClick={(event) => {
                const open = event.detail
                  ? wasOpen.current
                  : openSidebar?.name === PAGES_PANEL;
                api.toggleSidebar({ name: PAGES_PANEL, force: !open });
              }}
            >
              {Math.min(index, pages.length - 1) + 1} / {pages.length}
            </button>
            <button
              type="button"
              title={m.next}
              aria-label={m.next}
              disabled={row.to >= pages.length}
              onClick={() => go(row.to)}
            >
              {collapseDownIcon}
            </button>
            {locked && (
              <button
                type="button"
                title={m.lock}
                aria-label={m.lock}
                aria-pressed
                onClick={() => setLocked(false)}
              >
                {LockedIcon}
              </button>
            )}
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
  const { enabled, origin, paper, turning = false, columns = 1 } = settings;
  const offsets = useOffsets();
  const current = useAtomValue(currentPageAtom);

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
      // pages of a drawing that isn't there yet would move the view to them
      if (api.getAppState().isLoading) {
        return;
      }
      const next = getLayout();
      if (!sameLayout(layoutRef.current, next)) {
        setLayout(next);
      }
      const all = api.getSceneElementsIncludingDeleted();
      const locked = keepLocked(all);
      const kept = keepBehind(locked ?? all) ?? locked;
      if (kept) {
        api.updateScene({
          elements: kept,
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

  /** Lays the pages side by side, or below each other, with what is on them. */
  const relayout = (columns: 1 | 2) => {
    const { pages } = layoutPages(api.getSceneElements(), origin);
    const next = arrangePages(
      api.getSceneElementsIncludingDeleted(),
      { pages },
      pages.map((_, page) => ({ page })),
      columns,
    );
    api.updateScene({
      elements: next.elements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    return next.pages;
  };

  /** Turns the pages on, starting from what is on the canvas. */
  const enable = (y?: number) => {
    const next = enabled ? origin : originFor(api.getSceneElements());
    setSettings({ enabled: true, origin: next });
    const pages = layoutPages(api.getSceneElements(), next);
    showPage(api, y ?? pages.pages[0].y, pages, offsets, "start");
  };

  const enableRef = useRef(enable);
  enableRef.current = enable;
  const getLayoutRef = useRef(() => layoutPages([], origin));
  getLayoutRef.current = () =>
    layoutPages(
      api.getSceneElements(),
      enabled ? origin : originFor(api.getSceneElements()),
    );

  // a PDF that is kept already, with what it says meanwhile
  const addPdf = useCallback(
    async (asset: string) => {
      const m = documentMessages();
      const toast = (message: string, duration = Infinity) =>
        api.setToast({ message, duration, closable: duration !== Infinity });
      try {
        const file = await documentStore.loadAsset(asset);
        const { importPdf } = await import("./pdfImport");
        const y = await importPdf(
          api,
          file!.blob,
          getLayoutRef.current(),
          (page, count) => toast(m.importing(page, count)),
          asset,
        );
        api.setToast(null);
        enableRef.current(y);
        return true;
      } catch (error: any) {
        if (!api.isDestroyed) {
          console.error(error);
          toast(
            error?.name === "PasswordException" ? m.password : m.importFailed,
            10_000,
          );
        }
        return false;
      }
    },
    [api],
  );

  // the app was ended while pages were being added
  useEffect(() => {
    if (!getActiveDocument()?.adding) {
      return;
    }
    let started = false;
    const start = async () => {
      if (started || api.isDestroyed || api.getAppState().isLoading) {
        return;
      }
      started = true;
      const asset = await takeUnfinished();
      const isThere = api
        .getSceneElementsIncludingDeleted()
        .some(({ customData }) => customData?.mmsPage?.asset === asset);
      if (asset && !isThere && !api.isDestroyed) {
        await addPdf(asset);
      }
    };
    void start();
    const unsubscribe = api.onChange(() => void start());
    return () => {
      started = true;
      unsubscribe();
    };
  }, [api, addPdf]);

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
      if (meta.type === "paged" && isFirstShow()) {
        // a new notebook is to be written in
        api.setActiveTool({ type: "freedraw" });
      }
      if (meta.pdf?.opened !== false) {
        return;
      }
      if (await addPdf(meta.pdf.assetId)) {
        const pdf = { ...meta.pdf, opened: true };
        meta.pdf = pdf;
        await documentStore
          .update([meta.id], () => ({ pdf }))
          .catch((error) => console.error(error));
      }
    };
    void start();
    const unsubscribe = api.onChange(() => void start());
    return () => {
      started = true;
      unsubscribe();
    };
  }, [api, addPdf]);

  return (
    <>
      {enabled && layout && (
        <>
          <PageLayer api={api} pages={layout.pages} paper={paper} />
          <PageView
            api={api}
            layout={layout}
            paper={paper}
            turning={turning}
            columns={columns}
          />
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
              const { columns: wanted } = change;
              if (wanted && getLayout().pages.length > 1) {
                const { pages } = getLayout();
                if (columnsOf(pages) !== wanted) {
                  const next = relayout(wanted);
                  const layout = layoutPages(api.getSceneElements(), origin);
                  showPage(
                    api,
                    next[Math.min(current, next.length - 1)],
                    layout,
                    offsets,
                    wanted === 2 ? "width" : "start",
                  );
                }
              }
              setSettings(change);
            }
          }}
          onOpened={(y) => {
            setOpen(false);
            // a PDF comes in one column, below the others
            const at = getLayout().pages.findIndex((page) => page.y === y);
            enable(enabled && columns === 2 && at >= 0 ? relayout(2)[at].y : y);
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
