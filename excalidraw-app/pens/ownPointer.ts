/**
 * While a pen draws, a hand may lie on the screen. The editor ends a stroke
 * where any pointer is lifted, and draws where any moves: what others do is
 * kept from the stroke. The canvas still hears of them, and counts them.
 */
export const keepToPointer = (pointerId: number) => {
  const onOther = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) {
      // the stroke listens on the window, which comes last
      event.stopPropagation();
    }
  };
  const stop = (event: PointerEvent) => {
    if (event.pointerId === pointerId) {
      document.removeEventListener("pointermove", onOther);
      document.removeEventListener("pointerup", onOther);
      window.removeEventListener("pointerup", stop, true);
      window.removeEventListener("pointercancel", stop, true);
    }
  };
  document.addEventListener("pointermove", onOther);
  document.addEventListener("pointerup", onOther);
  window.addEventListener("pointerup", stop, true);
  window.addEventListener("pointercancel", stop, true);
};
