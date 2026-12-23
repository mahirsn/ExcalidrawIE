import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  title: "Agents (MCP)",
  here: "The agent can read this drawing, draw and write on it, and make simulations. You see what it does as it does it.",
  elsewhere: "Another drawing is open to the agent now. Only one is at a time.",
  nowhere:
    "No drawing is open to the agent. Opening one puts it on our server, encrypted, in a live session.",
  open: "Open this drawing to the agent",
  close: "Close it",
  failed: "The server can't be reached. Try again.",
  once: "Add this address to your agent once. It stays the same: from then on you only choose the drawing here.",
  address: "MCP address",
  copy: "Copy",
  copied: "Copied",
  privacy:
    "The address is a key: whoever has it can read and change the drawing that is open to the agent, and no other. While an agent is connected, the server can read that drawing too.",
  renew: "Make a new address",
};

const tr: typeof en = {
  title: "Ajan bağla (MCP)",
  here: "Ajan bu notu okuyabilir, üstüne çizip yazabilir ve simülasyon ekleyebilir. Yaptıklarını anında ekranda görürsün.",
  elsewhere:
    "Şu an ajana başka bir not açık. Aynı anda yalnızca biri açık olur.",
  nowhere:
    "Ajana açık not yok. Açınca bu not, canlı oturumla şifreli olarak sunucumuza konur.",
  open: "Bu notu ajana aç",
  close: "Ajana kapat",
  failed: "Sunucuya ulaşılamadı. Yeniden dene.",
  once: "Bu adresi ajanına bir kez ekle. Hep aynı kalır: sonra buradan yalnızca notu seçersin.",
  address: "MCP adresi",
  copy: "Kopyala",
  copied: "Kopyalandı",
  privacy:
    "Bu adres bir anahtardır: ona sahip olan, ajana açık olan notu okuyup değiştirebilir, başka notu göremez. Ajan bağlıyken sunucu da o notu okuyabilir.",
  renew: "Yeni adres oluştur",
};

export const useAgentMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
