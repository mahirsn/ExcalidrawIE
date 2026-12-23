import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  title: "Physics",
  start: "Set in motion",
  hint: "Pull things and let go",
  trails: "Trails",
  arrows: "Speeds",
  play: "Play",
  pause: "Pause",
  reset: "Back to the start",
  close: "Close",
  failed: "The physics couldn't be loaded.",
};

const tr: typeof en = {
  title: "Fizik",
  start: "Hareket ettir",
  hint: "Tutup çek, bırak",
  trails: "İzler",
  arrows: "Hızlar",
  play: "Oynat",
  pause: "Duraklat",
  reset: "Başa dön",
  close: "Kapat",
  failed: "Fizik yüklenemedi.",
};

export const usePhysicsMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
