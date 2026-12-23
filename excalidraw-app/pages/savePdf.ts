/** Pages as a PDF file, saved or sent to another app. */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { shareFile } from "../native";

import { exportPdf } from "./pdfExport";

import type { Layout } from "./layout";
import type { Paper } from "./state";

export const savePdf = async (
  api: ExcalidrawImperativeAPI,
  layout: Layout,
  paper: Paper,
  name: string,
  onProgress: (page: number, count: number) => void,
  share = false,
) => {
  const pdf = await exportPdf(api, layout, paper, onProgress);
  if (share && (await shareFile(pdf, `${name}.pdf`))) {
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(pdf);
  link.download = `${name}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
};
