/**
 * The Android app (mobile/, MmsAppPlugin). Only the page itself can reach
 * it: Capacitor's bridge answers the app's origin in the main frame, which
 * simulations are not.
 */
type Bridge = {
  isNativePlatform(): boolean;
  nativePromise<T>(
    plugin: string,
    method: string,
    options?: object,
  ): Promise<T>;
  addListener(
    plugin: string,
    event: string,
    listener: (data: any) => void,
  ): { remove(): void };
};

const PLUGIN = "MmsApp";

const bridge = () => {
  const capacitor = (window as { Capacitor?: Bridge }).Capacitor;
  return capacitor?.isNativePlatform?.() ? capacitor : null;
};

export const isNativeApp = () => bridge() !== null;

const call = <T>(method: string, options: object = {}) => {
  const native = bridge();
  return native
    ? native.nativePromise<T>(PLUGIN, method, options)
    : Promise.reject(new Error("Not in the app"));
};

export const getAppVersion = async () =>
  (await call<{ version: string }>("getInfo")).version;

export const getLatestVersion = async () =>
  (await call<{ version: string }>("getLatest")).version;

/** Downloads the newest release and opens Android's installer. */
export const installUpdate = async (onProgress: (percent: number) => void) => {
  const listener = bridge()?.addListener(PLUGIN, "progress", (data) =>
    onProgress(data.percent),
  );
  try {
    await call("installUpdate");
  } finally {
    listener?.remove();
  }
};

/** How the app holds still while there is a note to write on. */
export type WritingSettings = {
  /** Android's bar at the bottom; a swipe from the edge shows it */
  hideBar: boolean;
  /** the first of two steps back only asks */
  holdBack: boolean;
};

const WRITING_KEY = "mms-writing";

export const loadWritingSettings = (): WritingSettings => {
  let saved: Partial<WritingSettings> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(WRITING_KEY) ?? "null");
  } catch {
    // as if nothing was chosen
  }
  return {
    hideBar: saved?.hideBar === true,
    holdBack: saved?.holdBack === true,
  };
};

export const saveWritingSettings = (settings: WritingSettings) => {
  try {
    localStorage.setItem(WRITING_KEY, JSON.stringify(settings));
  } catch {
    // a full storage only costs the choice
  }
};

/** With a note open, or without one. */
export const setWriting = (writing: boolean, askAgain: string) => {
  if (isNativeApp()) {
    const { hideBar, holdBack } = loadWritingSettings();
    call("setWriting", {
      hideBar: writing && hideBar,
      askAgain: writing && holdBack ? askAgain : "",
    }).catch((error) => console.error(error));
  }
};

/** Android's bar at the top, with the clock; a swipe from the edge shows it. */
export const setFullScreen = (full: boolean) => {
  call("setFullScreen", { full }).catch((error) => console.error(error));
};

/** What an S Pen away from the screen asks for; returns what ends it. */
export const hearPenRemote = (listener: (action: string) => void) => {
  const heard = bridge()?.addListener(PLUGIN, "pen", (data) =>
    listener(String(data?.action)),
  );
  return () => heard?.remove();
};

const CHUNK = 3 * 256 * 1024;

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      resolve(url.slice(url.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Hands the app a file, for `save` or `share`. */
const write = async (blob: Blob) => {
  for (let at = 0; at === 0 || at < blob.size; at += CHUNK) {
    await call("write", {
      data: await toBase64(blob.slice(at, at + CHUNK)),
      append: at > 0,
    });
  }
};

const describe = (blob: Blob, name: string) => ({
  name,
  type: blob.type.split(";")[0] || "application/octet-stream",
});

/** Asks where to, and saves. */
const saveFile = async (blob: Blob, name: string) => {
  await write(blob);
  await call("save", describe(blob, name));
};

/** Android's list of apps to send a file with. */
const shareNatively = async (blob: Blob, name: string) => {
  await write(blob);
  await call("share", describe(blob, name));
};

/** Whether files of this kind can be sent to other apps from here. */
export const canShare = (type: string) =>
  isNativeApp() ||
  !!navigator.canShare?.({ files: [new File([], "a", { type })] });

/** Returns whether it was offered to other apps. */
export const shareFile = async (blob: Blob, name: string) => {
  if (isNativeApp()) {
    await shareNatively(blob, name);
    return true;
  }
  try {
    await navigator.share({
      files: [new File([blob], name, { type: blob.type })],
    });
    return true;
  } catch (error: any) {
    // closed again; else the browser found the tap too long ago
    return error?.name === "AbortError";
  }
};

/**
 * Android's WebView ignores downloads of files made by the page, which is
 * how the editor saves drawings and pictures, so the app saves them.
 */
export const saveDownloadsNatively = () => {
  if (!isNativeApp()) {
    return;
  }
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!this.download || !/^(blob|data):/.test(this.href)) {
      click.call(this);
      return;
    }
    const { href, download } = this;
    void fetch(href)
      .then((response) => response.blob())
      .then((blob) => saveFile(blob, download))
      .catch((error) => console.error(error));
  };
};
