/**
 * The document that is open: gives the editor its drawing, and saves what
 * changes. Excalidraw's own saving, of one drawing for all, rests meanwhile.
 */
import { getNonDeletedElements } from "@excalidraw/element";
import { clearAppStateForLocalStorage } from "@excalidraw/excalidraw/appState";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { STORAGE_KEYS } from "../app_constants";

import { saveFiles, storedFileIds } from "./files";
import { summarize } from "./model";
import { documentStore } from "./store";

import type { DocumentMeta, DocumentView } from "./model";
import type { PageSettings } from "../pages/state";

/** At most this long is lost if the device dies. */
const SAVE_AFTER = 500;
const RETRY_AFTER = 3000;

const VIEW_KEYS = [
  "scrollX",
  "scrollY",
  "zoom",
  "viewBackgroundColor",
  "gridSize",
  "gridStep",
  "gridModeEnabled",
] as const;

type Session = {
  meta: DocumentMeta;
  elements: readonly ExcalidrawElement[];
  view: DocumentView | null;
  pages: PageSettings | null;
  /** it is on the screen for the first time */
  isNew: boolean;
  /** the drawing has reached the editor, so what the editor has is it */
  shown: boolean;
  savedVersion: number;
  savedView: string;
  storedFiles: Set<string>;
  release: () => void;
};

let session: Session | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let saving: Promise<unknown> = Promise.resolve();
let latest: { appState: AppState; files: BinaryFiles } | null = null;
let onProblem: (error: unknown | null) => void = () => {};

/** Whether drawings are documents: not where the browser can't keep them. */
let inUse = false;
export const usesDocuments = () => inUse;
export const startDocuments = () => {
  inUse = true;
};

export const getActiveDocument = () => session?.meta ?? null;
export const isFirstShow = () => session?.isNew ?? false;
/** Another name for the document that is open. */
export const renameActive = async (title: string) => {
  const meta = session?.meta;
  if (meta) {
    await documentStore.update([meta.id], () => ({ title }));
    meta.title = title;
  }
};

export const getActivePages = () => session?.pages ?? null;

export const setActivePages = (pages: PageSettings) => {
  if (session) {
    session.pages = pages;
    session.savedView = "";
    schedule(SAVE_AFTER);
  }
};

const readPreferences = (): Partial<AppState> => {
  try {
    return JSON.parse(
      localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_STATE) ?? "{}",
    );
  } catch {
    return {};
  }
};

/** In place of the one drawing in the browser's storage (localStorage.ts). */
export const getActiveScene = () => {
  // tools and colors are the same everywhere, the view is the document's
  const preferences = readPreferences();
  for (const key of VIEW_KEYS) {
    delete preferences[key];
  }
  return {
    elements: [...(session?.elements ?? [])] as ExcalidrawElement[],
    appState: {
      ...preferences,
      selectedElementIds: {},
      selectedGroupIds: {},
      editingGroupId: null,
      openDialog: null,
      ...session?.view,
      name: session?.meta.title,
    } as Partial<AppState>,
  };
};

const versionOf = (elements: readonly ExcalidrawElement[]) => {
  let version = elements.length;
  const add = (value: number) => {
    version = (version * 31 + value) % 2 ** 45;
  };
  for (const { id, version: count, versionNonce } of elements) {
    for (let i = 0; i < id.length; i++) {
      add(id.charCodeAt(i));
    }
    add(count);
    add(versionNonce);
  }
  return version;
};

const viewOf = (appState: AppState) =>
  Object.fromEntries(
    VIEW_KEYS.map((key) => [key, appState[key]]),
  ) as DocumentView;

const roomOf = () => /^#room=([\w-]+),/.exec(window.location.hash)?.[1] ?? null;

const save = async (current: Session) => {
  if (!latest) {
    return;
  }
  const { elements } = current;
  const { appState, files } = latest;
  const version = versionOf(elements);
  const view = viewOf(appState);
  const viewKey = JSON.stringify([view, current.pages]);
  if (version === current.savedVersion && viewKey === current.savedView) {
    return;
  }
  const visible = getNonDeletedElements(elements);
  const summary = summarize(visible);
  const room = roomOf();

  // Excalidraw keeps images too, but not in a live session
  const fresh = summary.files.filter(
    (id) => files[id] && !current.storedFiles.has(id),
  );
  if (fresh.length) {
    const stored = await storedFileIds();
    await saveFiles(
      fresh.filter((id) => !stored.has(id)).map((id) => files[id]),
    );
    fresh.forEach((id) => current.storedFiles.add(id));
  }
  await documentStore.saveScene(current.meta.id, {
    scene:
      version === current.savedVersion
        ? undefined
        : { elements: visible, ...summary },
    view,
    pages: current.pages,
    room,
  });
  current.savedVersion = version;
  current.savedView = viewKey;
  try {
    localStorage.setItem(
      STORAGE_KEYS.LOCAL_STORAGE_APP_STATE,
      JSON.stringify(clearAppStateForLocalStorage(appState)),
    );
  } catch {
    // only which tool and colors were in use
  }
};

