/** What writes PDFs, from the packages of this fork (see package.json). */
export {
  BlendMode,
  concatTransformationMatrix,
  degrees,
  drawObject,
  drawSvgPath,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setGraphicsState,
} from "pdf-lib";
export type { PDFOperator, PDFRef } from "pdf-lib";
