/** The templates of one's own: to add their pages, name and remove them. */
import { CloseIcon, PlusIcon } from "@excalidraw/excalidraw/components/icons";
import { useCallback, useEffect, useRef, useState } from "react";

import { usePageMessages } from "./messages";
import {
  addTemplate,
  listTemplates,
  removeTemplate,
  renameTemplate,
} from "./ownTemplates";

import "./ownTemplates.scss";

import type { OwnTemplate } from "./ownTemplates";

const Preview = ({ blob }: { blob: Blob }) => {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return <img src={url} alt="" />;
};

export const OwnTemplates = ({
  busy,
  run,
  onUse,
}: {
  busy: boolean;
  /** says what went wrong */
  run: (job: () => Promise<void>, failed: string) => Promise<void>;
  onUse: (template: OwnTemplate) => void;
}) => {
  const m = usePageMessages();
  const fileRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [templates, setTemplates] = useState<OwnTemplate[]>([]);
  const refresh = useCallback(async () => {
    setTemplates(await listTemplates());
  }, []);
  useEffect(() => {
    refresh().catch(console.error);
  }, [refresh]);

  return (
    <>
      <h3>{m.ownTemplates}</h3>
      <div className="mms-own-templates">
        {templates.map((template) => {
          const { id, name, heights, preview } = template;
          return (
            <div key={id} data-template={name}>
              <button
                type="button"
                className="mms-own-templates__use"
                disabled={busy}
                title={m.useTemplate(name)}
                aria-label={m.useTemplate(name)}
                onClick={() => onUse(template)}
              >
                <Preview blob={preview} />
                {heights.length > 1 && <span>{heights.length}</span>}
              </button>
              <button
                type="button"
                className="mms-own-templates__remove"
                disabled={busy}
                title={m.removeTemplate(name)}
                aria-label={m.removeTemplate(name)}
                onClick={() => {
                  if (window.confirm(m.sureTemplate(name))) {
                    void run(async () => {
                      await removeTemplate(id);
                      // its button goes, and the window needs the focus
                      addRef.current?.focus();
                      await refresh();
                    }, m.templateFailed);
                  }
                }}
              >
                {CloseIcon}
              </button>
              <input
                defaultValue={name}
                maxLength={120}
                aria-label={m.templateName}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
                onBlur={({ currentTarget }) => {
                  const next = currentTarget.value.trim();
                  if (!next) {
                    currentTarget.value = name;
                  } else if (next !== name) {
                    void run(async () => {
                      await renameTemplate(id, next);
                      await refresh();
                    }, m.templateFailed);
                  }
                }}
              />
            </div>
          );
        })}
        <button
          ref={addRef}
          type="button"
          className="mms-own-templates__add"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          {PlusIcon}
          {m.addTemplate}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf"
          data-add-template
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) {
              void run(async () => {
                await addTemplate(file);
                await refresh();
              }, m.openFailed);
            }
          }}
        />
      </div>
    </>
  );
};
