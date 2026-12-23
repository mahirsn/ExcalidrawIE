/**
 * What was copied here can be pasted here, also where the clipboard may not
 * be read, as in Android's WebView: then the editor's "Paste" did nothing,
 * without a word. Only what this page copied itself is remembered, and only
 * until it is closed.
 */
type Clipboard = Pick<Navigator["clipboard"], "readText" | "writeText">;

export const rememberCopied = (clipboard: Clipboard) => {
  let copied = "";
  const { readText, writeText } = clipboard;

  clipboard.writeText = (text) => {
    copied = text;
    return writeText.call(clipboard, text);
  };
  clipboard.readText = async () => {
    try {
      return await readText.call(clipboard);
    } catch (error) {
      if (copied) {
        return copied;
      }
      throw error;
    }
  };
};

// not there on a page without https, nor in old browsers
if (
  typeof navigator !== "undefined" &&
  "readText" in (navigator.clipboard ?? {})
) {
  rememberCopied(navigator.clipboard);
}
