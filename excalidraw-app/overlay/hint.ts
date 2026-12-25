/**
 * What a button is for, for a finger or a pen that rests on it: a mouse is
 * told by the browser. The tap that ends it does nothing else.
 */
const LONG = 500;
/** px that a finger may move while it rests */
const STILL = 10;

let timer = 0;
let hint: HTMLElement | null = null;
let begun: [number, number] = [0, 0];
/** it was seen during this press, wherever the finger went since */
let wasShown = false;
/** takes back what waits for the tap that ends a press */
let forget = () => {};

const end = () => {
  window.clearTimeout(timer);
  hint?.remove();
  hint = null;
};

const show = (button: HTMLElement, text: string) => {
  const editor = button.closest(".excalidraw");
  if (!editor) {
    return;
  }
  wasShown = true;
  hint = document.createElement("div");
  hint.className = "mms-hint";
  hint.textContent = text;
  editor.append(hint);
  const own = hint.getBoundingClientRect();
  const { left, right, top, bottom } = button.getBoundingClientRect();
  const all = editor.getBoundingClientRect();
  const x = (left + right - own.width) / 2;
  // above the finger, that would cover it below
  const y = top - own.height - 12;
  hint.style.left = `${
    Math.min(all.right - own.width - 8, Math.max(all.left + 8, x)) - all.left
  }px`;
  hint.style.top = `${(y > all.top + 8 ? y : bottom + 12) - all.top}px`;
  navigator.vibrate?.(10);
};

/** Until it is called: for all buttons of ours below `root`. */
export const showHints = (root: HTMLElement) => {
  const onDown = (event: PointerEvent) => {
    end();
    forget();
    wasShown = false;
    const button = (event.target as Element).closest?.<HTMLElement>(
      '[class*="mms-"] button[title], button[class*="mms-"][title]',
    );
    if (!button || event.pointerType === "mouse") {
      return;
    }
    begun = [event.clientX, event.clientY];
    timer = window.setTimeout(() => show(button, button.title), LONG);
  };
  const onMove = ({ clientX, clientY }: PointerEvent) => {
    if (Math.hypot(clientX - begun[0], clientY - begun[1]) > STILL) {
      end();
    }
  };
  const onUp = () => {
    if (wasShown) {
      const swallow = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
      };
      root.addEventListener("click", swallow, { capture: true, once: true });
      forget = () => root.removeEventListener("click", swallow, true);
      window.setTimeout(forget, 300);
    }
    end();
  };
  /** it would open the browser's own menu, or select the word */
  const onMenu = (event: Event) => {
    if (hint) {
      event.preventDefault();
    }
  };
  root.addEventListener("pointerdown", onDown, true);
  root.addEventListener("pointermove", onMove, true);
  root.addEventListener("pointerup", onUp, true);
  root.addEventListener("pointercancel", end, true);
  root.addEventListener("contextmenu", onMenu, true);
  return () => {
    end();
    root.removeEventListener("pointerdown", onDown, true);
    root.removeEventListener("pointermove", onMove, true);
    root.removeEventListener("pointerup", onUp, true);
    root.removeEventListener("pointercancel", end, true);
    root.removeEventListener("contextmenu", onMenu, true);
  };
};
