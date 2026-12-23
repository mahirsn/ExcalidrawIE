import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  eraser: "Eraser",
  whole: "Erase whole strokes and shapes",
  part: "Erase only the ink it touches",
  highlighterOnly: "Erase the highlighter only",
  size: "How wide it erases",
};

const tr: typeof en = {
  eraser: "Silgi",
  whole: "Çizgiyi ve şekli bütün sil",
  part: "Yalnızca dokunduğu mürekkebi sil",
  highlighterOnly: "Yalnızca fosforluyu sil",
  size: "Silginin boyu",
};

export const useEraserMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
