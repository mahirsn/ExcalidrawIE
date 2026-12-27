import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { FilledButton } from "@excalidraw/excalidraw/components/FilledButton";
import { RadioGroup } from "@excalidraw/excalidraw/components/RadioGroup";
import { useReducer, useRef, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAtomValue } from "../app-jotai";
import { canShare } from "../native";
import { useFocusBack } from "../overlay";

import { arrangePages } from "./arrange";
import { columnsOf, PAGE_WIDTH } from "./layout";
import { usePageMessages } from "./messages";
import { OwnTemplates } from "./OwnTemplates";
import { PaperPicker } from "./PaperPicker";
import { changePaper, isPdfPage } from "./record";
import { currentPageAtom } from "./state";

import type { Step } from "./arrange";
import type { Layout } from "./layout";
import type { OwnTemplate } from "./ownTemplates";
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
  useFocusBack();
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onlyThis, setOnlyThis] = useState(false);
  const [, changed] = useReducer((count: number) => count + 1, 0);
  const current = useAtomValue(currentPageAtom);
  const { pages } = getLayout();
  const page = settings.enabled ? pages[current] : undefined;
  // then none is chosen for all, and any can be
  const mixed = pages.some(
    ({ background }) =>
      background.kind === "paper" &&
      background.paper !== null &&
      background.paper !== settings.paper,
  );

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

  /** Its pages, all of them, after the one in view. */
  const addPages = ({ id, blob, heights }: OwnTemplate) =>
    run(async () => {
      setProgress(m.opening(1, heights.length));
      const { keepPdf } = await import("./pdfFiles");
      await keepPdf(id, blob);
      const { pages, used } = getLayout();
      const at = Math.min(current, pages.length - 1);
      const kept = pages.slice(0, Math.max(used, at + 1));
      const steps: Step[] = kept.map((_, page) => ({ page }));
      steps.splice(
        at + 1,
        0,
        ...heights.map((height, i) => ({
          blank: {
            width: PAGE_WIDTH,
            height,
            background: {
              kind: "pdf" as const,
              asset: id,
              number: i + 1,
              rotation: 0 as const,
            },
          },
        })),
      );
      const next = arrangePages(
        api.getSceneElementsIncludingDeleted(),
        { pages: kept },
        steps,
        columnsOf(pages, settings.columns),
      );
      api.updateScene({
        elements: next.elements,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      onOpened(next.pages[at + 1].y);
    }, m.openFailed);

  const save = (share = false) =>
    run(async () => {
      const layout = getLayout();
      if (!layout.used) {
        setError(m.nothing);
        return;
      }
      const { savePdf } = await import("./savePdf");
      await savePdf(
        api,
        layout,
        settings.paper,
        api.getName(),
        (page, count) => setProgress(m.saving(page, count)),
        share,
      );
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
          <RadioGroup<"down" | "turning" | "two">
            name="mms-pages-turning"
            value={
              settings.turning
                ? "turning"
                : settings.columns === 2
                ? "two"
                : "down"
            }
            onChange={(way) =>
              onChange({
                turning: way === "turning",
                columns: way === "two" ? 2 : 1,
              })
            }
            choices={[
              { value: "down", label: m.down },
              { value: "two", label: m.sideBySide },
              { value: "turning", label: m.sideways },
            ]}
          />
          <h3>{m.paper}</h3>
          {page?.background.kind === "paper" && (
            <RadioGroup<boolean>
              name="mms-pages-paper-for"
              value={onlyThis}
              onChange={setOnlyThis}
              choices={[
                { value: false, label: m.paperAll },
                { value: true, label: m.paperOne(current + 1) },
              ]}
            />
          )}
          <PaperPicker
            messages={m}
            value={
              onlyThis && page?.background.kind === "paper"
                ? page.background.paper ?? settings.paper
                : mixed
                ? null
                : settings.paper
            }
            onChange={(paper) => {
              if (onlyThis && page) {
                api.updateScene({
                  elements: changePaper(
                    api.getSceneElementsIncludingDeleted(),
                    page,
                    paper,
                  ),
                  captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                });
                changed();
                return;
              }
              api.updateScene({
                elements: changePaper(
                  api.getSceneElementsIncludingDeleted(),
                  null,
                  null,
                ),
                captureUpdate: CaptureUpdateAction.IMMEDIATELY,
              });
              onChange({ paper });
            }}
          />
          <OwnTemplates
            busy={progress !== null}
            run={run}
            onUse={(template) => void addPages(template)}
          />
        </>
      )}
      <h3>PDF</h3>
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        data-open-pdf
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
        {canShare("application/pdf") && (
          <FilledButton
            label={m.share}
            variant="outlined"
            disabled={progress !== null}
            onClick={() => void save(true)}
          />
        )}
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
    </Dialog>
  );
};
