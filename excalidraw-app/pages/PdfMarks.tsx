/** What was searched for, marked on a page. */
import { useEffect, useState } from "react";

import { useAtomValue } from "../app-jotai";

import { pdfHits } from "./pdfText";
import { pdfSearchAtom } from "./search";

import type { Page, Rect } from "./layout";
import type { PdfBackground } from "./pdfFiles";

export const PdfMarks = ({ page }: { page: Page }) => {
  const { query, current } = useAtomValue(pdfSearchAtom);
  const [hits, setHits] = useState<Rect[][]>([]);
  const { width } = page;
  const background = JSON.stringify(page.background);

  useEffect(() => {
    setHits([]);
    if (!query) {
      return;
    }
    let wanted = true;
    pdfHits(JSON.parse(background) as PdfBackground, width, query).then(
      (hits) => wanted && setHits(hits),
      () => {},
    );
    return () => {
      wanted = false;
    };
  }, [background, width, query]);

  return (
    <>
      {hits.flatMap((parts, nth) =>
        parts.map((part, i) => (
          <i
            key={`${nth}/${i}`}
            className={
              current?.page === page.id && current.nth === nth
                ? "mms-page__hit is-current"
                : "mms-page__hit"
            }
            style={{
              left: part.x,
              top: part.y,
              width: part.width,
              height: part.height,
            }}
          />
        )),
      )}
    </>
  );
};
