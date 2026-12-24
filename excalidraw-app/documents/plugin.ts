import path from "path";

import type { Plugin } from "vite";

const app = path.resolve(__dirname, "..");
const theirs = path.join(app, "components/AppWelcomeScreen.tsx");
const ours = path.join(app, "documents/WelcomeScreen.tsx");

const NAME = "Excalidraw Interactive Educational";
const ABOUT =
  "A whiteboard for notes, PDFs and interactive science simulations.";
const SITE = "https://draw.mahirsn.net";

/** Only where the translation has none of its own yet. */
const TURKISH: Record<string, string> = {
  "labels.pressure": "Basınç",
  "labels.pressure_constant": "Sabit",
  "labels.pressure_variable": "Değişken",
  "labels.textColor": "Yazı rengi",
  "labels.minimap": "Küçük harita",
  "labels.zoom": "Yakınlaştırma",
  "labels.you": "Sen",
  "labels.addSelectionToLibrary": "Seçimi kütüphaneye ekle",
  "labels.arrange": "Düzenle",
  "labels.convertToPieSlice": "Dilime çevir",
  "labels.zoomToFitEnlarge": "Hepsini ekrana sığdır (büyüterek)",
  "labels.toggleAutoResize": "Yazı boyunu kendiliğinden ayarla",
  "labels.removeFrame": "Çerçeveyi kaldır",
  "labels.toggleWrap": "Seçimi çerçevele ya da çıkar",
  "labels.boxSelectionMode": "Seçim kutusu",
  "labels.boxSelectionContain": "İçte",
  "labels.boxSelectionOverlap": "Değen",
  "labels.arrowBinding": "Okları bağla",
  "labels.midpointSnapping": "Orta noktalara hizala",
  "labels.showHints": "Araç ipuçları",
  "labels.inputDevice": "Giriş aygıtı",
  "labels.inputDeviceTrackpad": "Touchpad",
  "labels.inputDeviceMouse": "Fare",
  "buttons.zoomToFit": "Ekrana sığdır",
  "buttons.reset": "Sıfırla",
  "errors.saveFileError": "Dosya kaydedilemedi. Yeniden dene.",
  "toolBar.stickynote": "Yapışkan not",
  "toolBar.autoshape": "Şekle çevir",
  "toolBar.bucketfill": "Boya kovası",
  "bucketfill.noRegion": "Burada doldurulacak kapalı bir alan yok.",
  "bucketfill.tooComplex": "Bu alan doldurmak için fazla karmaşık.",
  "element.stickynote": "Yapışkan not",
  "hints.stickynote": "Koymak için dokun, boyutu için sürükle",
  "hints.autoshape": "Dikdörtgen, daire, eşkenar dörtgen, çizgi ve ok çiz",
  "imageExportDialog.pngExported": "PNG kaydedildi",
  "imageExportDialog.cancelPng": "PNG'den vazgeç",
  "imageExportDialog.savePng": "PNG kaydet",
  "imageExportDialog.label.fileType": "Dosya türü",
  "imageExportDialog.title.copySvgToClipboard": "SVG'yi panoya kopyala",
  "imageExportDialog.button.download": "{{type}} indir",
  "toast.pastedAsSingleText": "Tek yazı olarak yapıştırıldı.",
  "toast.splitIntoTextElements": "Ayrı yazılara böl",
  "toast.pastedAsTextElements": "Ayrı yazılar olarak yapıştırıldı.",
  "toast.pasteAsSingleText": "Tek yazı olarak yapıştır",
  "colorPicker.invalidColor": "Geçerli bir renk değil",
  "colorPicker.resetTopPicks": "İlk renklere dön",
  "fileDrop.replace": "Bırak: içeriğin yerine geçer",
  "fileDrop.add": "Bırak: tuvale eklenir",
  "fileDrop.importLibrary": "Bırak: kütüphaneye eklenir",
  "mermaid.reload": "Yenile",
  "mermaid.inputPlaceholder": "Mermaid şemasını buraya yaz...",
  "fontList.favoriteFonts": "Sık kullanılanlar",
  "fontList.loadMore": "Başka yazı tipleri",
  "fontList.loadingMore": "Yükleniyor…",
  "fontList.addToFavorites": "Sık kullanılanlara sürükle",
  "fontList.removeFromFavorites": "Sık kullanılanlardan çıkar",
  "fontList.searchResults": "Sonuçlar",
  "fontList.didYouMean": "Bunu mu aradın…",
  "fontList.searching": "Aranıyor…",
  "fontList.resetTopPicks": "İlk yazı tiplerine dön",
};

/** Our words in the editor, without changing Excalidraw's files. */
export const wordsPlugin = (): Plugin => {
  let replaced = false;
  return {
    name: "mms-words",
    enforce: "pre",
    apply: "build",
    async resolveId(source, importer, options) {
      if (!/(^|\/)AppWelcomeScreen$/.test(source) || !importer) {
        return null;
      }
      const resolved = await this.resolve(source, importer, {
        ...options,
        skipSelf: true,
      });
      if (resolved?.id !== theirs) {
        return resolved;
      }
      replaced = true;
      return ours;
    },
    transform(code, id) {
      if (!/\/locales\/tr-TR\.json$/.test(id.split("?")[0])) {
        return null;
      }
      const words = JSON.parse(code);
      for (const [key, word] of Object.entries(TURKISH)) {
        const path = key.split(".");
        const last = path.pop()!;
        let at = words;
        for (const step of path) {
          at = at[step] ||= {};
        }
        at[last] ||= word;
      }
      return { code: JSON.stringify(words), map: null };
    },
    transformIndexHtml(html) {
      const named = html
        .replace(/<title>[^<]*/, `<title>${NAME}`)
        .replace(/(name="title"\s+content=")[^"]*/, `$1${NAME}`)
        .replace(/((?:og|twitter):title"\s+content=")[^"]*/g, `$1${NAME}`)
        .replace(/(og:site_name"\s+content=")[^"]*/, `$1${NAME}`)
        .replace(/(description"\s+content=")[^"]*/g, `$1${ABOUT}`)
        .replace(/((?:og|twitter):url"\s+content=")[^"]*/g, `$1${SITE}`)
        .replace(/(rel="canonical" href=")[^"]*/, `$1${SITE}`);
      if (!named.includes(`<title>${NAME}</title>`)) {
        throw new Error("The title of the page moved");
      }
      return named;
    },
    buildEnd(error) {
      if (!error && !replaced) {
        this.error("AppWelcomeScreen moved: the empty note needs a look");
      }
    },
  };
};
