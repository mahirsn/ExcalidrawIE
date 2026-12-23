/** Says for a moment whether a thing was put in its place. */
import type { Dropped, Unit } from "./play";

/** how long it is seen, in ms */
const SAYING = 900;

export const say = (
  container: HTMLElement,
  { box }: Unit,
  how: Dropped,
  at: { dx: number; dy: number },
  {
    scrollX,
    scrollY,
    zoom,
  }: { scrollX: number; scrollY: number; zoom: number },
  labels = { right: "✓", wrong: "✕" },
) => {
  if (how === "free") {
    return;
  }
  const { x1, y1, x2, y2 } = box;
  const mark = document.createElement("div");
  mark.className = `mms-behavior-mark is-${how}`;
  mark.setAttribute("role", "status");
  mark.textContent = how === "right" ? "✓" : "✕";
  mark.setAttribute("aria-label", labels[how]);
  mark.style.left = `${(x1 + at.dx + scrollX) * zoom}px`;
  mark.style.top = `${(y1 + at.dy + scrollY) * zoom}px`;
  mark.style.width = `${(x2 - x1) * zoom}px`;
  mark.style.height = `${(y2 - y1) * zoom}px`;
  container.append(mark);
  window.setTimeout(() => mark.remove(), SAYING);
};
