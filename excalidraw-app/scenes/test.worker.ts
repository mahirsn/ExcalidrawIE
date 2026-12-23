/** Plays a copy of a scene beside the app, so that nobody waits for it. */
import { measure } from "./measure";

self.onmessage = ({ data }: MessageEvent) => {
  try {
    self.postMessage({ measured: measure(data.parts, data) });
  } catch (error: any) {
    self.postMessage({ error: String(error?.message ?? error) });
  }
};
