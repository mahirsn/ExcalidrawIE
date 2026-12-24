import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  insert: "Insert simulation",
  interactMode: "Interact with simulations",
  pause: "Stop",
  play: "Start",
  file: "File",
  paste: "Paste",
  samples: "Samples",
  isTurkish: false,
  editable: "can be edited",
  fileHint:
    "Choose one or more .html or .svg files. Pasting a whole HTML document onto the canvas works too.",
  chooseFile: "Choose files",
  titleOptional: "Title (optional)",
  source: "HTML or SVG source",
  add: "Insert",
  note: "Add only what you trust: isolation is not complete.",
  notSimFile: (name: string) => `“${name}” is not an HTML or SVG file.`,
  tooLarge: "The simulation is too large (5 MB at most).",
  empty: "There is nothing to insert.",
  unsupported: "This isn't recognised as HTML or SVG.",
  fallbackTitle: "Simulation",
};

type Messages = typeof en;

const tr: Messages = {
  insert: "Simülasyon ekle",
  interactMode: "Etkileşim modu",
  pause: "Durdur",
  play: "Başlat",
  file: "Dosya",
  paste: "Yapıştır",
  samples: "Örnekler",
  isTurkish: true,
  editable: "düzenlenebilir",
  fileHint:
    "Bir veya daha fazla .html ya da .svg dosyası seç. Tam bir HTML belgesini tuvale yapıştırmak da olur.",
  chooseFile: "Dosya seç",
  titleOptional: "Başlık (isteğe bağlı)",
  source: "HTML veya SVG kaynağı",
  add: "Ekle",
  note: "Yalnızca güvendiğini ekle: yalıtım tam değildir.",
  notSimFile: (name: string) => `“${name}” bir HTML veya SVG dosyası değil.`,
  tooLarge: "Simülasyon çok büyük (en fazla 5 MB).",
  empty: "Eklenecek bir şey yok.",
  unsupported: "Bu içerik HTML veya SVG olarak tanınmadı.",
  fallbackTitle: "Simülasyon",
};

export const simMessages = (langCode: string): Messages =>
  langCode.startsWith("tr") ? tr : en;

export const useSimMessages = () => simMessages(useI18n().langCode);
