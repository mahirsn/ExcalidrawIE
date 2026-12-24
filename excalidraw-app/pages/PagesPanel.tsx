/** The pages at a glance, in the editor's sidebar: to go to and to arrange. */
import {
  CaptureUpdateAction,
  getCommonBounds,
  newElementWith,
  Sidebar,
} from "@excalidraw/excalidraw";
import {
  collapseDownIcon,
  collapseUpIcon,
  createIcon,
  downloadIcon,
  DuplicateIcon,
  EraserIcon,
  LockedIcon,
  PlusIcon,
  searchIcon,
  share,
  settingsIcon,
  TrashIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import clsx from "clsx";
import throttle from "lodash.throttle";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { NonDeletedExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAtom } from "../app-jotai";
import { pressKey } from "../editorKeys";
import { canShare } from "../native";

import { arrangePages, clearPage } from "./arrange";
import { columnsOf } from "./layout";
import { usePageMessages } from "./messages";
import { holdPdfFiles, onPdfArrival } from "./pdfFiles";
import { createPages, writeRecord } from "./record";
import { canvasLockedAtom, panelDockedAtom } from "./state";
import { usePageDrag } from "./usePageDrag";

import type { ReactNode } from "react";

import type { Step } from "./arrange";
import type { Layout, Page } from "./layout";
import type { Paper } from "./state";

export const PAGES_PANEL = "mms-pages";
/** deleted pages can be had back with one tap for so long, in ms */
const UNDO_FOR = 8000;

/** One row of the grid, in CSS pixels. */
const ROW = 188;
/** where the thumbnails of a row stand, above their numbers */
const STAND = 157;
const COLUMNS = 2;
/** The most a thumbnail takes: two fit beside each other. */
const THUMB = { width: 124, height: 148 };

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.5 };
const RotateIcon = createIcon(
  <g {...stroke} strokeLinecap="round" strokeLinejoin="round">
    <path d="M19.95 11a8 8 0 1 0-.5 4m.5 5v-5h-5" />
  </g>,
  { width: 24, height: 24 },
);
const moveIcon = createIcon(
  <g {...stroke} strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 19V5M4.5 8.5 8 5l3.5 3.5M16 5v14M12.5 15.5 16 19l3.5-3.5" />
  </g>,
  { width: 24, height: 24 },
);
const selectIcon = createIcon(
  <g {...stroke} strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="4" width="16" height="16" rx="3" />
    <path d="m8 12 3 3 5-6" />
  </g>,
  { width: 24, height: 24 },
);
const BookmarkIcon = createIcon(
  <path
    {...stroke}
    strokeLinejoin="round"
    d="M18 7v14l-6-4-6 4V7a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4z"
  />,
  { width: 24, height: 24 },
);

/** Thumbnails are made one at a time, so that the editor stays quick. */
let queue = Promise.resolve();

const Thumbnail = ({
  api,
  page,
  paper,
  elements,
  arrived,
}: {
  api: ExcalidrawImperativeAPI;
  page: Page;
  paper: Paper;
  /** how many PDFs came since the panel opened */
  arrived: number;
  elements: readonly NonDeletedExcalidrawElement[];
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const scale = thumbScale(page);
  const onPage = elements.filter((element) => {
    const [left, top, right, bottom] = getCommonBounds([element]);
    return (
      bottom > page.y &&
      top < page.y + page.height &&
      right > page.x &&
      left < page.x + page.width
    );
  });
  const key = JSON.stringify([
    page.background,
    page.width,
    page.height,
    page.background.kind === "paper" ? paper : arrived,
    // where they are on the page, not on the canvas: pages move
    onPage.map((el) => [el.id, el.versionNonce]),
  ]);
  const latest = useRef({ page, paper, onPage });
  latest.current = { page, paper, onPage };

  useEffect(() => {
    let wanted = true;
    queue = queue.then(async () => {
      if (!wanted || api.isDestroyed) {
        return;
      }
      try {
        const { drawPage, withoutSimulations } = await import("./pdfExport");
        const { page, paper, onPage } = latest.current;
        const canvas = await drawPage(
          page,
          withoutSimulations(onPage),
          api.getFiles(),
          paper,
          undefined,
          scale * Math.min(2, window.devicePixelRatio),
        );
        if (wanted) {
          ref.current?.replaceChildren(canvas);
        }
      } catch (error) {
        console.error(error);
      }
    });
    return () => {
      wanted = false;
    };
  }, [api, key, scale]);

  return (
    <div
      ref={ref}
      className="mms-pages-panel__sheet"
      style={{ width: page.width * scale, height: page.height * scale }}
    />
  );
};

/** how large it is in the panel */
const thumbScale = ({ width, height }: Page) =>
  Math.min(THUMB.width / width, THUMB.height / height);

/** A page number that is used when it is entered. */
const NumberField = ({
  label,
  value,
  max,
  onEnter,
}: {
  label: string;
  value: number;
  max: number;
  onEnter: (value: number) => void;
}) => {
  const [text, setText] = useState<string | null>(null);
  const enter = () => {
    const number = Math.round(Number(text));
    setText(null);
    if (text?.trim() && number >= 1 && number !== value) {
      onEnter(Math.min(number, max));
    }
  };
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      title={label}
      value={text ?? value}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setText(event.target.value.replace(/\D/g, ""))}
      onBlur={enter}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        }
      }}
    />
  );
};

