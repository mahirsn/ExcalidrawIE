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
  pressure: "Basınç",
  pressure_constant: "Sabit",
  pressure_variable: "Değişken",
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
        words.labels[key] ||= word;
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
