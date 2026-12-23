/** Pages as a PDF file, saved where the browser or the app saves files. */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { exportPdf } from "./pdfExport";

import type { Layout } from "./layout";
import type { Paper } from "./state";

export const savePdf = async (
  api: ExcalidrawImperativeAPI,
  layout: Layout,
  paper: Paper,
  name: string,
  onProgress: (page: number, count: number) => void,
) => {
  const pdf = await exportPdf(api, layout, paper, onProgress);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(pdf);
  link.download = `${name}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
};
