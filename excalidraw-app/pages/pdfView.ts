/**
 * Draws the pages of PDF files that are in view, one after the other: first
 * those with nothing on them yet, nearest to the middle, then sharper ones
 * where somebody zoomed in. What was seen last stays, up to a fixed amount of
 * memory. While the pen writes, nothing is drawn.
 */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { drawPdfPage, MissingPdfError, onPdfArrival } from "./pdfFiles";

import type { Page } from "./layout";
import type { PdfBackground } from "./pdfFiles";
import type { RenderTask } from "pdfjs-dist";

/** One picture of a whole page has at most so many pixels. */
const MAX_PAGE = 3_000_000;
/** All of them together: four bytes each. */
const BUDGET =
  ((navigator as { deviceMemory?: number }).deviceMemory ?? 4) >= 6
    ? 36_000_000
    : 18_000_000;
/** How long the view has to stand still for sharper pictures, in ms. */
const STILL = 180;

type Picture = { canvas: HTMLCanvasElement; scale: number; used: number };
type Shown = {
  page: Page;
  background: PdfBackground;
  key: string;
  failed: boolean;
  detail: (Rect & { canvas: HTMLCanvasElement; scale: number }) | null;
};
type Rect = { x: number; y: number; width: number; height: number };
type Job = { host: HTMLElement; shown: Shown; scale: number; part?: Rect };

const keyOf = ({ asset, number, rotation }: PdfBackground, width: number) =>
  `${asset}/${number}/${rotation}/${width}`;

export class PdfView {
  private shown = new Map<HTMLElement, Shown>();
  private pictures = new Map<string, Picture>();
  private running: { job: Job; task: RenderTask | null } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private movedAt = 0;
  private writing = false;
  private resume: (() => void) | null = null;
  private closed = false;
  private stopWaiting = onPdfArrival((id) => {
    this.shown.forEach((shown, host) => {
      if (shown.failed && shown.background.asset === id) {
        shown.failed = false;
        host.replaceChildren();
      }
    });
    this.next();
  });

  constructor(private api: ExcalidrawImperativeAPI, private missing: string) {
    window.addEventListener("pointerdown", this.onDown, true);
    window.addEventListener("pointerup", this.onUp, true);
    window.addEventListener("pointercancel", this.onUp, true);
  }

  close() {
    this.closed = true;
    this.stopWaiting();
    window.removeEventListener("pointerdown", this.onDown, true);
    window.removeEventListener("pointerup", this.onUp, true);
    window.removeEventListener("pointercancel", this.onUp, true);
    clearTimeout(this.timer!);
    this.running?.task?.cancel();
    this.shown.forEach((shown) => this.dropDetail(shown));
    this.pictures.forEach(({ canvas }) => free(canvas));
    this.pictures.clear();
    this.shown.clear();
  }

  /** Puts a page into `host`; returns how to take it out. */
  show(host: HTMLElement, page: Page) {
    const background = page.background as PdfBackground;
    const shown: Shown = {
      page,
      background,
      key: keyOf(background, page.width),
      failed: false,
      detail: null,
    };
    this.shown.set(host, shown);
    const picture = this.pictures.get(shown.key);
    if (picture) {
      host.replaceChildren(picture.canvas);
    }
    this.next();
    return () => {
      this.shown.delete(host);
      this.dropDetail(shown);
      host.replaceChildren();
      if (this.running?.job.host === host) {
        this.running.task?.cancel();
      }
    };
  }

  /** The view moved or zoomed. */
  moved() {
    this.movedAt = performance.now();
    this.next();
  }

  /** Pixels that are held, for measuring. */
  get pixels() {
    let sum = 0;
    this.pictures.forEach(
      ({ canvas }) => (sum += canvas.width * canvas.height),
    );
    return sum;
  }

  private onDown = (event: PointerEvent) => {
    if (event.pointerType === "pen") {
      this.writing = true;
    }
  };

  private onUp = (event: PointerEvent) => {
    if (event.pointerType === "pen") {
      this.writing = false;
      const resume = this.resume;
      this.resume = null;
      resume?.();
      this.next();
    }
  };

  private dropDetail(shown: Shown) {
    if (shown.detail) {
      shown.detail.canvas.remove();
      free(shown.detail.canvas);
      shown.detail = null;
    }
  }

