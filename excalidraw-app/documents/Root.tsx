/**
 * Above the editor: shows all documents, or Excalidraw with one of them. The
 * editor is made anew for each, so nothing of one gets into another.
 */
import { loadFromBlob } from "@excalidraw/excalidraw";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type { BinaryFileData } from "@excalidraw/excalidraw/types";

import ExcalidrawApp from "../App";
import { appJotaiStore } from "../app-jotai";
import { APP_ROUTES } from "../app_routes";
import { activeRoomLinkAtom, isCollaboratingAtom } from "../collab/Collab";
import { LocalData } from "../data/LocalData";
import { isNativeApp, setWriting } from "../native";
import { showPageSettings } from "../pages/state";

import { saveFiles } from "./files";
import { Home } from "./Home";
import { documentMessages } from "./messages";
import { migrate } from "./migrate";
import { createMeta, newDocumentId, summarize } from "./model";
import { goHomeAtom } from "./navigation";
import {
  closeDocument,
  getActiveDocument,
  getActivePages,
  getLastOpen,
  isOpenElsewhere,
  openDocument,
  startDocuments,
  UnsavedError,
} from "./session";
import { documentStore } from "./store";
import { makeThumbnail } from "./thumbnail";

import type { DocumentMeta } from "./model";

type View =
  | { kind: "loading" }
  | { kind: "home"; notice: string | null }
  | { kind: "document"; id: string }
  /** the browser keeps no documents (some private windows) */
  | { kind: "plain" };

/** Of somebody else, or from another place: they get their own document. */
const isLink = () =>
  /^#(room|json|url|addLibrary)=/.test(window.location.hash) ||
  /[?&](id|web-share-target|addLibrary)(=|&|$)/.test(window.location.search);

const mark = () => (window.history.state as { mms?: string } | null)?.mms;

/**
 * Whether no other tab has it. A page that was reloaded or crashed holds it
 * for a moment longer. The Android app has no tabs.
 */