const Panel = ({
  api,
  layout,
  paper,
  columns,
  current,
  onGo,
  onFit,
  onSettings,
  onSearch,
  onAdd,
}: {
  api: ExcalidrawImperativeAPI;
  layout: Layout;
  paper: Paper;
  columns: 1 | 2;
  current: number;
  onGo: (page: Page) => void;
  onFit: (page: Page, whole: boolean) => void;
  onSettings: () => void;
  onSearch: () => void;
  onAdd: () => void;
}) => {
  const m = usePageMessages();
  const { pages, used } = layout;
  const listRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 800 });
  const [locked, setLocked] = useAtom(canvasLockedAtom);
  const [marked, setMarked] = useState(false);
  const [elements, setElements] = useState(() => api.getSceneElements());
  // the one that was tapped, until the view moves on to another
  const [tapped, setTapped] = useState<{
    x: number;
    y: number;
    at: number;
  } | null>(null);

  const [arrived, setArrived] = useState(0);
  // several at once, by their place; null: only the one in view
  const [chosen, setChosen] = useState<ReadonlySet<number> | null>(null);
  useEffect(() => {
    setChosen((chosen) => chosen && new Set());
  }, [pages.length]);

  useEffect(() => holdPdfFiles(), []);
  useEffect(() => onPdfArrival(() => setArrived((count) => count + 1)), []);
  useEffect(() => {
    const update = throttle(() => setElements(api.getSceneElements()), 600);
    const unsubscribe = api.onChange(update);
    return () => {
      unsubscribe();
      update.cancel();
    };
  }, [api]);

  const found = tapped
    ? pages.findIndex((page) => page.y === tapped.y && page.x === tapped.x)
    : -1;
  const selected =
    found >= 0 && tapped!.at === current
      ? found
      : Math.min(current, pages.length - 1);
  const page = pages[selected];

  const shown = pages
    .map((page, index) => ({ page, index }))
    .filter(({ page }) => !marked || page.bookmark);
  const place = shown.findIndex(({ index }) => index === selected);
  const row = Math.floor(Math.max(place, 0) / COLUMNS);

  // the list follows the pages
  useLayoutEffect(() => {
    const list = listRef.current!;
    const top = row * ROW;
    if (
      top < list.scrollTop ||
      top + ROW > list.scrollTop + list.clientHeight
    ) {
      list.scrollTop = top - (list.clientHeight - ROW) / 2;
    }
  }, [row]);
  useEffect(() => {
    const list = listRef.current!;
    const measure = () =>
      setView({ top: list.scrollTop, height: list.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", measure);
    };
  }, []);

  const go = (page: Page) => {
    onGo(page);
    setTapped({ x: page.x, y: page.y, at: -1 });
  };
  // going there moves the view: from then on it is where the view is
  useEffect(() => {
    setTapped((tapped) =>
      tapped?.at === -1 ? { ...tapped, at: current } : tapped,
    );
  }, [current, tapped]);

  const arrange = (
    change: (steps: Step[]) => Step[],
    target: number,
    move = true,
  ) => {
    // an empty last page is there by itself; it is stored when it is used
    const kept = pages.slice(0, Math.max(used, selected + 1));
    const next = arrangePages(
      api.getSceneElementsIncludingDeleted(),
      { pages: kept },
      change(kept.map((_, page) => ({ page }))),
      columnsOf(pages, columns),
    );
    api.updateScene({
      elements: next.elements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    const to = next.pages[Math.min(target, next.pages.length - 1)];
    if (move && to) {
      go(to);
    }
  };
  const moveTo = (to: number, from = selected) =>
    arrange((steps) => {
      const [step] = steps.splice(from, 1);
      steps.splice(to, 0, step);
      return steps;
    }, to);
  const deletePages = (gone: ReadonlySet<number>, target: number) => {
    arrange((steps) => steps.filter((_, i) => !gone.has(i)), target);
    api.setToast({
      message: m.pagesDeleted(gone.size),
      closable: true,
      duration: UNDO_FOR,
      action: { label: m.undo, onClick: () => pressKey("undo") },
    });
    // after anything else it would take back that instead
    const stop = () => {
      window.removeEventListener("pointerdown", forget, true);
      window.removeEventListener("keydown", forget, true);
    };
    const forget = (event: Event) => {
      if (
        event.type === "pointerdown" &&
        (event.target as Element).closest?.(".Toast")
      ) {
        return;
      }
      stop();
      if (!api.isDestroyed) {
        api.setToast(null);
      }
    };
    window.addEventListener("pointerdown", forget, true);
    window.addEventListener("keydown", forget, true);
    window.setTimeout(stop, UNDO_FOR);
  };
  const { drag, start } = usePageDrag(listRef, {
    count: shown.length,
    columns: COLUMNS,
    row: ROW,
    onDrop: (from, to) => moveTo(shown[to].index, shown[from].index),
  });

  const [saving, setSaving] = useState(false);
  /** what is to be done with the pages, once it is known as what */
  const [moving, setMoving] = useState(false);
  const [asking, setAsking] = useState<"save" | "share" | null>(null);
  useEffect(() => setAsking(null), [chosen]);
  const savePages = async (as: "pdf" | "picture") => {
    if (!chosen?.size) {
      return;
    }
    const toShare = asking === "share";
    const indexes = [...chosen].sort((a, b) => a - b);
    const numbers = indexes.map((index) => index + 1);
    const name = `${api.getName()} (${
      numbers.length > 4
        ? `${numbers[0]}…${numbers[numbers.length - 1]}`
        : numbers.join(", ")
    })`;
    const those = indexes.map((index) => pages[index]);
    const toast = (message: string, duration = Infinity) =>
      api.setToast({ message, duration });
    setAsking(null);
    setSaving(true);
    try {
      const { savePdf, savePicture } = await import("./savePdf");
      if (as === "picture") {
        await savePicture(
          api,
          those,
          paper,
          name,
          (page, count) => toast(m.savingPicture(page, count)),
          toShare,
        );
      } else {
        await savePdf(
          api,
          { ...layout, pages: those, used: those.length },
          paper,
          name,
          (page, count) => toast(m.saving(page, count)),
          toShare,
        );
      }
      api.setToast(null);
    } catch (error) {
      console.error(error);
      toast(as === "picture" ? m.pictureFailed : m.saveFailed, 5000);
    } finally {
      setSaving(false);
    }
  };

  const clear = () =>
    api.updateScene({
      elements: clearPage(
        api.getSceneElementsIncludingDeleted(),
        layout,
        selected,
      ),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });

  const toggleBookmark = (page: Page) => {
    const bookmark = !page.bookmark;
    const all = api.getSceneElementsIncludingDeleted();
    api.updateScene({
      elements: page.id
        ? all.map((element) =>
            element.id === page.id
              ? newElementWith(element, {
                  customData: {
                    ...element.customData,
                    ...writeRecord({ ...page, bookmark }),
                  },
                })
              : element,
          )
        : [...createPages([{ ...page, bookmark }]), ...all],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  };

  const picture = page.background.kind === "picture";
  const last = Math.max(used, selected + 1) - 1;
  const action = (
    name: string,
    label: string,
    icon: ReactNode,
    onClick: () => void,
    disabled = false,
    pressed?: boolean,
  ) => (
    <button
      type="button"
      data-page-action={name}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {icon}
    </button>
  );

  const firstRow = Math.max(0, Math.floor(view.top / ROW) - 1);
  const lastRow = Math.ceil((view.top + view.height) / ROW) + 1;
  return (
    <>
      <Sidebar.Header>
        <div className="mms-pages-panel__where">
          <NumberField
            label={m.goTo}
            value={selected + 1}
            max={pages.length}
            onEnter={(number) => go(pages[number - 1])}
          />
          / {pages.length}
        </div>
      </Sidebar.Header>
      <div className="mms-pages-panel__bar">
        <button type="button" onClick={() => onFit(page, false)}>
          {m.fitWidth}
        </button>
        <button type="button" onClick={() => onFit(page, true)}>
          {m.fitPage}
        </button>
        {(marked || pages.some(({ bookmark }) => bookmark)) &&
          action(
            "marked",
            m.onlyMarked,
            BookmarkIcon,
            () => setMarked(!marked),
            false,
            marked,
          )}
        {pages.some(({ background }) => background.kind === "pdf") &&
          action("search", m.searchPdf, searchIcon, onSearch)}
        {action(
          "select",
          m.select,
          selectIcon,
          () => setChosen(chosen ? null : new Set()),
          false,
          !!chosen,
        )}
        {action(
          "lock",
          m.lock,
          LockedIcon,
          () => setLocked(!locked),
          false,
          locked,
        )}
        {action("settings", m.title, settingsIcon, onSettings)}
      </div>
      <div ref={listRef} className="mms-pages-panel__list">
        {!shown.length && <p>{m.noneMarked}</p>}
        <div style={{ height: Math.ceil((shown.length + 1) / COLUMNS) * ROW }}>
          {shown
            .slice(firstRow * COLUMNS, lastRow * COLUMNS)
            .map(({ page, index }, i) => (
              <div
                key={page.id ?? page.y}
                className={clsx("mms-pages-panel__page", {
                  "is-selected": chosen
                    ? chosen.has(index)
                    : index === selected,
                  "is-held": drag && shown[drag.from]?.index === index,
                  "is-target":
                    drag &&
                    drag.to !== drag.from &&
                    shown[drag.to]?.index === index,
                  "is-after": drag && drag.to > drag.from,
                })}
                style={{
                  top: (firstRow + Math.floor(i / COLUMNS)) * ROW,
                  left: `${((i % COLUMNS) * 100) / COLUMNS}%`,
                  width: `${100 / COLUMNS}%`,
                  height: ROW,
                }}
              >
                <button
                  type="button"
                  data-thumbnail={index + 1}
                  aria-label={m.page(index + 1)}
                  aria-current={index === selected ? "page" : undefined}
                  aria-pressed={chosen ? chosen.has(index) : undefined}
                  onClick={() => {
                    if (!chosen) {
                      go(page);
                      return;
                    }
                    const next = new Set(chosen);
                    if (!next.delete(index)) {
                      next.add(index);
                    }
                    setChosen(next);
                  }}
                  onPointerDown={(event) => {
                    if (!chosen) {
                      start(event, firstRow * COLUMNS + i);
                    }
                  }}
                >
                  <Thumbnail
                    api={api}
                    page={page}
                    paper={paper}
                    elements={elements}
                    arrived={arrived}
                  />
                  <span>{index + 1}</span>
                </button>
                {page.background.kind !== "picture" && !chosen && (
                  <button
                    type="button"
                    data-corner={index + 1}
                    className="mms-pages-panel__corner"
                    style={{
                      // in the corner of the page, not of its place
                      right: `calc(50% - ${
                        (page.width * thumbScale(page)) / 2
                      }px)`,
                      top: STAND - page.height * thumbScale(page),
                    }}
                    title={m.bookmark}
                    aria-label={`${m.bookmark}: ${m.page(index + 1)}`}
                    aria-pressed={page.bookmark}
                    onClick={() => toggleBookmark(page)}
                  >
                    {BookmarkIcon}
                  </button>
                )}
              </div>
            ))}
          {drag && (
            <b
              className="mms-pages-panel__held"
              style={{ left: drag.x, top: drag.y }}
            >
              {(shown[drag.from]?.index ?? 0) + 1}
            </b>
          )}
          {!marked && (
            <button
              type="button"
              data-page-action="new"
              title={m.newPage}
              aria-label={m.newPage}
              className="mms-pages-panel__page mms-pages-panel__new"
              style={{
                top: Math.floor(shown.length / COLUMNS) * ROW,
                left: `${((shown.length % COLUMNS) * 100) / COLUMNS}%`,
                width: `${100 / COLUMNS}%`,
                height: ROW,
              }}
              onClick={onAdd}
            >
              <i>{PlusIcon}</i>
              <span />
            </button>
          )}
        </div>
      </div>
      {chosen ? (
        <div className="mms-pages-panel__bar mms-pages-panel__actions">
          {asking && !!chosen.size && (
            <div className="mms-pages-panel__as Island">
              <span>{asking === "save" ? m.saveAs : m.shareAs}</span>
              <button
                type="button"
                data-as="pdf"
                onClick={() => void savePages("pdf")}
              >
                PDF
              </button>
              <button
                type="button"
                data-as="picture"
                onClick={() => void savePages("picture")}
              >
                {m.asPicture}
              </button>
            </div>
          )}
          <span role="status">{m.selected(chosen.size)}</span>
          {action(
            "copy",
            m.copyPage,
            DuplicateIcon,
            () => {
              const last = Math.max(...chosen);
              arrange((steps) => {
                const copies = [...chosen]
                  .sort((a, b) => a - b)
                  .map((page) => ({ page, copy: true }));
                steps.splice(last + 1, 0, ...copies);
                return steps;
              }, last + 1);
            },
            !chosen.size,
          )}
          {action(
            "turn",
            m.turnPage,
            RotateIcon,
            () =>
              arrange(
                (steps) =>
                  steps.map((step, i) =>
                    chosen.has(i) && pages[i].background.kind !== "picture"
                      ? { page: i, turn: true }
                      : step,
                  ),
                selected,
                false,
              ),
            !chosen.size,
          )}
          {action(
            "save",
            m.savePages,
            downloadIcon,
            () => setAsking(asking === "save" ? null : "save"),
            !chosen.size || saving,
            asking === "save",
          )}
          {canShare("application/pdf") &&
            action(
              "share",
              m.sharePages,
              share,
              () => setAsking(asking === "share" ? null : "share"),
              !chosen.size || saving,
              asking === "share",
            )}
          {action(
            "delete",
            m.deletePage,
            TrashIcon,
            () => deletePages(chosen, Math.max(0, Math.min(...chosen) - 1)),
            !chosen.size,
          )}
        </div>
      ) : (
        <div className="mms-pages-panel__bar mms-pages-panel__actions">
          {moving && last > 0 && (
            <div className="mms-pages-panel__as Island">
              <span>{m.move}</span>
              {action(
                "up",
                m.moveUp,
                collapseUpIcon,
                () => moveTo(selected - 1),
                selected === 0,
              )}
              <NumberField
                label={m.moveTo}
                value={selected + 1}
                max={last + 1}
                onEnter={(number) => moveTo(number - 1)}
              />
              {action(
                "down",
                m.moveDown,
                collapseDownIcon,
                () => moveTo(selected + 1),
                selected >= last,
              )}
            </div>
          )}
          {action("add", m.addPage, PlusIcon, () =>
            arrange((steps) => {
              steps.splice(selected + 1, 0, "blank");
              return steps;
            }, selected + 1),
          )}
          {action("copy", m.copyPage, DuplicateIcon, () =>
            arrange((steps) => {
              steps.splice(selected + 1, 0, { page: selected, copy: true });
              return steps;
            }, selected + 1),
          )}
          {action(
            "turn",
            m.turnPage,
            RotateIcon,
            () =>
              arrange((steps) => {
                steps[selected] = { page: selected, turn: true };
                return steps;
              }, selected),
            picture,
          )}
          {action(
            "move",
            m.move,
            moveIcon,
            () => setMoving(!moving),
            last === 0,
            moving,
          )}
          {action("clear", m.clearPage, EraserIcon, clear)}
          {action("delete", m.deletePage, TrashIcon, () =>
            deletePages(new Set([selected]), selected),
          )}
        </div>
      )}
    </>
  );
};

export const PagesPanel = (props: Parameters<typeof Panel>[0]) => {
  const { openSidebar } = useUIAppState();
  const [docked, setDocked] = useAtom(panelDockedAtom);
  return (
    <Sidebar
      name={PAGES_PANEL}
      className="mms-pages-panel"
      docked={docked}
      onDock={setDocked}
    >
      {openSidebar?.name === PAGES_PANEL && <Panel {...props} />}
    </Sidebar>
  );
};