  private pick(): Job | "later" | null {
    const { scrollX, scrollY, zoom, width, height } = this.api.getAppState();
    const needed = zoom.value * window.devicePixelRatio;
    const view: Rect = {
      x: -scrollX,
      y: -scrollY,
      width: width / zoom.value,
      height: height / zoom.value,
    };
    const middle = view.y + view.height / 2;
    const away = ({ page }: Shown) =>
      Math.max(page.y - middle, middle - page.y - page.height, 0);
    const pages = [...this.shown]
      .filter(([, shown]) => !shown.failed)
      .sort(([, a], [, b]) => away(a) - away(b));
    const whole = ({ page }: Shown) =>
      Math.min(needed, Math.sqrt(MAX_PAGE / (page.width * page.height)));

    for (const [host, shown] of pages) {
      if (!this.pictures.has(shown.key)) {
        return { host, shown, scale: whole(shown) };
      }
    }
    const still = performance.now() - this.movedAt >= STILL;
    for (const [host, shown] of pages) {
      const { page } = shown;
      const part = intersect(page, view);
      if (!part) {
        continue;
      }
      const { scale } = this.pictures.get(shown.key)!;
      if (whole(shown) > scale * 1.15) {
        return still ? { host, shown, scale: whole(shown) } : "later";
      }
      if (needed <= scale * 1.15) {
        this.dropDetail(shown);
      } else if (
        !shown.detail ||
        shown.detail.scale < needed / 1.15 ||
        !contains(shown.detail, part)
      ) {
        return still ? { host, shown, scale: needed, part } : "later";
      }
    }
    return null;
  }

  private next() {
    if (this.closed || this.running || this.writing) {
      return;
    }
    const job = this.pick();
    if (job === "later") {
      this.timer ??= setTimeout(() => {
        this.timer = null;
        this.next();
      }, STILL);
      return;
    }
    if (job) {
      void this.run(job);
    }
  }

  private async run(job: Job) {
    const { host, shown, scale, part } = job;
    const { page } = shown;
    const running: { job: Job; task: RenderTask | null } = { job, task: null };
    this.running = running;
    const canvas = document.createElement("canvas");
    const area = part ?? page;
    canvas.width = Math.max(1, Math.ceil(area.width * scale));
    canvas.height = Math.max(1, Math.ceil(area.height * scale));
    let kept = false;
    try {
      const task = await drawPdfPage(
        canvas,
        shown.background,
        page.width,
        scale,
        part && { x: part.x - page.x, y: part.y - page.y },
      );
      running.task = task;
      if (this.closed || this.shown.get(host) !== shown) {
        task.cancel();
      }
      task.onContinue = (go: () => void) => {
        if (this.writing) {
          this.resume = go;
        } else {
          go();
        }
      };
      await task.promise;
      if (this.closed || this.shown.get(host) !== shown) {
        return;
      }
      kept = true;
      // whole pixels, a little more than the page: squeezed into its size,
      // the browser would leave out a line of them, through the letters
      canvas.style.width = `${canvas.width / scale}px`;
      canvas.style.height = `${canvas.height / scale}px`;
      if (part) {
        this.dropDetail(shown);
        shown.detail = { ...part, canvas, scale };
        canvas.className = "mms-page__detail";
        canvas.style.left = `${part.x - page.x}px`;
        canvas.style.top = `${part.y - page.y}px`;
        host.append(canvas);
      } else {
        const before = this.pictures.get(shown.key);
        this.pictures.set(shown.key, {
          canvas,
          scale,
          used: performance.now(),
        });
        host.prepend(canvas);
        if (before) {
          before.canvas.remove();
          free(before.canvas);
        }
        this.makeRoom();
      }
    } catch (error: any) {
      if (error?.name !== "RenderingCancelledException") {
        shown.failed = true;
        if (!(error instanceof MissingPdfError)) {
          console.error(error);
        }
        const note = document.createElement("p");
        note.textContent = this.missing;
        host.replaceChildren(note);
      }
    } finally {
      if (!kept) {
        free(canvas);
      }
      this.running = null;
      this.next();
    }
  }

  private makeRoom() {
    const now = performance.now();
    const inView = new Set<string>();
    this.shown.forEach(({ key }) => {
      inView.add(key);
      const picture = this.pictures.get(key);
      if (picture) {
        picture.used = now;
      }
    });
    const old = [...this.pictures]
      .filter(([key]) => !inView.has(key))
      .sort(([, a], [, b]) => a.used - b.used);
    let { pixels } = this;
    for (const [key, { canvas }] of old) {
      if (pixels <= BUDGET) {
        break;
      }
      pixels -= canvas.width * canvas.height;
      free(canvas);
      this.pictures.delete(key);
    }
  }
}

/** Gives the memory back at once, not when it is collected. */
const free = (canvas: HTMLCanvasElement) => {
  canvas.width = canvas.height = 0;
};

const intersect = (a: Rect, b: Rect): Rect | null => {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
};

const contains = (a: Rect, b: Rect) =>
  a.x <= b.x + 0.5 &&
  a.y <= b.y + 0.5 &&
  a.x + a.width >= b.x + b.width - 0.5 &&
  a.y + a.height >= b.y + b.height - 0.5;
