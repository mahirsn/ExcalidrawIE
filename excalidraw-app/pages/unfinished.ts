/**
 * A PDF whose pages are being added is noted in the document, so that it goes
 * on when the app was ended meanwhile, as Android does with one in the
 * background.
 */
import { getActiveDocument } from "../documents/session";
import { documentStore } from "../documents/store";

/** the drawing is saved a moment after it changes */
const SAVED_AFTER = 2000;

const note = async (id: string, adding: string | null) => {
  try {
    await documentStore.update([id], () => ({ adding }));
  } catch (error) {
    console.error(error); // then it only doesn't go on by itself
  }
};

/** Returns what to call at the end, and whether the pages are there. */
export const noteAdding = async (asset: string) => {
  const meta = getActiveDocument();
  if (!meta) {
    return () => {};
  }
  await note(meta.id, asset);
  return (added: boolean) => {
    window.setTimeout(() => void note(meta.id, null), added ? SAVED_AFTER : 0);
  };
};

/** The PDF to go on with: once, as it may be what ended the app. */
export const takeUnfinished = async () => {
  const meta = getActiveDocument();
  const asset = meta?.adding;
  if (!asset) {
    return null;
  }
  meta.adding = null;
  await note(meta.id, null);
  return asset;
};
