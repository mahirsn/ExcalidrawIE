import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  title: "Agents (MCP)",
  about:
    "An AI agent that you connect with this address can read the whole drawing, draw and write on it, and make simulations. You see what it does as it does it.",
  session:
    "It works in a live session. Starting one puts this drawing on our server, encrypted.",
  start: "Start a session",
  address: "MCP address",
  copy: "Copy",
  copied: "Copied",
  privacy:
    "The address is a key: whoever has it can read and change this drawing, also after you stop the session. While an agent is connected, the server can read the drawing too. For a new address, stop the session and start another one.",
};

const tr: typeof en = {
  title: "Ajan bağla (MCP)",
  about:
    "Bu adresle bağladığın yapay zekâ ajanı çizimin tamamını okuyabilir, üstüne çizip yazabilir ve simülasyon ekleyebilir. Yaptıklarını anında ekranda görürsün.",
  session:
    "Ajan canlı oturumda çalışır. Oturum başlatınca bu çizim şifreli olarak sunucumuza konur.",
  start: "Oturum başlat",
  address: "MCP adresi",
  copy: "Kopyala",
  copied: "Kopyalandı",
  privacy:
    "Bu adres bir anahtardır: ona sahip olan, oturumu durdursan bile çizimi okuyup değiştirebilir. Ajan bağlıyken sunucu da çizimi okuyabilir. Yeni bir adres için oturumu durdurup yenisini başlat.",
};

export const useAgentMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
