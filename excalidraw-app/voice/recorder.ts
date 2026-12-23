/**
 * Records what is heard into the document, on the device. Every minute is
 * stored as a part of its own: a crash costs no more than the last one, and
 * an hour isn't written sixty times.
 */
import { newDocumentId } from "../documents/model";
import { getActiveDocument } from "../documents/session";
import { documentStore } from "../documents/store";

import { Clock } from "./timeline";

import type { DocumentMeta } from "../documents/model";
import type { Recording } from "./timeline";

const STORE_EVERY = 60_000;
/** shorter ones were a slip */
const SHORTEST = 500;

const TYPES = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const;

/** Changes the list of recordings of a document, wherever it is. */
export const changeRecordings = async (
  meta: DocumentMeta,
  change: (recordings: readonly Recording[]) => Recording[],
) => {
  await documentStore.update([meta.id], (stored) => ({
    voice: change(stored.voice ?? []),
  }));
  meta.voice = change(meta.voice ?? []);
};

export const recordingsOf = () => getActiveDocument()?.voice ?? [];

export type Recorder = {
  id: string;
  clock: Clock;
  pause(): void;
  resume(): void;
  /** Resolves when it is stored; null if it was too short to keep. */
  stop(): Promise<Recording | null>;
};

/** Fails with the browser's error if there is no microphone, or no leave. */
export const startRecording = async (
  title: string,
  onEnded: () => void,
): Promise<Recorder> => {
  const meta = getActiveDocument()!;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: true },
  });
  const type = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, {
    mimeType: type,
    audioBitsPerSecond: 48_000,
  });
  const recording: Recording = {
    id: newDocumentId(),
    title,
    createdAt: Date.now(),
    duration: 0,
    type: recorder.mimeType.split(";")[0],
  };
  /** what isn't stored yet */
  const heard: Blob[] = [];
  let stored = 0;
  let writing: Promise<unknown> = Promise.resolve();
  let listed = false;

  const store = () => {
    const now = { ...recording, duration: Math.round(clock.time) };
    const done = writing.then(async () => {
      const count = heard.length;
      if (count) {
        const blob = new Blob(heard, { type: recorder.mimeType });
        const { id, createdAt } = recording;
        await documentStore.putPart({ id, blob, createdAt }, stored);
        stored++;
        heard.splice(0, count);
      }
      await changeRecordings(meta, (all) =>
        listed
          ? all.map((other) => (other.id === now.id ? now : other))
          : [...all, now],
      );
      listed = true;
    });
    // after a full disk, the next one tries again with all that is missing
    writing = done.catch(() => {});
    return done.then(() => now);
  };

  recorder.ondataavailable = ({ data }) => {
    if (data.size) {
      heard.push(data);
    }
    if (recorder.state === "recording" && heard.length) {
      store().catch((error) => console.error(error));
    }
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  recorder.start(STORE_EVERY);
  const clock = new Clock();
  // the microphone was unplugged, or a call came
  stream.getAudioTracks()[0].onended = onEnded;

  return {
    id: recording.id,
    clock,
    pause: () => {
      if (recorder.state === "recording") {
        recorder.pause();
        clock.pause();
      }
    },
    resume: () => {
      if (recorder.state === "paused") {
        recorder.resume();
        clock.resume();
      }
    },
    stop: async () => {
      clock.pause();
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      await stopped;
      stream.getTracks().forEach((track) => track.stop());
      return clock.time < SHORTEST || !(stored || heard.length)
        ? null
        : store();
    },
  };
};

/** Its file goes with the next cleaning, once nothing names it. */
export const removeRecording = (id: string) =>
  changeRecordings(getActiveDocument()!, (all) =>
    all.filter((recording) => recording.id !== id),
  );

export const renameRecording = (id: string, title: string) =>
  changeRecordings(getActiveDocument()!, (all) =>
    all.map((recording) =>
      recording.id === id ? { ...recording, title } : recording,
    ),
  );

/** Ready to play from any moment. */
const openAudio = async (blob: Blob) => {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.preload = "auto";
  await new Promise<void>((resolve, reject) => {
    audio.onloadedmetadata = () => resolve();
    audio.onerror = () => reject(new Error("The recording can't be played"));
  }).catch((error) => {
    URL.revokeObjectURL(url);
    throw error;
  });
  if (!Number.isFinite(audio.duration)) {
    // recorded files don't say how long they are, until read to the end
    await new Promise<void>((resolve) => {
      audio.ondurationchange = () => {
        if (Number.isFinite(audio.duration)) {
          resolve();
        }
      };
      window.setTimeout(resolve, 4000);
      audio.currentTime = 1e9;
    });
    audio.ondurationchange = null;
    audio.currentTime = 0;
  }
  return {
    audio,
    close: () => {
      audio.pause();
      audio.removeAttribute("src");
      URL.revokeObjectURL(url);
    },
  };
};

export const loadRecording = async (id: string) => {
  const asset = await documentStore.loadAsset(id);
  if (!asset) {
    throw new Error("The recording isn't on this device");
  }
  return openAudio(asset.blob);
};

/** An audio file from elsewhere, beside what was recorded here. */
export const addAudioFile = async (file: File) => {
  const meta = getActiveDocument()!;
  // not the file itself: it may change or go
  const blob = new Blob([await file.arrayBuffer()], { type: file.type });
  const { audio, close } = await openAudio(blob);
  const { duration } = audio;
  close();
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("The file doesn't say how long it is");
  }
  const recording: Recording = {
    id: newDocumentId(),
    title: file.name.replace(/\.[^.]+$/, "").slice(0, 120) || "?",
    createdAt: Date.now(),
    duration: Math.round(duration * 1000),
    type: file.type,
  };
  await documentStore.putAsset({
    id: recording.id,
    blob,
    createdAt: recording.createdAt,
  });
  await changeRecordings(meta, (all) => [...all, recording]);
};
