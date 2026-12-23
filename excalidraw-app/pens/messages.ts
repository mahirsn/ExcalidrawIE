import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  pens: "Pens",
  ballpoint: "Ballpoint pen",
  fountain: "Fountain pen",
  pencil: "Pencil",
  brush: "Brush",
  highlighter: "Highlighter",
  tape: "Tape: tap it to see what is under it",
  allTapes: "Lift all tape, or put it back",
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
  tape: "Bant: altını görmek için üstüne dokun",
  allTapes: "Bütün bantları kaldır veya geri koy",
  straight: "Yalnızca düz çizgi",
  addFavorite: "Bu kalemi favorilere ekle",
  removeFavorite: "Bu kalemi favorilerden çıkar",
  favorite: (name: string) => `Favori: ${name}`,
};

export const usePenMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