const isFree = async (id: string) => {
  for (let tries = 0; !isNativeApp() && (await isOpenElsewhere(id)); tries++) {
    if (tries === 10) {
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return true;
};

const makePicture = async (
  closed: NonNullable<Awaited<ReturnType<typeof closeDocument>>>,
) => {
  const meta = await documentStore.get(closed.meta.id);
  if (!meta || !closed.appState || !closed.files) {
    return;
  }
  const blob = await makeThumbnail(
    closed.elements,
    closed.files,
    closed.pages,
    closed.appState.viewBackgroundColor,
  );
  if (blob) {
    await documentStore.saveThumbnail(meta.id, blob);
    window.dispatchEvent(new Event("mms-documents-changed"));
  }
};

const create = async (
  props: Partial<DocumentMeta> & Pick<DocumentMeta, "title">,
) => {
  const id = newDocumentId();
  await documentStore.create(createMeta({ type: "canvas", ...props, id }), {
    id,
    elements: [],
    view: null,
  });
  return id;
};

/** The document a link is for: the one it had before, or a new one. */
const documentForLink = async () => {
  const m = documentMessages();
  const room = /^#room=([\w-]+),/.exec(window.location.hash)?.[1];
  if (room) {
    const known = (await documentStore.list()).find(
      (meta) => meta.room === room && !meta.trashedAt,
    );
    return known?.id ?? create({ title: m.shared, room });
  }
  return create({
    title: window.location.hash.startsWith("#json=")
      ? m.shared
      : m.untitled(m.canvas),
  });
};

/** A drawing from a file, as a document of its own. */
const documentFromFile = async (file: File) => {
  const { elements, files } = await loadFromBlob(file, null, null);
  await saveFiles(Object.values(files) as BinaryFileData[]);
  const id = newDocumentId();
  await documentStore.create(
    createMeta({
      id,
      type: "canvas",
      title: file.name.replace(/\.[^.]+$/, "") || documentMessages().shared,
      ...summarize(elements),
    }),
    { id, elements, view: null },
  );
  return id;
};

const Documents = () => {
  const [view, setView] = useState<View>({ kind: "loading" });
  const viewRef = useRef(view);
  viewRef.current = view;
  const isWriting = view.kind === "document" || view.kind === "plain";
  useEffect(() => {
    setWriting(isWriting, documentMessages().backAgain);
  }, [isWriting]);
  const startedRef = useRef(false);
  const openRef = useRef<(id: string) => void>(() => {});

  useEffect(() => {
    let turn: Promise<unknown> = Promise.resolve();
    /** One after the other: tapping twice opens one document. */
    const next = (job: () => Promise<void>) => {
      turn = turn.then(job).catch((error) => {
        console.error(error);
        setView({ kind: "home", notice: documentMessages().failed });
      });
    };

    /** False if it can't be saved, and the person stays. */
    const leave = async () => {
      if (!getActiveDocument()) {
        flushSync(() => setView({ kind: "loading" }));
        return true;
      }
      LocalData.flushSave();
      let closed;
      try {
        closed = await closeDocument();
      } catch (error) {
        if (
          !(error instanceof UnsavedError) ||
          !window.confirm(documentMessages().unsaved)
        ) {
          return false;
        }
        closed = await closeDocument({ force: true });
      }
      flushSync(() => setView({ kind: "loading" }));
      // a session that was on leaves these behind when the editor goes
      appJotaiStore.set(isCollaboratingAtom, false);
      appJotaiStore.set(activeRoomLinkAtom, null);
      LocalData.resumeSave("collaboration");
      LocalData.fileStorage.reset();
      if (closed) {
        void makePicture(closed).catch((error) => console.error(error));
      }
      return true;
    };

    const showHome = (notice: string | null = null) => {
      window.history.replaceState(
        { mms: "home" },
        "",
        window.location.pathname,
      );
      setView({ kind: "home", notice });
      launchFiles();
    };

    const show = async (id: string, url = window.location.pathname) => {
      const opened = await openDocument(id, () => {
        flushSync(() => setView({ kind: "loading" }));
        showHome(documentMessages().elsewhere);
      });
      if (!opened) {
        showHome();
        return;
      }
      showPageSettings(getActivePages());
      if (mark() !== "document") {
        window.history.replaceState(
          { mms: "home" },
          "",
          window.location.pathname,
        );
        window.history.pushState({ mms: "document" }, "", url);
      } else {
        window.history.replaceState({ mms: "document" }, "", url);
      }
      setView({ kind: "document", id });
    };

    const open = (id: string) =>
      next(async () => {
        if (viewRef.current.kind === "home" && (await leave())) {
          await show(id);
        }
      });

    const openLink = () =>
      next(async () => {
        const url = window.location.href;
        if (await leave()) {
          await show(await documentForLink(), url);
        }
      });

    const goHome = () => {
      // the way back stays short; popstate does the rest
      if (mark() === "document") {
        window.history.back();
      } else {
        next(async () => {
          if (await leave()) {
            showHome();
          }
        });
      }
    };

    // a file opened with the installed app
    const launchFiles = () =>
      (window as any).launchQueue?.setConsumer(
        (params: { files: { getFile(): Promise<File> }[] }) => {
          if (params.files.length) {
            next(async () => {
              const id = await documentFromFile(
                await params.files[0].getFile(),
              );
              if (await leave()) {
                await show(id);
              }
            });
          }
        },
      );

    const onPopState = () => {
      if (mark() === "home" && getActiveDocument()) {
        next(async () => {
          if (await leave()) {
            showHome();
          } else {
            window.history.pushState({ mms: "document" }, "");
          }
        });
      } else if (mark() === "document" && viewRef.current.kind === "home") {
        // forward again: what was there is closed
        window.history.replaceState({ mms: "home" }, "");
      }
    };
    const onHashChange = (event: Event) => {
      if (/^#(room|json|url)=/.test(window.location.hash)) {
        // Excalidraw would put it in place of what is open
        event.stopImmediatePropagation();
        openLink();
      }
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("hashchange", onHashChange, true);
    appJotaiStore.set(goHomeAtom, { go: goHome });
    openRef.current = open;

    if (!startedRef.current) {
      startedRef.current = true;
      next(async () => {
        try {
          await migrate();
        } catch (error) {
          console.error(error);
          setView({ kind: "plain" });
          return;
        }
        startDocuments();
        if (isLink()) {
          const url = window.location.href;
          await show(await documentForLink(), url);
          return;
        }
        const last = getLastOpen();
        if (last && (await isFree(last))) {
          await show(last);
        } else {
          showHome();
        }
      });
    }
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("hashchange", onHashChange, true);
    };
  }, []);

  switch (view.kind) {
    case "home":
      return <Home notice={view.notice} onOpen={(id) => openRef.current(id)} />;
    case "document":
      return <ExcalidrawApp key={view.id} />;
    case "plain":
      return <ExcalidrawApp />;
    default:
      return null;
  }
};

export const Root = () =>
  window.location.pathname === APP_ROUTES.excalidrawPlusExport ? (
    <ExcalidrawApp />
  ) : (
    <Documents />
  );
