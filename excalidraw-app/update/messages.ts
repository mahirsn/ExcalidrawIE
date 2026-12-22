import { useI18n } from "@excalidraw/excalidraw/i18n";

const en = {
  title: "App updates",
  available: (version: string) => `Version ${version} is out`,
  current: (version: string) => `Installed: ${version}`,
  upToDate: "This is the newest version.",
  checking: "Checking…",
  checkFailed: "Couldn't check for updates. Is there a connection?",
  update: "Update",
  later: "Later",
  check: "Check again",
  downloading: (percent: number) => `Downloading: ${percent}%`,
  opening: "Confirm the installation in Android's window.",
  failed: "The update couldn't be downloaded.",
  keeps: "Your drawings stay.",
};

const tr: typeof en = {
  title: "Uygulama güncellemeleri",
  available: (version: string) => `Yeni sürüm var: ${version}`,
  current: (version: string) => `Yüklü sürüm: ${version}`,
  upToDate: "En yeni sürüm yüklü.",
  checking: "Denetleniyor…",
  checkFailed: "Güncelleme denetlenemedi. İnternet bağlantın var mı?",
  update: "Güncelle",
  later: "Sonra",
  check: "Yeniden denetle",
  downloading: (percent: number) => `İndiriliyor: %${percent}`,
  opening: "Android'in penceresinde kurulumu onayla.",
  failed: "Güncelleme indirilemedi.",
  keeps: "Çizimlerin kalır.",
};

export const useUpdateMessages = () =>
  useI18n().langCode.startsWith("tr") ? tr : en;
