/** What the editor shows of documents: the way back to all of them. */
import { Region, useEditorInterface } from "@excalidraw/excalidraw";
import { MainMenu } from "@excalidraw/excalidraw/index";
import { useEffect, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAtomValue } from "../app-jotai";

import { homeIcon } from "./icons";
import { documentMessages } from "./messages";
import { goHomeAtom } from "./navigation";
import {
  getActiveDocument,
  renameActive,
  saveChanges,
  usesDocuments,
} from "./session";

import "./bar.scss";

/** The note's name, to read and to change. */
const Title = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const m = documentMessages();
  const [title, setTitle] = useState(() => getActiveDocument()?.title ?? "");
  const save = () => {
    const name = title.trim();
    const before = getActiveDocument()?.title ?? "";
    if (!name || name === before) {
      setTitle(before);
      return;
    }
    setTitle(name);
    renameActive(name).then(
      // files that are saved get this name
      () => api.updateScene({ appState: { name } }),
      (error) => {
        console.error(error);
        setTitle(before);
      },
    );
  };
  return (
    <input
      type="text"
      className="mms-title"
      aria-label={m.rename}
      title={m.rename}
      value={title}
      size={Math.min(24, Math.max(6, title.length))}
      onChange={(event) => setTitle(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        }
      }}
    />
  );
};

const BarOf = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const m = documentMessages();
  const { go } = useAtomValue(goHomeAtom);
  const phone = useEditorInterface().formFactor === "phone";

  useEffect(() => {
    let told = false;
    return saveChanges(api, (error) => {
      if (error && !told) {
        api.setToast({
          message: m.saveProblem,
          closable: true,
          duration: Infinity,
        });
      } else if (!error && told) {
        api.setToast(null);
      }
      told = !!error;
    });
  }, [api, m]);

  return (
    <Region area="top-left">
      {!phone && (
        <Region.Item order={30}>
          <Title api={api} />
        </Region.Item>
      )}
      <Region.Item order={-20}>
        <button
          type="button"
          className="mms-home-button"
          title={m.home}
          aria-label={m.home}
          onClick={go}
        >
          {homeIcon}
        </button>
      </Region.Item>
    </Region>
  );
};

export const DocumentBar = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => (excalidrawAPI && usesDocuments() ? <BarOf api={excalidrawAPI} /> : null);

export const DocumentMenuItem = () => {
  const { go } = useAtomValue(goHomeAtom);
  return usesDocuments() ? (
    <MainMenu.Item icon={homeIcon} onSelect={go}>
      {documentMessages().home}
    </MainMenu.Item>
  ) : null;
};
