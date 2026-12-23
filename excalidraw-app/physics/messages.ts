import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  title: "Pendulum",
  swing: "Make it swing",
  hint: "Pull the ball and let go",
  play: "Play",
  pause: "Pause",
  reset: "Back to the start",
  close: "Close",
  failed: "The physics couldn't be loaded.",
};

const tr: typeof en = {
  title: "Sarkaç",
  swing: "Sarkaç yap",
  hint: "Topu çekip bırak",
  play: "Oynat",
  pause: "Duraklat",
  reset: "Başa dön",
  close: "Kapat",
  failed: "Fizik yüklenemedi.",
};

export const usePhysicsMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
