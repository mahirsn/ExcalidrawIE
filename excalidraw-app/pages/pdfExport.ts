import {
  convertToExcalidrawElements,
  exportScene,
} from "@excalidraw/excalidraw";

import type { NonDeletedExcalidrawElement } from "@excalidraw/element/types";
import type {
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { isHighlighter } from "../pens/pens";
import { isSimulationElement } from "../simulations/model";

import {
  drawPdfPage,
  findPdf,
  MissingPdfError,
  holdPdfFiles,
} from "./pdfFiles";
import { elementsOn, inRuns, layersOf, readColor } from "./pdfLayers";
import { PICTURE_GAP, pictureSize } from "./pictureScale";
import { drawPaper, paperLines } from "./state";

import type { Layout, Page } from "./layout";
import type { Base } from "./pdfCompose";
import type { Paper } from "./state";

/** Pixels per scene unit: about 190 dots per inch. */
const SCALE = 2;
/** Points (1/72 inch) per scene unit (1/96 inch). */
const POINTS = 0.75;

type PageImage = {
  jpeg: Uint8Array;
  width: number;
  height: number;
  page: Page;
};

/** A PDF with one picture on each page. */
export const writePdf = (images: readonly PageImage[]) => {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, head: string, stream?: Uint8Array) => {
    offsets[id] = length;
    write(`${id} 0 obj\n${head}\n`);
    if (stream) {
      write("stream\n");
      write(stream);
      write("\nendstream\n");
    }
    write("endobj\n");
  };

  // 1: catalog, 2: page list, then page, content and picture of each page
  const pageId = (i: number) => 3 + i * 3;
  write("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(
    2,
    `<< /Type /Pages /Count ${images.length} /Kids [${images
      .map((_, i) => `${pageId(i)} 0 R`)
      .join(" ")}] >>`,
  );
  images.forEach(({ jpeg, width, height, page }, i) => {
    const id = pageId(i);
    const w = (page.width * POINTS).toFixed(2);
    const h = (page.height * POINTS).toFixed(2);
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents ${
        id + 1
      } 0 R /Resources << /XObject << /P ${id + 2} 0 R >> >> >>`,
    );
    const content = encoder.encode(`${w} 0 0 ${h} 0 0 cm /P Do`);
    object(id + 1, `<< /Length ${content.length} >>`, content);
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
      jpeg,
    );
  });

  const count = 3 + images.length * 3;
  const xref = length;
  write(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) {
    write(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  write(
    `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
};

/** A running simulation can't be drawn: a box with its name stands for it. */
export const withoutSimulations = (
  elements: readonly NonDeletedExcalidrawElement[],
) =>
  elements.flatMap((element) =>
    isSimulationElement(element)
      ? (convertToExcalidrawElements([
          {
            type: "rectangle",
            x: element.x,
            y: element.y,
            width: element.width,
            height: element.height,
            strokeColor: "#868e96",
            roughness: 0,
            label: { text: element.customData.simulation.title },
          },
        ]) as NonDeletedExcalidrawElement[])
      : [element],
  );

/** One page with what is on it, `scale` pixels to a scene unit. */
export const drawPage = async (
  page: Page,
  elements: readonly NonDeletedExcalidrawElement[],
  files: BinaryFiles,
  paper: Paper,
  viewBackgroundColor: string | undefined,
  scale: number,
) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(page.width * scale);
  canvas.height = Math.round(page.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  const { background } = page;
  drawPaper(
    ctx,
    background.kind === "paper" ? background.paper ?? paper : "plain",
    page.width,
    page.height,
  );
  if (background.kind === "pdf") {
    const sheet = document.createElement("canvas");
    sheet.width = canvas.width;
    sheet.height = canvas.height;
    try {
      await (
        await drawPdfPage(sheet, background, page.width, scale)
      ).promise;
      ctx.drawImage(sheet, 0, 0, page.width, page.height);
    } catch (error) {
      if (!(error instanceof MissingPdfError)) {
        throw error;
      }
    }
    sheet.width = sheet.height = 0;
  }
  // as in the app: the colour of the canvas dyes the page, the highlighter
  // lets it through, and all else covers it
  if (viewBackgroundColor && viewBackgroundColor !== "transparent") {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = viewBackgroundColor;
    ctx.fillRect(0, 0, page.width, page.height);
  }
  for (const run of inRuns(elementsOn(page, elements), isHighlighter)) {
    const ink = await exportScene({
      type: "canvas",
      data: { elements: run.items, files },
      config: {
        x: page.x,
        y: page.y,
        width: page.width,
        height: page.height,
        padding: 0,
        scale,
        canvasBackgroundColor: false,
      },
    });
    ctx.globalCompositeOperation = run.is ? "multiply" : "source-over";
    ctx.drawImage(ink, 0, 0, page.width, page.height);
    ink.width = ink.height = 0;
  }
  ctx.globalCompositeOperation = "source-over";
  return canvas;
};

/** The pages as pictures: for a PDF that can't be taken apart. */
const exportPictures = async (
  api: ExcalidrawImperativeAPI,
  layout: Layout,
  paper: Paper,
  onProgress: (page: number, count: number) => void,
) => {
  const elements = withoutSimulations(api.getSceneElements());
  const { viewBackgroundColor } = api.getAppState();
  const pages = layout.pages.slice(0, layout.used);
  const images: PageImage[] = [];
  const release = holdPdfFiles();
  try {
    for (const [i, page] of pages.entries()) {
      onProgress(i + 1, pages.length);
      const canvas = await drawPage(
        page,
        elements,
        api.getFiles(),
        paper,
        viewBackgroundColor,
        SCALE,
      );
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error("toBlob"))),
          "image/jpeg",
          0.9,
        ),
      );
      images.push({
        jpeg: new Uint8Array(await blob.arrayBuffer()),
        width: canvas.width,
        height: canvas.height,
        page,
      });
      canvas.width = canvas.height = 0;
    }
  } finally {
    release();
  }
  return writePdf(images);
};

