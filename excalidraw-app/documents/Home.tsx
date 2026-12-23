/** All documents: the start of the app. */
import {
  CloseIcon,
  DotsHorizontalIcon,
  PlusIcon,
  searchIcon,
  TrashIcon,
} from "@excalidraw/excalidraw/components/icons";
import clsx from "clsx";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { getPreferredLanguage } from "../app-language/language-detector";
import { useHandleAppTheme } from "../useHandleAppTheme";
import {
  isNativeApp,
  loadWritingSettings,
  saveWritingSettings,
} from "../native";
import { pageMessages } from "../pages/messages";
import { PaperPicker } from "../pages/PaperPicker";
import { PAPERS } from "../pages/state";

import { AskName, AskSure, Sheet } from "./Ask";
import { arrangeList } from "./arrangeList";
import {
  BACKUP_EXTENSION,
  makeBackup,
  restoreBackup,
  RestoreStopped,
} from "./backup";
import { removeUnusedFiles } from "./files";
import {
  canvasIcon,
  clockIcon,
  folderIcon,
  listIcon,
  pagedIcon,
  pdfIcon,
  starFilledIcon,
  starIcon,
  tilesIcon,
} from "./icons";
import { documentMessages } from "./messages";
import { createMeta, DOCUMENT_TYPES, newDocumentId } from "./model";
import { documentStore } from "./store";

import "./home.scss";

import type { Sort } from "./arrangeList";
import type { DocumentMeta, DocumentType, Folder } from "./model";
import type { Paper } from "../pages/state";

const TYPE_ICONS = { canvas: canvasIcon, paged: pagedIcon, pdf: pdfIcon };

type Section = "notes" | "recent" | "favorites" | "trash";

type Settings = {
  sort: Sort;
  list: boolean;
  /** favourites stay on top */
  pinned: boolean;
  /** in groups of days */
  grouped: boolean;
  hideNote: boolean;
  /** of the next note with pages: the one chosen last */
  paper: Paper;
};
const SETTINGS_KEY = "mms-home";
const loadSettings = (): Settings => {
  const defaults: Settings = {
    sort: "updated",
    list: false,
    pinned: false,
    grouped: false,
    hideNote: false,
    paper: "plain",
  };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    return {
      ...defaults,
      ...saved,
      paper: PAPERS.includes(saved.paper) ? saved.paper : defaults.paper,
    };
  } catch {
    return defaults;
  }
};

const download = (blob: Blob, name: string) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
};

/** Here, not in Greenwich. Swedes write it like ISO. */
const day = () => new Date().toLocaleDateString("sv");

type Asking =
  | { kind: "create" }
  | { kind: "tools" }
  | { kind: "sort" }
  | { kind: "document"; meta: DocumentMeta }
  | { kind: "folder"; folder: Folder }
  | { kind: "move"; ids: string[] }
  | {
      kind: "name";
      title: string;
      initial?: string;
      onName: (name: string) => Promise<unknown>;
    }
  | { kind: "sure"; text: string; ok: string; onSure: () => Promise<unknown> };

