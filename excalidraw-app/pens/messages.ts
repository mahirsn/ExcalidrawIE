import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  pens: "Pens",
  ballpoint: "Ballpoint pen",
  fountain: "Fountain pen",
  pencil: "Pencil",
  brush: "Brush",
  highlighter: "Highlighter",
  fit: "As thick as the text of the PDF",
  tape: "Tape: tap it to see what is under it",
  allTapes: "Lift all tape, or put it back",
  color: (color: string) => `Colour ${color}`,
  opacity: "Opacity",
  panel: "All settings of the pen",
  size: "Thickness",
  solid: "In one piece",
  dash: "Dashed",
  dot: "Dotted",
  straight: "Only straight lines",
  addFavorite: "Add this pen to the favorites",
  removeFavorite: "Remove this pen from the favorites",
  favorite: (name: string) => `Favorite: ${name}`,
};

const tr: typeof en = {
  pens: "Kalemler",
  ballpoint: "Tükenmez kalem",
  fountain: "Dolma kalem",
  pencil: "Kurşun kalem",
  brush: "Fırça",
  highlighter: "Fosforlu kalem",
  fit: "Kalınlığı PDF'teki yazıya uysun",
  tape: "Bant: altını görmek için üstüne dokun",
  allTapes: "Bütün bantları kaldır veya geri koy",
  color: (color: string) => `Renk ${color}`,
  opacity: "Opaklık",
  panel: "Kalemin bütün ayarları",
  size: "Kalınlık",
  solid: "Düz",
  dash: "Kesik",
  dot: "Noktalı",
  straight: "Yalnızca düz çizgi",
  addFavorite: "Bu kalemi favorilere ekle",
  removeFavorite: "Bu kalemi favorilerden çıkar",
  favorite: (name: string) => `Favori: ${name}`,
};

export const usePenMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
