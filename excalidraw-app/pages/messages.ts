import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  title: "Pages and PDF",
  view: "View",
  canvas: "Infinite canvas",
  pages: "Pages",
  paper: "Paper",
  plain: "Plain",
  ruled: "Ruled",
  grid: "Grid",
  dots: "Dots",
  open: "Open a PDF",
  save: "Save as PDF",
  remove: "Remove the PDF pages",
  note: "A PDF opens as pages to write on, after what you already have. Saved PDFs are pictures of the pages; a simulation shows as a box with its name.",
  opening: (page: number, count: number) => `Opening: page ${page} of ${count}`,
  saving: (page: number, count: number) => `Saving: page ${page} of ${count}`,
  password: "This PDF has a password, so it can't be opened.",
  openFailed: "This PDF couldn't be opened.",
  saveFailed: "The PDF couldn't be saved.",
  nothing: "There is nothing on the pages yet.",
  previous: "Previous page",
  next: "Next page",
};

const tr: typeof en = {
  title: "Sayfalar ve PDF",
  view: "Görünüm",
  canvas: "Sonsuz tuval",
  pages: "Sayfalar",
  paper: "Kağıt",
  plain: "Düz",
  ruled: "Çizgili",
  grid: "Kareli",
  dots: "Noktalı",
  open: "PDF aç",
  save: "PDF olarak kaydet",
  remove: "PDF sayfalarını kaldır",
  note: "PDF, üstüne yazabileceğin sayfalar olarak mevcut sayfaların sonuna eklenir. Kaydedilen PDF sayfaların resmidir; simülasyon, adı yazan bir kutu olarak çıkar.",
  opening: (page: number, count: number) => `Açılıyor: ${page} / ${count}`,
  saving: (page: number, count: number) => `Kaydediliyor: ${page} / ${count}`,
  password: "Bu PDF parolalı, açılamıyor.",
  openFailed: "Bu PDF açılamadı.",
  saveFailed: "PDF kaydedilemedi.",
  nothing: "Sayfalarda henüz bir şey yok.",
  previous: "Önceki sayfa",
  next: "Sonraki sayfa",
};

export const usePageMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