/** A larger file isn't read into memory as a whole. */
const MAX_FILE = 150 * 1024 * 1024;

/** The pages of PDFs as they are, with what was drawn on them. */
const exportShapes = async (
  api: ExcalidrawImperativeAPI,
  layout: Layout,
  paper: Paper,
  onProgress: (page: number, count: number) => void,
) => {
  const elements = withoutSimulations(api.getSceneElements());
  const files = api.getFiles();
  const { viewBackgroundColor } = api.getAppState();
  const dye = readColor(viewBackgroundColor || "transparent");
  const tint =
    dye.alpha > 0 && dye.color.some((part) => part < 1) ? dye.color : null;
  const pages = layout.pages.slice(0, layout.used);

  const sources = new Map<string, Blob | undefined>();
  for (const { background } of pages) {
    if (background.kind === "pdf" && !sources.has(background.asset)) {
      sources.set(background.asset, await findPdf(background.asset));
    }
  }
  const bases = pages.map(({ background, width, height }): Base => {
    if (background.kind === "pdf" && sources.get(background.asset)) {
      return background;
    }
    const lines =
      background.kind === "paper"
        ? paperLines(background.paper ?? paper, width, height)
        : null;
    return {
      kind: "paper",
      width,
      height,
      lines: lines && { path: lines.path, color: readColor(lines.color).color },
    };
  });
  const { composePdf } = await import("./pdfCompose");
  const pdf = await composePdf(bases, async (asset) => {
    const blob = sources.get(asset)!;
    if (blob.size > MAX_FILE) {
      throw new Error("The PDF is too large to be taken apart");
    }
    return new Uint8Array(await blob.arrayBuffer());
  });
  for (const [i, page] of pages.entries()) {
    onProgress(i + 1, pages.length);
    pdf.add({
      width: page.width,
      tint,
      layers: await layersOf(page, elements, files),
    });
    // the number of the page is seen in between
    await new Promise((resolve) => setTimeout(resolve));
  }
  return new Blob([(await pdf.save()) as BlobPart], {
    type: "application/pdf",
  });
};

export const exportPdf = async (
  ...args: Parameters<typeof exportShapes>
): Promise<Blob> => {
  try {
    return await exportShapes(...args);
  } catch (error) {
    // one that is locked with a password, or damaged
    console.warn("The pages are saved as pictures", error);
    return exportPictures(...args);
  }
};

/** Pages under each other in one picture, as they look in the app. */
export const exportPicture = async (
  api: ExcalidrawImperativeAPI,
  pages: readonly Page[],
  paper: Paper,
  onProgress: (page: number, count: number) => void,
) => {
  const elements = withoutSimulations(api.getSceneElements());
  const { viewBackgroundColor } = api.getAppState();
  const { width, height, scale } = pictureSize(pages);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  // seen between the pages, and beside narrow ones
  ctx.fillStyle = "#e5e5ee";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const release = holdPdfFiles();
  try {
    let y = 0;
    for (const [i, page] of pages.entries()) {
      onProgress(i + 1, pages.length);
      const sheet = await drawPage(
        page,
        elements,
        api.getFiles(),
        paper,
        viewBackgroundColor,
        scale,
      );
      ctx.drawImage(
        sheet,
        Math.round(((width - page.width) / 2) * scale),
        Math.round(y * scale),
      );
      sheet.width = sheet.height = 0;
      y += page.height + PICTURE_GAP;
    }
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("toBlob"))),
        "image/png",
      ),
    );
  } finally {
    release();
    canvas.width = canvas.height = 0;
  }
};
