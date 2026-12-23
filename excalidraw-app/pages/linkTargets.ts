/** The links of a PDF: to the web, and to other pages of the same file. */
import { safeUrl } from "../links/linkUrl";

import { getPdf } from "./pdfFiles";
import { viewportOf } from "./pdfText";

import type { Rect } from "./layout";
import type { PdfBackground } from "./pdfFiles";

type Goal = string | unknown[];
export type PdfLink = Rect & ({ url: string } | { goal: Goal });

const links = new Map<string, Promise<PdfLink[]>>();
/** pages whose links are kept */
const KEPT = 40;

const readLinks = async (
  { asset, number, rotation }: PdfBackground,
  width: number,
) => {
  const page = await (await getPdf(asset)).getPage(number);
  const viewport = viewportOf(page, rotation, width);
  const found: PdfLink[] = [];
  for (const { subtype, rect, url, dest } of await page.getAnnotations()) {
    if (subtype !== "Link" || !Array.isArray(rect)) {
      continue;
    }
    const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(rect);
    const place = {
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      width: Math.abs(x2 - x1),
      height: Math.abs(y2 - y1),
    };
    const address = safeUrl(url);
    if (address) {
      found.push({ ...place, url: address });
    } else if (dest && (typeof dest === "string" || Array.isArray(dest))) {
      found.push({ ...place, goal: dest });
    }
  }
  return found;
};

export const pdfLinks = (background: PdfBackground, width: number) => {
  const { asset, number, rotation } = background;
  const key = [asset, number, rotation, width].join("/");
  let found = links.get(key);
  if (!found) {
    found = readLinks(background, width);
    links.set(key, found);
    found.catch(() => links.delete(key));
    if (links.size > KEPT) {
      links.delete(links.keys().next().value!);
    }
  }
  return found;
};

/** The link at a point, or the nearest one within reach of a finger. */
export const linkAt = <T extends Rect>(
  links: readonly T[],
  x: number,
  y: number,
  near: number,
) => {
  let best: T | null = null;
  let least = near;
  for (const link of links) {
    const away = Math.hypot(
      Math.max(link.x - x, 0, x - link.x - link.width),
      Math.max(link.y - y, 0, y - link.y - link.height),
    );
    if (away < least || (away === 0 && least === 0)) {
      best = link;
      least = away;
    }
  }
  return best;
};

/** The page of the file a link leads to, and the place on it in points. */
export const findGoal = async (asset: string, goal: Goal) => {
  const pdf = await getPdf(asset);
  const place =
    typeof goal === "string" ? await pdf.getDestination(goal) : goal;
  if (!Array.isArray(place) || !place.length) {
    return null;
  }
  const [target, how, ...at] = place;
  const index = Number.isInteger(target)
    ? target
    : target && typeof target === "object"
    ? await pdf.getPageIndex(target)
    : -1;
  if (index < 0 || index >= pdf.numPages) {
    return null;
  }
  const top = { XYZ: at[1], FitH: at[0], FitBH: at[0], FitR: at[3] }[
    String(how?.name)
  ];
  const left = how?.name === "XYZ" || how?.name === "FitR" ? at[0] : 0;
  return {
    number: index + 1,
    point:
      typeof top === "number"
        ? ([typeof left === "number" ? left : 0, top] as const)
        : null,
  };
};

/** How far down the page that place is, as the page is shown. */
export const heightOf = async (
  { asset, number, rotation }: PdfBackground,
  width: number,
  point: readonly [number, number],
) => {
  const page = await (await getPdf(asset)).getPage(number);
  const [, y] = viewportOf(page, rotation, width).convertToViewportPoint(
    ...point,
  );
  return y;
};
