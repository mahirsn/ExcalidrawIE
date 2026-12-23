import path from "path";

import type { Plugin } from "vite";

const app = path.resolve(__dirname, "..");
const theirs = path.join(app, "components/AppWelcomeScreen.tsx");
const ours = path.join(app, "documents/WelcomeScreen.tsx");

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
    buildEnd(error) {
      if (!error && !replaced) {
        this.error("AppWelcomeScreen moved: the empty note needs a look");
      }
    },
  };
};
