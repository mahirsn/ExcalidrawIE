/**
 * The document a simulation runs in.
 *
 * Imported HTML is untrusted. Isolation comes from the iframe sandbox
 * (`allow-scripts` only, never `allow-same-origin`): the frame gets an
 * opaque origin, so it can't reach the app's storage, cookies or DOM. The
 * CSP below is defence in depth: no network, no nested frames, no forms.
 */

export const SIM_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' blob: data:",
  "style-src 'unsafe-inline' blob: data:",
  "img-src blob: data:",
  "font-src blob: data:",
  "media-src blob: data:",
  "worker-src blob: data:",
  "connect-src 'none'",
  "frame-src 'none'",
  "child-src blob: data:",
  "object-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "manifest-src 'none'",
].join("; ");

/** Only scripts. No same-origin, popups, forms, modals, downloads, top-nav. */
export const SIM_SANDBOX = "allow-scripts";

/** Powerful features are denied (Permissions Policy). */
export const SIM_ALLOW = [
  "accelerometer",
  "ambient-light-sensor",
  "autoplay",
  "bluetooth",
  "camera",
  "clipboard-read",
  "clipboard-write",
  "display-capture",
  "encrypted-media",
  "fullscreen",
  "geolocation",
  "gyroscope",
  "hid",
  "magnetometer",
  "microphone",
  "midi",
  "payment",
  "picture-in-picture",
  "publickey-credentials-get",
  "screen-wake-lock",
  "serial",
  "usb",
  "web-share",
  "xr-spatial-tracking",
]
  .map((feature) => `${feature} 'none'`)
  .join("; ");

/** Sent to the frame as `{ type, paused }`. */
export const SIM_PAUSE_MESSAGE = "mms:simulation:pause";

/**
 * Cooperative pause, installed before the simulation's own code: a paused
 * simulation keeps its last frame without using the CPU. It saves work and
 * is no security boundary (the simulation could undo it).
 */
const PAUSE_SCRIPT = `(() => {
  const raf = window.requestAnimationFrame.bind(window);
  const caf = window.cancelAnimationFrame.bind(window);
  const timeout = window.setTimeout.bind(window);
  const interval = window.setInterval.bind(window);
  const clear = window.clearTimeout.bind(window);
  let paused = false;
  let warmup = 10; // a simulation paused from the start still draws once
  let nextId = -1;
  const frames = new Map();
  const timers = new Map();
  window.requestAnimationFrame = (cb) => {
    if (paused && warmup-- <= 0) { frames.set(nextId, cb); return nextId--; }
    return raf(cb);
  };
  window.cancelAnimationFrame = (id) => { if (!frames.delete(id)) caf(id); };
  window.setTimeout = (cb, ms, ...args) => {
    if (typeof cb !== "function") return timeout(cb, ms);
    const id = timeout(() => { paused ? timers.set(id, () => cb(...args)) : cb(...args); }, ms);
    return id;
  };
  window.setInterval = (cb, ms, ...args) =>
    typeof cb === "function" ? interval(() => { if (!paused) cb(...args); }, ms) : interval(cb, ms);
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); clear(id); };
  const style = document.createElement("style");
  style.textContent = "*,*::before,*::after{animation-play-state:paused!important}";
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.data?.type !== "${SIM_PAUSE_MESSAGE}") return;
    if (event.data.paused === paused) return;
    paused = event.data.paused === true;
    if (paused) {
      document.documentElement.appendChild(style);
      document.querySelectorAll("video,audio").forEach((media) => media.pause());
      return;
    }
    style.remove();
    const cbs = [...frames.values()];
    const due = [...timers.values()];
    frames.clear();
    timers.clear();
    cbs.forEach((cb) => raf(cb));
    due.forEach((cb) => timeout(cb, 0));
  });
})();`;

const escapeAttr = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

const DOCTYPE_RE = /^\s*(<!doctype[^>]*>)/i;

/** Plain SVG source is wrapped into a minimal HTML document. */
export const svgToHtml = (svg: string) =>
  `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;display:flex;align-items:center;justify-content:center;background:transparent}svg{width:100%;height:100%;display:block}</style></head><body>${svg}</body></html>`;

export const buildSimSrcDoc = (html: string) => {
  const head = [
    '<meta charset="utf-8">',
    // the same scheme as the canvas: a mismatch paints an opaque backdrop
    // behind the frame, and simulations without a background need none
    '<meta name="color-scheme" content="light">',
    `<meta http-equiv="Content-Security-Policy" content="${escapeAttr(
      SIM_CSP,
    )}">`,
    `<script>${PAUSE_SCRIPT}</script>`,
  ].join("");
  // keep the document's own doctype first (else it renders in quirks mode)
  const match = html.match(DOCTYPE_RE);
  if (match) {
    return `${match[1]}${head}${html.slice(match[0].length)}`;
  }
  return `<!DOCTYPE html>${head}${html}`;
};
