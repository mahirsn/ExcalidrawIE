import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import clsx from "clsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useClearPaper } from "../ink/clearPaper";

import { usePageMessages } from "./messages";
import { holdPdfFiles } from "./pdfFiles";
import { PdfMarks } from "./PdfMarks";
import { PdfView } from "./pdfView";
import { isTemplate, templatePath } from "./templates";

import type { Page } from "./layout";
import type { Paper } from "./state";

const PdfPage = ({ view, page }: { view: PdfView; page: Page }) => {
  const ref = useRef<HTMLDivElement>(null);
  const key = JSON.stringify([page.background, page.x, page.y, page.width]);
  const pageRef = useRef(page);
  pageRef.current = page;
  useLayoutEffect(() => view.show(ref.current!, pageRef.current), [view, key]);
  return <div ref={ref} className="mms-page__pdf" />;
};

const PaperLines = ({
  paper,
  width,
  height,
}: {
  paper: Paper;
  width: number;
  height: number;
}) =>
  isTemplate(paper) ? (
    <svg className="mms-page__template" viewBox={`0 0 ${width} ${height}`}>
      <path d={templatePath(paper, width, height)} />
    </svg>
  ) : null;

/** The first and last page to have in the document: a screen more each way. */
const rangeOf = (api: ExcalidrawImperativeAPI, pages: readonly Page[]) => {
  const { scrollY, zoom, height } = api.getAppState();
  const screen = height / zoom.value;
  const top = -scrollY - screen;
  const bottom = -scrollY + 2 * screen;
  let first = pages.findIndex((page) => page.y + page.height >= top);
  if (first < 0) {
    first = pages.length - 1;
  }
  let last = first;
  while (last + 1 < pages.length && pages[last + 1].y <= bottom) {
    last++;
  }
  return [first, last] as const;
};

/** The sheets of paper, below the canvas (see pages.scss). */
export const PageLayer = ({
  api,
  pages,
  paper,
  free = false,
}: {
  api: ExcalidrawImperativeAPI;
  pages: readonly Page[];
  paper: Paper;
  /** on the infinite canvas, not a stack of paper */
  free?: boolean;
}) => {
  const m = usePageMessages();
  useClearPaper();
  const { container } = useExcalidrawContainer();
  const sheetsRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const [range, setRange] = useState(() => rangeOf(api, pages));
  const [view, setView] = useState<PdfView | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const hasPdf = pages.some((page) => page.background.kind === "pdf");
  useEffect(() => {
    if (!hasPdf) {
      return;
    }
    const release = holdPdfFiles();
    const next = new PdfView(api, m.missing);
    setView(next);
    if (import.meta.env.VITE_APP_E2E) {
      (window as any).mmsPdfView = next;
    }
    return () => {
      setView(null);
      next.close();
      release();
    };
  }, [api, hasPdf, m]);

  // moved by hand: scrolling must not render anything but new pages
  useLayoutEffect(() => {
    let frame = 0;
    const move = () => {
      frame = 0;
      const { scrollX, scrollY, zoom } = api.getAppState();
      if (sheetsRef.current) {
        sheetsRef.current.style.transform = `scale(${zoom.value}) translate(${scrollX}px, ${scrollY}px)`;
      }
      const next = rangeOf(api, pagesRef.current);
      setRange((before) =>
        before[0] === next[0] && before[1] === next[1] ? before : next,
      );
      viewRef.current?.moved();
    };
    move();
    // the editor draws in the next frame, and the paper goes with the ink
    const unsubscribe = api.onScrollChange(() => {
      frame ||= requestAnimationFrame(move);
    });
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  }, [api, container, pages]);

  return (
    container &&
    createPortal(
      <div
        className={clsx("mms-pages", { "is-free": free })}
        aria-hidden="true"
      >
        <div className="mms-pages__clip">
          <div ref={sheetsRef} className="mms-pages__sheets">
            {pages.slice(range[0], range[1] + 1).map((page, i) => (
              <div
                key={page.id ?? page.y}
                data-page={range[0] + i}
                className={`mms-page is-${
                  page.background.kind === "paper"
                    ? page.background.paper ?? paper
                    : "plain"
                }`}
                style={{
                  left: page.x,
                  top: page.y,
                  width: page.width,
                  height: page.height,
                }}
              >
                {page.background.kind === "paper" && (
                  <PaperLines
                    paper={page.background.paper ?? paper}
                    width={page.width}
                    height={page.height}
                  />
                )}
                {page.background.kind === "pdf" && view && (
                  <>
                    <PdfPage view={view} page={page} />
                    <PdfMarks page={page} />
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>,
      container,
    )
  );
};
