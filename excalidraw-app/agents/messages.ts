import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  title: "Agents (MCP)",
  here: "This drawing is open to the agent.",
  elsewhere: "Another drawing is open to the agent.",
  nowhere:
    "No drawing is open to the agent. Opening one puts it on our server, encrypted.",
  open: "Open this drawing to the agent",
  close: "Close it",
  failed: "The server can't be reached. Try again.",
  once: "Add this address to your agent once.",
  address: "MCP address",
  copy: "Copy",
  copied: "Copied",
  privacy:
    "Whoever has this address can read and change the open drawing. While an agent is connected, the server can read it too.",
  renew: "Make a new address",
};

const tr: typeof en = {
  title: "Ajan bağla (MCP)",
  here: "Bu not ajana açık.",
  elsewhere: "Ajana başka bir not açık.",
  nowhere: "Ajana açık not yok. Açınca not, şifreli olarak sunucumuza konur.",
  open: "Bu notu ajana aç",
  close: "Ajana kapat",
  failed: "Sunucuya ulaşılamadı. Yeniden dene.",
  once: "Bu adresi ajanına bir kez ekle.",
  address: "MCP adresi",
  copy: "Kopyala",
  copied: "Kopyalandı",
  privacy:
    "Bu adresi bilen, açık notu okuyup değiştirebilir. Ajan bağlıyken sunucu da okuyabilir.",
  renew: "Yeni adres oluştur",
};

export const useAgentMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
