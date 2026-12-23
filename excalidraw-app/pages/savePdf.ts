/** Pages as a PDF or a picture, saved or sent to another app. */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { shareFile } from "../native";

import { exportPdf, exportPicture } from "./pdfExport";

import type { Layout, Page } from "./layout";
import type { Paper } from "./state";

const deliver = async (file: Blob, name: string, share: boolean) => {
  if (share && (await shareFile(file, name))) {
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
};

export const savePdf = async (
  api: ExcalidrawImperativeAPI,
  layout: Layout,
  paper: Paper,
  name: string,
  onProgress: (page: number, count: number) => void,
  share = false,
) => {
  const pdf = await exportPdf(api, layout, paper, onProgress);
  await deliver(pdf, `${name}.pdf`, share);
};

/** The pages under each other, as one picture. */
export const savePicture = async (
  api: ExcalidrawImperativeAPI,
  pages: readonly Page[],
  paper: Paper,
  name: string,
  onProgress: (page: number, count: number) => void,
  share = false,
) => {
  const picture = await exportPicture(api, pages, paper, onProgress);
  await deliver(picture, `${name}.png`, share);
};