const Row = ({
  icon,
  onClick,
  danger,
  checked,
  children,
}: {
  icon?: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  checked?: boolean;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    className={clsx("mms-row", { "is-danger": danger, "is-on": checked })}
    aria-pressed={checked}
    onClick={onClick}
  >
    {icon}
    <span>{children}</span>
  </button>
);

export const Home = ({
  notice,
  onOpen,
}: {
  notice: string | null;
  onOpen: (id: string) => void;
}) => {
  const m = documentMessages();
  const { editorTheme } = useHandleAppTheme();
  const [documents, setDocuments] = useState<DocumentMeta[] | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [pictures, setPictures] = useState<Map<string, string>>(new Map());
  const [settings, setSettings] = useState(loadSettings);
  const [section, setSection] = useState<Section>("notes");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [type, setType] = useState<DocumentType | null>(null);
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [message, setMessage] = useState(notice);
  const [writing, setWritingSettings] = useState(loadWritingSettings);
  const pdfRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);

  const change = (next: Partial<Settings>) => {
    const all = { ...settings, ...next };
    setSettings(all);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(all));
    } catch {
      // for this time only, then
    }
  };

  const refresh = useCallback(async () => {
    const [metas, all, blobs] = await Promise.all([
      documentStore.list(),
      documentStore.listFolders(),
      documentStore.loadThumbnails(),
    ]);
    setDocuments(metas);
    setFolders(all);
    setPictures((before) => {
      before.forEach((url) => URL.revokeObjectURL(url));
      return new Map(
        [...blobs].map(([id, blob]) => [id, URL.createObjectURL(blob)]),
      );
    });
  }, []);

  useEffect(() => {
    const load = () => void refresh().catch((error) => console.error(error));
    load();
    window.addEventListener("mms-documents-changed", load);
    window.addEventListener("focus", load);
    const later = setTimeout(
      () => void removeUnusedFiles().catch((error) => console.error(error)),
      5000,
    );
    return () => {
      window.removeEventListener("mms-documents-changed", load);
      window.removeEventListener("focus", load);
      clearTimeout(later);
    };
  }, [refresh]);

  /** Does it, shows the result, and tells when it fails. */
  const act = async (job: () => Promise<unknown>, failed = m.failed) => {
    setAsking(null);
    setMessage(null);
    try {
      await job();
    } catch (error) {
      console.error(error);
      setMessage(failed);
    }
    await refresh();
  };

  const make = (kind: DocumentType, file?: File) =>
    act(async () => {
      void navigator.storage?.persist?.().catch(() => false);
      const id = newDocumentId();
      const asset = file && { id: newDocumentId(), blob: file };
      await documentStore.create(
        createMeta({
          id,
          type: kind,
          title: file
            ? file.name.replace(/\.pdf$/i, "").slice(0, 120) || m.pdf
            : m.untitled(m[kind]),
          folderId: section === "notes" ? folderId : null,
          pages:
            kind === "canvas"
              ? null
              : {
                  enabled: true,
                  paper: kind === "paged" ? settings.paper : "plain",
                  origin: { x: 0, y: 0 },
                },
          pdf: asset ? { assetId: asset.id, opened: false } : null,
        }),
        { id, elements: [], view: null },
        asset && [asset],
      );
      onOpen(id);
    });

  const duplicate = async (
    meta: DocumentMeta,
    title: string,
    load: (id: string) => ReturnType<typeof documentStore.loadScene>,
  ) => {
    const scene = await load(meta.id);
    if (!scene) {
      return false;
    }
    const id = newDocumentId();
    const now = Date.now();
    await documentStore.create(
      createMeta({
        ...meta,
        id,
        title,
        room: null,
        favorite: false,
        rev: 1,
        createdAt: now,
        updatedAt: now,
      }),
      { ...scene, id },
    );
    const picture = (await documentStore.loadThumbnails()).get(meta.id);
    if (picture) {
      await documentStore.saveThumbnail(id, picture);
    }
    return true;
  };

  const update = (ids: string[], props: Partial<DocumentMeta>) =>
    act(() => documentStore.update(ids, () => props));

  const remove = (ids: string[]) =>
    setAsking({
      kind: "sure",
      text: m.removeSure(ids.length),
      ok: m.remove,
      onSure: () => documentStore.remove(ids),
    });

  const backup = (ids: string[], name: string, templates = false) =>
    act(async () => {
      const file = await makeBackup(
        ids,
        (done, count) => setMessage(m.backingUp(done, count)),
        { templates },
      );
      setMessage(null);
      download(file, `${name}${BACKUP_EXTENSION}`);
    });

  const groups = useMemo(() => {
    const words = query.trim().toLocaleLowerCase();
    const found = (documents ?? []).filter((meta) => {
      if (!!meta.trashedAt !== (section === "trash")) {
        return false;
      }
      if (type && meta.type !== type) {
        return false;
      }
      if (words) {
        return `${meta.title}\n${meta.text}`
          .toLocaleLowerCase()
          .includes(words);
      }
      return section === "notes"
        ? meta.folderId === folderId
        : section === "favorites"
        ? meta.favorite
        : true;
    });
    const by = section === "recent" ? "opened" : settings.sort;
    return arrangeList(found, by, {
      pinned: settings.pinned && section === "notes",
      grouped: settings.grouped,
    });
  }, [documents, query, type, section, folderId, settings]);
  const shown = groups.flatMap(({ items }) => items);

  const folder = folders.find(({ id }) => id === folderId) ?? null;
  const showsFolders = section === "notes" && !query.trim() && !type;
  const inside = showsFolders
    ? folders
        .filter((other) => other.parentId === folderId)
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { numeric: true }),
        )
    : [];
  const path: Folder[] = [];
  for (
    let at = folder;
    at && !path.includes(at);
    at = folders.find(({ id }) => id === at!.parentId) ?? null
  ) {
    path.unshift(at);
  }
  /** all of them, each below what it is in */
  const tree: { folder: Folder; depth: number }[] = [];
  const grow = (parentId: string | null, depth: number) => {
    for (const child of folders
      .filter((other) => other.parentId === parentId)
      .sort((a, b) => a.name.localeCompare(b.name))) {
      if (depth < 20) {
        tree.push({ folder: child, depth });
        grow(child.id, depth + 1);
      }
    }
  };
  grow(null, 0);

  const go = (to: Section, into: string | null = null) => {
    setSection(to);
    setFolderId(into);
    setSelection(null);
    setQuery("");
  };
  const toggle = (id: string) => {
    const next = new Set(selection ?? []);
    if (!next.delete(id)) {
      next.add(id);
    }
    setSelection(next);
  };

  const askFolder = () =>
    setAsking({
      kind: "name",
      title: m.folderName,
      onName: (name) =>
        documentStore.putFolder({
          id: newDocumentId(),
          name,
          parentId: section === "notes" ? folderId : null,
          createdAt: Date.now(),
        }),
    });

  const chosen = [...(selection ?? [])].filter((id) =>
    documents?.some((meta) => meta.id === id),
  );
  const month = (time: number) =>
    new Date(time).toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  const date = (time: number) =>
    new Date(time).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      ...(new Date(time).getFullYear() !== new Date().getFullYear() && {
        year: "numeric",
      }),
    });

  const sections: [Section, string, React.ReactNode][] = [
    ["notes", m.notes, tilesIcon],
    ["recent", m.recent, clockIcon],
    ["favorites", m.favorites, starIcon],
    ["trash", m.trash, TrashIcon],
  ];

  return (
    <div
      className={clsx("excalidraw mms-home", {
        "theme--dark": editorTheme === "dark",
      })}
    >
      <nav className="mms-home__nav">
        <h1>mmscalidraw</h1>
        {sections.map(([id, name, icon]) => (
          <button
            key={id}
            type="button"
            data-section={id}
            className={clsx({ "is-on": section === id && !folderId })}
            aria-current={section === id && !folderId}
            onClick={() => go(id)}
          >
            {icon}
            <span>{name}</span>
          </button>
        ))}
        <div className="mms-home__tree">
          {tree.map(({ folder: item, depth }) => (
            <button
              key={item.id}
              type="button"
              className={clsx({ "is-on": folderId === item.id })}
              style={{ paddingInlineStart: `${0.75 + depth}rem` }}
              onClick={() => go("notes", item.id)}
            >
              {folderIcon}
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </nav>

      <main className="mms-home__main">
        <header className="mms-home__bar">
          {selection ? (
            <>
              <button
                type="button"
                className="mms-icon"
                title={m.done}
                aria-label={m.done}
                onClick={() => setSelection(null)}
              >
                {CloseIcon}
              </button>
              <strong>{m.selected(chosen.length)}</strong>
              <button
                type="button"
                className="mms-text"
                onClick={() =>
                  setSelection(new Set(shown.map((meta) => meta.id)))
                }
              >
                {m.selectAll}
              </button>
            </>
          ) : (
            <>
              <label className="mms-home__search">
                {searchIcon}
                <input
                  type="search"
                  value={query}
                  placeholder={m.search}
                  aria-label={m.search}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="mms-icon"
                title={settings.list ? m.asGrid : m.asList}
                aria-label={settings.list ? m.asGrid : m.asList}
                onClick={() => change({ list: !settings.list })}
              >
                {settings.list ? tilesIcon : listIcon}
              </button>
              <button
                type="button"
                className="mms-icon"
                data-tools
                title={m.more}
                aria-label={m.more}
                onClick={() => setAsking({ kind: "tools" })}
              >
                {DotsHorizontalIcon}
              </button>
              <button
                type="button"
                className="mms-home__new"
                data-create
                onClick={() => setAsking({ kind: "create" })}
              >
                {PlusIcon}
                <span>{m.create}</span>
              </button>
            </>
          )}
        </header>

        {message && (
          <p className="mms-home__message" role="status">
            <span>{message}</span>
            <button
              type="button"
              className="mms-icon"
              aria-label={m.ok}
              onClick={() => setMessage(null)}
            >
              {CloseIcon}
            </button>
          </p>
        )}

        <div className="mms-home__path">
          {folder ? (
            <>
              <button type="button" onClick={() => go("notes")}>
                {m.notes}
              </button>
              {path.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go("notes", item.id)}
                >
                  {item.name}
                </button>
              ))}
            </>
          ) : (
            <h2>{sections.find(([id]) => id === section)![1]}</h2>
          )}
          <span className="mms-home__filters">
            {section === "trash" && shown.length > 0 && (
              <button
                type="button"
                onClick={() => remove(shown.map((meta) => meta.id))}
              >
                {m.emptyTrash}
              </button>
            )}
            <button type="button" onClick={() => setAsking({ kind: "sort" })}>
              {type
                ? m[type]
                : section === "recent"
                ? m.byOpened
                : {
                    updated: m.byUpdated,
                    opened: m.byOpened,
                    created: m.byCreated,
                    title: m.byTitle,
                  }[settings.sort]}
            </button>
          </span>
        </div>

        <ul className={clsx("mms-home__items", { "is-list": settings.list })}>
          {inside.map((item) => (
            <li key={item.id} className="mms-card is-folder">
              <button
                type="button"
                className="mms-card__open"
                onClick={() => go("notes", item.id)}
              >
                <span className="mms-card__picture">{folderIcon}</span>
                <span className="mms-card__name">{item.name}</span>
                <small>
                  {
                    documents?.filter(
                      (meta) => meta.folderId === item.id && !meta.trashedAt,
                    ).length
                  }
                </small>
              </button>
              <button
                type="button"
                className="mms-icon mms-card__more"
                title={m.more}
                aria-label={`${m.more}: ${item.name}`}
                onClick={() => setAsking({ kind: "folder", folder: item })}
              >
                {DotsHorizontalIcon}
              </button>
            </li>
          ))}
          {groups.map(({ of, items }) => (
            <Fragment key={of}>
              {of !== null && (
                <li className="mms-home__group">
                  {typeof of === "number" ? month(of) : m[of]}
                </li>
              )}
              {items.map((meta) => (
                <li
                  key={meta.id}
                  data-document={meta.id}
                  className={clsx("mms-card", {
                    "is-selected": selection?.has(meta.id),
                  })}
                >
                  <button
                    type="button"
                    className="mms-card__open"
                    aria-pressed={
                      selection ? selection.has(meta.id) : undefined
                    }
                    onContextMenu={(event) => {
                      event.preventDefault();
                      toggle(meta.id);
                    }}
                    onClick={() => {
                      if (selection) {
                        toggle(meta.id);
                      } else if (meta.trashedAt) {
                        setAsking({ kind: "document", meta });
                      } else {
                        onOpen(meta.id);
                      }
                    }}
                  >
                    <span className="mms-card__picture">
                      {pictures.has(meta.id) ? (
                        <img
                          src={pictures.get(meta.id)}
                          alt=""
                          draggable={false}
                        />
                      ) : (
                        TYPE_ICONS[meta.type]
                      )}
                    </span>
                    <span className="mms-card__name">
                      {meta.favorite && starFilledIcon}
                      {meta.title}
                    </span>
                    <small>
                      {TYPE_ICONS[meta.type]}
                      {date(meta.updatedAt)}
                    </small>
                  </button>
                  {!selection && (
                    <button
                      type="button"
                      className="mms-icon mms-card__more"
                      title={m.more}
                      aria-label={`${m.more}: ${meta.title}`}
                      onClick={() => setAsking({ kind: "document", meta })}
                    >
                      {DotsHorizontalIcon}
                    </button>
                  )}{" "}
                </li>
              ))}
            </Fragment>
          ))}{" "}
        </ul>

        {documents && !shown.length && !inside.length && (
          <div className="mms-home__empty">
            <strong>
              {!documents.length
                ? m.empty
                : query || type
                ? m.notFound
                : m.emptyHere}
            </strong>
            {!documents.length && <p>{m.emptyHint}</p>}
          </div>
        )}
        {!!documents?.length && !settings.hideNote && (
          <p className="mms-home__message is-quiet">
            <span>{m.local}</span>
            <button
              type="button"
              className="mms-icon"
              aria-label={m.ok}
              onClick={() => change({ hideNote: true })}
            >
              {CloseIcon}
            </button>
          </p>
        )}
      </main>

      {selection && chosen.length > 0 && (
        <div className="mms-home__actions">
          {section === "trash" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelection(null);
                  void update(chosen, { trashedAt: null });
                }}
              >
                {m.restore}
              </button>
              <button type="button" onClick={() => remove(chosen)}>
                {m.remove}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setAsking({ kind: "move", ids: chosen })}
              >
                {m.move}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelection(null);
                  void update(chosen, { favorite: true });
                }}
              >
                {m.favorite}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelection(null);
                  void backup(chosen, `mmscalidraw-${day()}`);
                }}
              >
                {m.backup}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelection(null);
                  void update(chosen, { trashedAt: Date.now() });
                }}
              >
                {m.putInTrash}
              </button>
            </>
          )}
        </div>
      )}

      <input
        ref={pdfRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = "";
          if (file) {
            void make("pdf", file);
          }
        }}
      />
      <input
        ref={backupRef}
        type="file"
        hidden
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = "";
          if (file) {
            void act(async () => {
              try {
                const { restored, same, templates } = await restoreBackup(
                  file,
                  m.fromBackup,
                );
                setMessage(m.restored(restored, same, templates));
              } catch (error) {
                if (!(error instanceof RestoreStopped)) {
                  throw error;
                }
                console.error(error);
                setMessage(m.restoreStopped(error.restored));
              }
            }, m.restoreFailed);
          }
        }}
      />

      {asking?.kind === "create" && (
        <Sheet title={m.createTitle} onClose={() => setAsking(null)}>
          <div className="mms-kinds">
            {DOCUMENT_TYPES.map((kind) => (
              <button
                key={kind}
                type="button"
                data-new={kind}
                onClick={() =>
                  kind === "pdf" ? pdfRef.current?.click() : void make(kind)
                }
              >
                {TYPE_ICONS[kind]}
                <strong>{m[kind]}</strong>
                <small>
                  {
                    {
                      canvas: m.canvasHint,
                      paged: m.pagedHint,
                      pdf: m.pdfHint,
                    }[kind]
                  }
                </small>
              </button>
            ))}
          </div>
          <h4>{`${m.paged}: ${m.paper.toLocaleLowerCase()}`}</h4>
          <PaperPicker
            messages={pageMessages(getPreferredLanguage())}
            value={settings.paper}
            onChange={(paper) => change({ paper })}
          />
          <Row icon={folderIcon} onClick={askFolder}>
            {m.newFolder}
          </Row>
        </Sheet>
      )}

      {asking?.kind === "tools" && (
        <Sheet onClose={() => setAsking(null)}>
          <Row
            onClick={() => {
              setAsking(null);
              setSelection(new Set());
            }}
          >
            {m.select}
          </Row>
          <Row onClick={askFolder}>{m.newFolder}</Row>
          {!!documents?.length && (
            <Row
              onClick={() =>
                void backup(
                  documents.map((meta) => meta.id),
                  `mmscalidraw-${day()}`,
                  true,
                )
              }
            >
              {m.backupAll}
            </Row>
          )}
          <Row
            onClick={() => {
              setAsking(null);
              backupRef.current?.click();
            }}
          >
            {m.restoreBackup}
          </Row>
          {isNativeApp() &&
            (["hideBar", "holdBack"] as const).map((key) => (
              <Row
                key={key}
                checked={writing[key]}
                onClick={() => {
                  const next = { ...writing, [key]: !writing[key] };
                  setWritingSettings(next);
                  saveWritingSettings(next);
                }}
              >
                {m[key]}
              </Row>
            ))}
        </Sheet>
      )}

      {asking?.kind === "sort" && (
        <Sheet title={m.sort} onClose={() => setAsking(null)}>
          {(
            [
              ["updated", m.byUpdated],
              ["opened", m.byOpened],
              ["created", m.byCreated],
              ["title", m.byTitle],
            ] as const
          ).map(([sort, name]) => (
            <Row
              key={sort}
              checked={settings.sort === sort}
              onClick={() => {
                change({ sort });
                setAsking(null);
              }}
            >
              {name}{" "}
            </Row>
          ))}{" "}
          <hr />
          {(["pinned", "grouped"] as const).map((key) => (
            <Row
              key={key}
              checked={settings[key]}
              onClick={() => change({ [key]: !settings[key] })}
            >
              {m[key]}
            </Row>
          ))}
          <hr />{" "}
          {([null, ...DOCUMENT_TYPES] as const).map((kind) => (
            <Row
              key={kind ?? "all"}
              icon={kind ? TYPE_ICONS[kind] : undefined}
              checked={type === kind}
              onClick={() => {
                setType(kind);
                setAsking(null);
              }}
            >
              {kind ? m[kind] : m.allTypes}
            </Row>
          ))}
        </Sheet>
      )}

      {asking?.kind === "document" && (
        <Sheet title={asking.meta.title} onClose={() => setAsking(null)}>
          {asking.meta.trashedAt ? (
            <>
              <Row
                onClick={() =>
                  void update([asking.meta.id], { trashedAt: null })
                }
              >
                {m.restore}
              </Row>
              <Row danger onClick={() => remove([asking.meta.id])}>
                {m.remove}
              </Row>
            </>
          ) : (
            <>
              <Row onClick={() => onOpen(asking.meta.id)}>{m.open}</Row>
              <Row
                onClick={() =>
                  setAsking({
                    kind: "name",
                    title: m.noteName,
                    initial: asking.meta.title,
                    onName: (title) =>
                      documentStore.update([asking.meta.id], () => ({ title })),
                  })
                }
              >
                {m.rename}
              </Row>
              <Row
                onClick={() =>
                  void update([asking.meta.id], {
                    favorite: !asking.meta.favorite,
                  })
                }
              >
                {asking.meta.favorite ? m.unfavorite : m.favorite}
              </Row>
              <Row
                onClick={() =>
                  setAsking({ kind: "move", ids: [asking.meta.id] })
                }
              >
                {m.move}
              </Row>
              <Row
                onClick={() =>
                  void act(() =>
                    duplicate(asking.meta, m.copy(asking.meta.title), (id) =>
                      documentStore.loadScene(id),
                    ),
                  )
                }
              >
                {m.duplicate}
              </Row>
              <Row
                onClick={() =>
                  void act(async () => {
                    const made = await duplicate(
                      asking.meta,
                      m.before(asking.meta.title),
                      (id) => documentStore.loadSnapshot(id),
                    );
                    if (!made) {
                      setMessage(m.noPrevious);
                    }
                  })
                }
              >
                {m.previous}
              </Row>
              <Row
                onClick={() => void backup([asking.meta.id], asking.meta.title)}
              >
                {m.backup}
              </Row>
              <Row
                danger
                onClick={() =>
                  void update([asking.meta.id], { trashedAt: Date.now() })
                }
              >
                {m.putInTrash}
              </Row>
            </>
          )}
        </Sheet>
      )}

      {asking?.kind === "folder" && (
        <Sheet title={asking.folder.name} onClose={() => setAsking(null)}>
          <Row
            onClick={() =>
              setAsking({
                kind: "name",
                title: m.folderName,
                initial: asking.folder.name,
                onName: (name) =>
                  documentStore.putFolder({ ...asking.folder, name }),
              })
            }
          >
            {m.rename}
          </Row>
          <Row
            danger
            onClick={() =>
              setAsking({
                kind: "sure",
                text: m.removeFolderSure,
                ok: m.removeFolder,
                onSure: () => documentStore.removeFolder(asking.folder.id),
              })
            }
          >
            {m.removeFolder}
          </Row>
        </Sheet>
      )}

      {asking?.kind === "move" && (
        <Sheet title={m.move} onClose={() => setAsking(null)}>
          {[{ folder: null, depth: 0 }, ...tree].map(
            ({ folder: item, depth }) => (
              <Row
                key={item?.id ?? "none"}
                icon={
                  <i style={{ marginInlineStart: `${depth}rem` }}>
                    {folderIcon}
                  </i>
                }
                onClick={() => {
                  setSelection(null);
                  void update(asking.ids, { folderId: item?.id ?? null });
                }}
              >
                {item?.name ?? m.noFolder}
              </Row>
            ),
          )}
        </Sheet>
      )}

      {asking?.kind === "name" && (
        <AskName
          title={asking.title}
          initial={asking.initial}
          ok={m.ok}
          cancel={m.cancel}
          onDone={(name) =>
            name ? void act(() => asking.onName(name)) : setAsking(null)
          }
        />
      )}
      {asking?.kind === "sure" && (
        <AskSure
          text={asking.text}
          ok={asking.ok}
          cancel={m.cancel}
          onDone={(sure) => {
            setSelection(null);
            if (sure) {
              void act(asking.onSure);
            } else {
              setAsking(null);
            }
          }}
        />
      )}
    </div>
  );
};
