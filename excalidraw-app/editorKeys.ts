/** What the editor does by keys, and offers no other way to. */
const KEYS = {
  undo: { key: "z", code: "KeyZ" },
  redo: { key: "z", code: "KeyZ", shiftKey: true },
  zoomIn: { key: "=", code: "Equal" },
  zoomOut: { key: "-", code: "Minus" },
};

type EditorKey = keyof typeof KEYS;

export const isEditorKey = (action: string): action is EditorKey =>
  Object.keys(KEYS).includes(action);

export const pressKey = (action: EditorKey) =>
  document.dispatchEvent(
    new KeyboardEvent("keydown", {
      ...KEYS[action],
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );
