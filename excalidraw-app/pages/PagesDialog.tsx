import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { FilledButton } from "@excalidraw/excalidraw/components/FilledButton";
import { RadioGroup } from "@excalidraw/excalidraw/components/RadioGroup";
import { useRef, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { usePageMessages } from "./messages";
import { isPdfPage } from "./record";
import { PaperPicker } from "./PaperPicker";

import type { Layout } from "./layout";
import type { PageSettings } from "./state";

export const PagesDialog = ({
  api,
  settings,
  getLayout,
  onChange,
  onOpened,
  onClose,
}: {
  api: ExcalidrawImperativeAPI;
  settings: PageSettings;
  getLayout: () => Layout;
  onChange: (change: Partial<PageSettings>) => void;
  /** a PDF is on the canvas, from this height on */
  onOpened: (y: number) => void;
  onClose: () => void;
}) => {
  const m = usePageMessages();
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (job: () => Promise<void>, failed: string) => {
    setError(null);
    try {
      await job();
    } catch (reason: any) {
      console.error(reason);
      setError(reason?.name === "PasswordException" ? m.password : failed);
    } finally {
      setProgress(null);
    }
  };

  const open = (file: File) =>
    run(async () => {
      setProgress(m.opening(1, 1));
      const { importPdf } = await import("./pdfImport");
      onOpened(
        await importPdf(api, file, getLayout(), (page, count) =>
          setProgress(m.opening(page, count)),
        ),
      );
    }, m.openFailed);

  const save = () =>
    run(async () => {
      const layout = getLayout();
      if (!layout.used) {
        setError(m.nothing);
        return;
      }
      const { exportPdf } = await import("./pdfExport");
      const pdf = await exportPdf(api, layout, settings.paper, (page, count) =>
        setProgress(m.saving(page, count)),
      );
      const link = document.createElement("a");
      link.href = URL.createObjectURL(pdf);
      link.download = `${api.getName()}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      onClose();
    }, m.saveFailed);

  const removePdf = () => {
    api.updateScene({
      elements: api
        .getSceneElementsIncludingDeleted()
        .map((element) =>
          isPdfPage(element)
            ? newElementWith(element, { isDeleted: true })
            : element,
        ),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    onClose();
  };

  return (
    <Dialog
      title={m.title}
      size="small"
      className="mms-pages-dialog"
      onCloseRequest={() => progress === null && onClose()}
    >
      <h3>{m.view}</h3>
      <RadioGroup<boolean>
        name="mms-pages-view"
        value={settings.enabled}
        onChange={(enabled) => onChange({ enabled })}
        choices={[
          { value: false, label: m.canvas },
          { value: true, label: m.pages },
        ]}
      />
      {settings.enabled && (
        <>
          <h3>{m.scrolling}</h3>
          <RadioGroup<boolean>
            name="mms-pages-turning"
            value={!!settings.turning}
            onChange={(turning) => onChange({ turning })}
            choices={[
              { value: false, label: m.down },
              { value: true, label: m.sideways },
            ]}
          />
          <h3>{m.paper}</h3>
          <PaperPicker
            messages={m}
            value={settings.paper}
            onChange={(paper) => onChange({ paper })}
          />
        </>
      )}
      <h3>PDF</h3>
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) {
            void open(file);
          }
        }}
      />
      <div className="mms-pages-dialog__buttons">
        <FilledButton
          label={m.open}
          disabled={progress !== null}
          onClick={() => fileRef.current?.click()}
        />
        <FilledButton
          label={m.save}
          variant="outlined"
          disabled={progress !== null}
          onClick={() => void save()}
        />
        {api.getSceneElements().some(isPdfPage) && (
          <FilledButton
            label={m.remove}
            variant="outlined"
            color="danger"
            disabled={progress !== null}
            onClick={removePdf}
          />
        )}
      </div>
      {progress && <p role="status">{progress}</p>}
      {error && (
        <p className="mms-pages-dialog__error" role="alert">
          {error}
        </p>
      )}
      <p>{m.note}</p>
    </Dialog>
  );
};
