import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  eraser: "Eraser",
  whole: "Erase whole strokes and shapes",
  part: "Erase only the ink it touches",
  highlighterOnly: "Erase the highlighter only",
  small: "Small eraser",
  medium: "Medium eraser",
  large: "Large eraser",
};

const tr: typeof en = {
  eraser: "Silgi",
  whole: "Çizgiyi ve şekli bütün sil",
  part: "Yalnızca dokunduğu mürekkebi sil",
  highlighterOnly: "Yalnızca fosforluyu sil",
  small: "Küçük silgi",
  medium: "Orta silgi",
  large: "Büyük silgi",
};

export const useEraserMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
