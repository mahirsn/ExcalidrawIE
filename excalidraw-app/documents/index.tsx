/** What the editor shows of documents: the way back to all of them. */
import { Region } from "@excalidraw/excalidraw";
import { MainMenu } from "@excalidraw/excalidraw/index";
import { useEffect } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAtomValue } from "../app-jotai";

import { homeIcon } from "./icons";
import { documentMessages } from "./messages";
import { goHomeAtom } from "./navigation";
import { saveChanges, usesDocuments } from "./session";

import "./bar.scss";

const BarOf = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const m = documentMessages();
  const { go } = useAtomValue(goHomeAtom);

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
