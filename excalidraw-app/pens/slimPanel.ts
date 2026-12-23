/**
 * A tablet can be wider than the editor thinks tablets are: it would get the
 * desktop's panel, which covers the page, beside the pens. The editor has a
 * preference for its slim one; what somebody chose before is kept.
 */
import {
  loadDesktopUIModePreference,
  setDesktopUIMode,
} from "@excalidraw/common";

if (
  typeof window !== "undefined" &&
  window.matchMedia?.("(pointer: coarse)").matches &&
  !loadDesktopUIModePreference()
) {
  setDesktopUIMode("compact");
}
