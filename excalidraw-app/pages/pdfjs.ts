import {
  GlobalWorkerOptions,
  getDocument,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

/**
 * What pdf.js fetches while it reads: decoders for scanned pages, and
 * stand-ins for fonts a PDF names but doesn't contain.
 */
const ASSETS = import.meta.glob<string>(
  [
    "./node_modules/pdfjs-dist/wasm/*.wasm",
    "./node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}",
  ],
  { query: "?url", import: "default", eager: true },
);

const byName = Object.fromEntries(
  Object.entries(ASSETS).map(([path, url]) => [
    path.slice(path.lastIndexOf("/") + 1),
    url,
  ]),
);

class AssetFactory {
  async fetch({ filename }: { filename: string }) {
    const url = byName[filename];
    if (!url) {
      throw new Error(`No ${filename}`);
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`${filename}: ${response.status}`);
    }
    return new Uint8Array(await response.arrayBuffer());
  }
}

GlobalWorkerOptions.workerSrc = workerUrl;

export const openPdf = (data: Uint8Array) =>
  getDocument({
    data,
    isEvalSupported: false,
    useWorkerFetch: false,
    StandardFontDataFactory: AssetFactory,
    WasmFactory: AssetFactory,
  }).promise;
