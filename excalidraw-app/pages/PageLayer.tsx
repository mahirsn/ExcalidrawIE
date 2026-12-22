import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type { Layout } from "./layout";
import type { Paper } from "./state";

/** The sheets of paper, below the canvas (see pages.scss). */
export const PageLayer = ({
  api,
  layout,
  paper,
}: {
  api: ExcalidrawImperativeAPI;
  layout: Layout;
  paper: Paper;
}) => {
  const { container } = useExcalidrawContainer();
  const sheetsRef = useRef<HTMLDivElement>(null);

  // moved by hand: scrolling must not render anything
  useLayoutEffect(() => {
    let frame = 0;
    const move = () => {
      frame = 0;
      const { scrollX, scrollY, zoom } = api.getAppState();
      if (sheetsRef.current) {
        sheetsRef.current.style.transform = `scale(${zoom.value}) translate(${scrollX}px, ${scrollY}px)`;
      }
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
  }, [api, container]);

  return (
    container &&
    createPortal(
      <div className="mms-pages" aria-hidden="true">
        <div ref={sheetsRef} className="mms-pages__sheets">
          {layout.pages.map((page) => (
            <div
              key={page.y}
              className={`mms-page is-${page.pdf ? "plain" : paper}`}
              style={{
                left: page.x,
                top: page.y,
                width: page.width,
                height: page.height,
              }}
            />
          ))}
        </div>
      </div>,
      container,
    )
  );
};
