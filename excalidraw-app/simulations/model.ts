import type {
  ExcalidrawElement,
  ExcalidrawEmbeddableElement,
} from "@excalidraw/element/types";

/**
 * A simulation is an ordinary `embeddable` element (no new element type).
 * Its `link` is an internal identifier on a reserved, never-resolving host
 * (`.invalid`, RFC 6761), so even if it were opened as a URL, nothing would
 * leave the device. The untrusted source lives in `customData`, which the
 * editor saves, exports and restores untouched.
 */
export const SIM_LINK_PREFIX = "https://sim.mmsnotes.invalid/";

/** Larger sources are refused at import. */
export const MAX_SIMULATION_SOURCE_BYTES = 5 * 1024 * 1024;

export type SimulationFormat = "html" | "svg";

export type SimulationData = {
  kind: "simulation";
  v: 1;
  title: string;
  /** "svg" sources are wrapped into HTML at render time */
  format: SimulationFormat;
  source: string;
};

export type SimulationElement = ExcalidrawEmbeddableElement & {
  customData: {
    simulation: SimulationData;
    /** stopped by the user */
    paused?: boolean;
    /** locked by the eraser guard, not by the user */
    eraserLock?: true;
  };
};

export const simLink = (id: string) => `${SIM_LINK_PREFIX}${id}`;

export const isSimLink = (url: string | null | undefined) =>
  !!url && url.startsWith(SIM_LINK_PREFIX);

export const isSimulationElement = (
  el: ExcalidrawElement | null | undefined,
): el is SimulationElement =>
  !!el &&
  el.type === "embeddable" &&
  isSimLink(el.link) &&
  el.customData?.simulation?.kind === "simulation" &&
  typeof el.customData.simulation.source === "string";

const looksLikeSvg = (text: string) =>
  /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(text);

/**
 * Recognises simulation source in pasted or imported text: whole HTML
 * documents, bare SVG, or fragments that clearly carry markup/code to run.
 * Plain prose returns null (it stays ordinary text on the canvas).
 */
export const detectSimulationSource = (
  text: string,
): { format: SimulationFormat; source: string } | null => {
  const trimmed = text.trim();
  if (looksLikeSvg(trimmed)) {
    return { format: "svg", source: trimmed };
  }
  if (/^(<!--[\s\S]*?-->\s*)*(<!doctype html|<html[\s>])/i.test(trimmed)) {
    return { format: "html", source: trimmed };
  }
  if (
    /^<(script|canvas|style|div|body|main|section|svg|p|h[1-6])[\s>]/i.test(
      trimmed,
    ) &&
    /<\/\w+>\s*$/.test(trimmed)
  ) {
    return { format: "html", source: trimmed };
  }
  return null;
};

const decodeEntities = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");

export const titleFromSource = (source: string, fallback: string) => {
  const raw =
    source.match(/<title[^>]*>([^<]{1,120})<\/title>/i)?.[1] ??
    source.match(/<h1[^>]*>([^<]{1,120})<\/h1>/i)?.[1];
  const title = raw ? decodeEntities(raw).replace(/\s+/g, " ").trim() : "";
  return title.slice(0, 80) || fallback;
};

export const byteLength = (s: string) => new Blob([s]).size;

export type ImportResult =
  | { ok: true; data: SimulationData }
  | { ok: false; reason: "empty" | "too-large" | "unsupported" };

/** Builds simulation data from text (paste, file contents). */
export const simulationFromText = (
  text: string,
  fallbackTitle: string,
  formatHint?: SimulationFormat,
): ImportResult => {
  if (!text.trim()) {
    return { ok: false, reason: "empty" };
  }
  if (byteLength(text) > MAX_SIMULATION_SOURCE_BYTES) {
    return { ok: false, reason: "too-large" };
  }
  const detected =
    detectSimulationSource(text) ??
    (formatHint ? { format: formatHint, source: text.trim() } : null);
  if (!detected) {
    return { ok: false, reason: "unsupported" };
  }
  return {
    ok: true,
    data: {
      kind: "simulation",
      v: 1,
      format: detected.format,
      source: detected.source,
      title: titleFromSource(detected.source, fallbackTitle),
    },
  };
};

const SIM_FILE_RE = /\.(html?|svg)$/i;

export const isSimulationFile = (file: File) =>
  SIM_FILE_RE.test(file.name) ||
  file.type === "text/html" ||
  file.type === "image/svg+xml";

/** `Blob.text()` with a fallback for older engines. */
const readText = (file: Blob): Promise<string> =>
  typeof file.text === "function"
    ? file.text()
    : new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });

export const simulationFromFile = async (file: File): Promise<ImportResult> => {
  if (file.size > MAX_SIMULATION_SOURCE_BYTES) {
    return { ok: false, reason: "too-large" };
  }
  const isSvg = /\.svg$/i.test(file.name) || file.type === "image/svg+xml";
  return simulationFromText(
    await readText(file),
    file.name.replace(SIM_FILE_RE, "") || "Simulation",
    isSvg ? "svg" : "html",
  );
};
