import {
  GlobalWorkerOptions,
  getDocument,
  PDFDataRangeTransport,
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

/** Hands the file out in pieces: a large one never is in memory as a whole. */
class BlobTransport extends PDFDataRangeTransport {
  private blob: Blob;

  constructor(blob: Blob) {
    super(blob.size, null);
    this.blob = blob;
  }

  requestDataRange(begin: number, end: number) {
    this.blob
      .slice(begin, end)
      .arrayBuffer()
      .then(
        (data) => this.onDataRange(begin, new Uint8Array(data)),
        (error) => {
          console.error(error);
          this.onDataRange(begin, null);
        },
      );
  }
}

export const openPdf = (blob: Blob) =>
  getDocument({
    range: new BlobTransport(blob),
    rangeChunkSize: 256 * 1024,
    disableAutoFetch: true,
    disableStream: true,
    isEvalSupported: false,
    useWorkerFetch: false,
    StandardFontDataFactory: AssetFactory,
    WasmFactory: AssetFactory,
  }).promise;
