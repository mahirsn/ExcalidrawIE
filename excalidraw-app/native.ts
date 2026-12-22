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

/** Asks where to, and saves. */
const saveFile = async (blob: Blob, name: string) => {
  for (let at = 0; at === 0 || at < blob.size; at += CHUNK) {
    await call("write", {
      data: await toBase64(blob.slice(at, at + CHUNK)),
      append: at > 0,
    });
  }
  await call("save", {
    name,
    type: blob.type.split(";")[0] || "application/octet-stream",
  });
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
