/**
 * The experiments with a known outcome, played beside the server: they may
 * take a minute, and nobody else has to wait for that.
 */
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";

import { validateAll } from "./scene-model.mjs";

/** ms after which one is told to ask again: clients give up at 60 s */
const PATIENCE = 25_000;

/** what they gave: the same each time, so reckoned once */
const reckoned = new Map();
/** one after the other, so that a processor is left */
let last = Promise.resolve();

const play = (fine, mechanism) =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { fine, mechanism },
    });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () =>
      reject(new Error("The experiments were stopped")),
    );
  });

export const proofsOf = async (fine, mechanism, patience = PATIENCE) => {
  const key = `${fine} ${mechanism ?? ""}`;
  if (!reckoned.has(key)) {
    const result = last.then(() => play(fine, mechanism));
    last = result.catch(() => reckoned.delete(key));
    reckoned.set(key, result);
  }
  let timer;
  const running = new Promise((resolve) => {
    timer = setTimeout(resolve, patience, {
      status: "running",
      next: "Ask again with the same values in half a minute.",
    });
  });
  try {
    return await Promise.race([reckoned.get(key), running]);
  } finally {
    clearTimeout(timer);
  }
};

if (!isMainThread && workerData?.fine) {
  parentPort.postMessage(validateAll(workerData.fine, workerData.mechanism));
}