/** Doesn't start over when more changes come: long strokes are saved too. */
const schedule = (after: number) => {
  timer ??= setTimeout(() => void flush(), after);
};

/** Saves now what isn't yet; resolves to whether all is saved. */
export const flush = (): Promise<boolean> => {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  const current = session;
  const result = saving.then(async () => {
    if (!current || current !== session) {
      return true;
    }
    try {
      await save(current);
      onProblem(null);
      return true;
    } catch (error) {
      console.error(error);
      onProblem(error);
      schedule(RETRY_AFTER);
      return false;
    }
  });
  saving = result;
  return result;
};

/** Follows the editor; returns how to stop. */
export const saveChanges = (
  api: ExcalidrawImperativeAPI,
  onSaveProblem: (error: unknown | null) => void,
) => {
  onProblem = onSaveProblem;
  const unsubscribe = api.onChange((elements, appState, files) => {
    if (!session || appState.isLoading) {
      return;
    }
    if (!session.shown) {
      // an editor that is still empty must not empty the document
      if (!elements.length && session.elements.length) {
        return;
      }
      session.shown = true;
    }
    session.elements = elements;
    latest = { appState, files };
    schedule(SAVE_AFTER);
  });
  const onHide = () => {
    if (document.hidden) {
      void flush();
    }
  };
  const onLeave = () => void flush();
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", onLeave);
  window.addEventListener("blur", onLeave);
  return () => {
    unsubscribe();
    document.removeEventListener("visibilitychange", onHide);
    window.removeEventListener("pagehide", onLeave);
    window.removeEventListener("blur", onLeave);
    onProblem = () => {};
  };
};

/** Another tab has it. */
export const isOpenElsewhere = async (id: string) =>
  !!(await navigator.locks?.query())?.held?.some(
    ({ name }) => name === `mms-document-${id}`,
  );

/** One tab at a time: the last one to open a document has it. */
const hold = (id: string, onLost: () => void) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  navigator.locks
    ?.request(`mms-document-${id}`, { steal: true }, () => held)
    .catch(() => onLost());
  return release;
};

/** What was open, to go on with it after a crash. */
const OPEN_KEY = "mms-open-document";
export const getLastOpen = () => localStorage.getItem(OPEN_KEY);
const setLastOpen = (id: string | null) => {
  try {
    if (id) {
      localStorage.setItem(OPEN_KEY, id);
    } else {
      localStorage.removeItem(OPEN_KEY);
    }
  } catch {
    // then it starts with the list
  }
};

/** False if there is no such document. */
export const openDocument = async (id: string, onLost: () => void) => {
  await closeDocument();
  const [meta, scene] = await Promise.all([
    documentStore.get(id),
    documentStore.loadScene(id),
  ]);
  if (!meta || !scene) {
    setLastOpen(null);
    return false;
  }
  await documentStore
    .takeSnapshot(id)
    .then(() =>
      documentStore.update([id], () => ({
        openedAt: Date.now(),
        assets: summarize(scene.elements).assets,
      })),
    )
    .catch((error) => console.error(error)); // a full disk can still be read
  latest = null;
  const opened: Session = {
    meta,
    elements: scene.elements,
    view: scene.view,
    pages: meta.pages,
    isNew: !scene.view,
    shown: false,
    savedVersion: versionOf(scene.elements),
    savedView: "",
    storedFiles: new Set(),
    release: () => {},
  };
  opened.release = hold(id, () => {
    if (session === opened) {
      drop();
      onLost();
    }
  });
  session = opened;
  setLastOpen(id);
  return true;
};

const drop = () => {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  session?.release();
  session = null;
  latest = null;
};

export class UnsavedError extends Error {}

/**
 * Saves and closes; gives what is needed for a picture of it. Fails if it
 * can't be saved, and it stays open, unless `force`.
 */
export const closeDocument = async ({ force = false } = {}) => {
  if (!session) {
    return null;
  }
  if (!(await flush()) && !force) {
    throw new UnsavedError();
  }
  const closed = session && {
    meta: session.meta,
    elements: getNonDeletedElements(session.elements),
    pages: session.pages,
    ...latest,
  };
  drop();
  setLastOpen(null);
  return closed;
};
