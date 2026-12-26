/**
 * Voice recordings of a note: recorded on the device while one writes, and
 * played with the writing. What was written later is pale until its moment
 * comes, the view goes along, and a tap on ink goes to when it was written.
 */
import {
  CloseIcon,
  microphoneIcon,
  PlusIcon,
  TrashIcon,
} from "@excalidraw/excalidraw/components/icons";
import { MainMenu } from "@excalidraw/excalidraw/index";
import { useEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type {
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
} from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { atom, useAtom, useSetAtom } from "../app-jotai";
import { usesDocuments } from "../documents/session";
import { useHostSlot } from "../hostSlot";
import { isOnTape, watchTaps } from "../pens/tape";
import { overrideRender } from "../renderOverrides";
import { inkWidth } from "../shapes/ink";

import {
  backIcon,
  forwardIcon,
  listIcon,
  pauseIcon,
  playIcon,
  recordIcon,
  stopIcon,
} from "./icons";
import { useVoiceMessages } from "./messages";
import {
  addAudioFile,
  loadRecording,
  recordingsOf,
  removeRecording,
  renameRecording,
  startRecording,
} from "./recorder";
import { clockText, markOf, replayAt } from "./timeline";

import "./voice.scss";

import type { Recorder } from "./recorder";
import type { Recording } from "./timeline";

/** what is written later, in percent */
const PALE = 18;
const SPEEDS = [1, 1.25, 1.5, 2, 0.75] as const;
const SKIP = 10_000;
/** the view stays where somebody moved it, for so long, in ms */
const LEFT_ALONE = 5000;
/** a finger is near enough to ink, in screen pixels */
const NEAR = 10;

const openAtom = atom(false);

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

const isInk = <T extends ExcalidrawElement>(
  element: T,
): element is T & ExcalidrawFreeDrawElement => element.type === "freedraw";

/** Pales what was written after a moment of a recording. */
const showMoment = (
  api: ExcalidrawImperativeAPI,
  recording: string,
  time: number,
) => {
  const { later, last } = replayAt(api.getSceneElements(), recording, time);
  overrideRender(
    api,
    "voice",
    new Map(
      later.map(({ id, opacity }) => [id, { opacity: (opacity * PALE) / 100 }]),
    ),
  );
  return { pale: later.length, last };
};

const bringIntoView = (
  api: ExcalidrawImperativeAPI,
  { x, y, width, height }: ExcalidrawElement,
) => {
  const state = api.getAppState();
  const zoom = state.zoom.value;
  const left = (x + state.scrollX) * zoom;
  const top = (y + state.scrollY) * zoom;
  const inside =
    left + width * zoom > 0 &&
    left < state.width &&
    top > 100 &&
    top + Math.min(height * zoom, 100) < state.height - 160;
  if (!inside) {
    api.updateScene({
      appState: {
        ...(left + width * zoom <= 0 || left >= state.width
          ? { scrollX: state.width / 2 / zoom - x - width / 2 }
          : null),
        scrollY: state.height / 3 / zoom - y,
      } as Pick<typeof state, "scrollX" | "scrollY">,
    });
  }
};

const useNow = (running: boolean) => {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (running) {
      const timer = window.setInterval(() => setTick((tick) => tick + 1), 250);
      return () => window.clearInterval(timer);
    }
  }, [running]);
};

const Player = ({
  api,
  recording,
  onBack,
}: {
  api: ExcalidrawImperativeAPI;
  recording: Recording;
  onBack: () => void;
}) => {
  const m = useVoiceMessages();
  const [loaded, setLoaded] = useState<HTMLAudioElement | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [title, setTitle] = useState(recording.title);
  const { id } = recording;
  const movedAt = useRef(-Infinity);
  const seekRef = useRef<(ms: number) => void>(() => {});

  useEffect(() => {
    let closed = false;
    let close = () => {};
    let pale = -1;
    let frame = 0;
    const show = (ms: number, force = false) => {
      const next = replayAt(api.getSceneElements(), id, ms).later.length;
      if (next !== pale || force) {
        const { last } = showMoment(api, id, ms);
        if (last && performance.now() - movedAt.current > LEFT_ALONE) {
          bringIntoView(api, last);
        }
        pale = next;
      }
      setTime(ms);
    };
    const onMoved = () => {
      movedAt.current = performance.now();
    };
    loadRecording(id).then(
      (file) => {
        if (closed) {
          file.close();
          return;
        }
        close = file.close;
        const { audio } = file;
        const follow = () => {
          show(audio.currentTime * 1000);
          frame = audio.paused ? 0 : requestAnimationFrame(follow);
        };
        audio.onplay = () => {
          setPlaying(true);
          frame ||= requestAnimationFrame(follow);
        };
        audio.onpause = () => setPlaying(false);
        audio.onseeked = () => show(audio.currentTime * 1000);
        audio.onended = () => show(Infinity);
        seekRef.current = (ms) => {
          movedAt.current = -Infinity;
          audio.currentTime = Math.max(0, ms) / 1000;
        };
        setLoaded(audio);
        show(0);
        void audio.play().catch(() => setPlaying(false));
      },
      (error) => {
        console.error(error);
        if (!closed) {
          api.setToast({ message: m.cantPlay, duration: 5000 });
          onBack();
        }
      },
    );
    window.addEventListener("pointerdown", onMoved, true);
    window.addEventListener("wheel", onMoved, true);
    const stopTaps = watchTaps(api, (x, y) => {
      const near = NEAR / api.getAppState().zoom.value;
      const ink = api
        .getSceneElements()
        .findLast(
          (element) =>
            isInk(element) &&
            markOf(element)?.[0] === id &&
            isOnTape(element, [x, y], inkWidth(element) / 2 + near),
        );
      const mark = ink && markOf(ink);
      if (mark) {
        // a little before, to hear what led to it
        seekRef.current(mark[1] - 1000);
      }
    });
    return () => {
      closed = true;
      cancelAnimationFrame(frame);
      stopTaps();
      window.removeEventListener("pointerdown", onMoved, true);
      window.removeEventListener("wheel", onMoved, true);
      close();
      if (!api.isDestroyed) {
        overrideRender(api, "voice", null);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, id]);

  const shown = Math.min(time, recording.duration);
  return (
    <>
      <div className="mms-voice__row">
        <button
          type="button"
          title={m.toList}
          aria-label={m.toList}
          onClick={onBack}
        >
          {listIcon}
        </button>
        <input
          type="text"
          aria-label={m.rename}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => {
            const name = title.trim();
            if (name && name !== recording.title) {
              void renameRecording(id, name);
            }
          }}
        />
        <button
          type="button"
          title={m.speed}
          className="mms-voice__speed"
          onClick={() => {
            const next =
              SPEEDS[(SPEEDS.indexOf(speed as 1) + 1) % SPEEDS.length];
            setSpeed(next);
            if (loaded) {
              loaded.playbackRate = next;
            }
          }}
        >
          {speed}×
        </button>
      </div>
      <div className="mms-voice__row">
        <button
          type="button"
          title={m.back}
          aria-label={m.back}
          disabled={!loaded}
          onClick={() => seekRef.current(shown - SKIP)}
        >
          {backIcon}
        </button>
        <button
          type="button"
          className="is-main"
          title={playing ? m.pause : m.play}
          aria-label={playing ? m.pause : m.play}
          disabled={!loaded}
          onClick={() => (playing ? loaded!.pause() : void loaded!.play())}
        >
          {playing ? pauseIcon : playIcon}
        </button>
        <button
          type="button"
          title={m.forward}
          aria-label={m.forward}
          disabled={!loaded}
          onClick={() =>
            seekRef.current(Math.min(recording.duration, shown + SKIP))
          }
        >
          {forwardIcon}
        </button>
        <input
          type="range"
          aria-label={m.seek}
          min={0}
          max={recording.duration}
          step={100}
          value={shown}
          disabled={!loaded}
          onChange={(event) => seekRef.current(Number(event.target.value))}
        />
        <span>
          {clockText(shown)} / {clockText(recording.duration)}
        </span>
      </div>
    </>
  );
};

const VoicePanel = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const slot = useHostSlot("mms-voice-slot", place);
  const m = useVoiceMessages();
  const [open, setOpen] = useAtom(openAtom);
  const [recorder, setRecorder] = useState<Recorder | null>(null);
  const recorderRef = useRef(recorder);
  recorderRef.current = recorder;
  const [starting, setStarting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [paused, setPaused] = useState(false);
  const [playing, setPlaying] = useState<Recording | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  // the list is the document's, which doesn't tell when it changes
  const [, showList] = useReducer((count: number) => count + 1, 0);
  useNow(!!recorder && !paused);
  const toast = (message: string) =>
    api.setToast({ message, duration: 5000, closable: true });

  // ink written meanwhile knows when
  useEffect(
    () =>
      api.onPointerDown((tool) => {
        const { current } = recorderRef;
        if (tool.type !== "freedraw" || !current || current.clock.paused) {
          return;
        }
        const stroke = api.getSceneElements().findLast(isInk);
        if (stroke?.points.length === 1) {
          api.mutateElement(stroke, {
            customData: {
              ...stroke.customData,
              mmsVoice: [current.id, Math.round(current.clock.time)],
            },
          });
        }
      }),
    [api],
  );

  // leaving the note keeps what was recorded
  useEffect(
    () => () => {
      recorderRef.current?.stop().catch((error) => console.error(error));
      setOpen(false);
    },
    [setOpen],
  );

  const stop = async (message?: string) => {
    const { current } = recorderRef;
    recorderRef.current = null;
    setRecorder(null);
    if (!current) {
      return;
    }
    try {
      const recording = await current.stop();
      if (message || !recording) {
        toast(message ?? m.short);
      }
    } catch (error) {
      console.error(error);
      toast(m.notSaved);
    }
    showList();
  };

  const record = async () => {
    setStarting(true);
    try {
      setPaused(false);
      setRecorder(
        await startRecording(
          m.name(recordingsOf().length + 1),
          () => void stop(m.lost),
        ),
      );
    } catch (error: any) {
      console.error(error);
      toast(
        error?.name === "NotAllowedError"
          ? m.denied
          : error?.name === "NotFoundError"
          ? m.noMicrophone
          : m.failed,
      );
    } finally {
      setStarting(false);
    }
  };

  const addFile = async (file: File) => {
    setStarting(true);
    try {
      await addAudioFile(file);
    } catch (error: any) {
      console.error(error);
      toast(error?.name === "QuotaExceededError" ? m.notSaved : m.cantAdd);
    } finally {
      setStarting(false);
    }
  };

  if (!open) {
    return null;
  }
  const recordings = recordingsOf();
  return createPortal(
    <div className="mms-voice Island" role="region" aria-label={m.title}>
      {recorder ? (
        <div className="mms-voice__row">
          <i className={paused ? "is-paused" : ""} />
          <span role="status" aria-label={m.recording}>
            {clockText(recorder.clock.time)}
          </span>
          <button
            type="button"
            title={paused ? m.resume : m.pause}
            aria-label={paused ? m.resume : m.pause}
            onClick={() => {
              if (paused) {
                recorder.resume();
              } else {
                recorder.pause();
              }
              setPaused(!paused);
            }}
          >
            {paused ? recordIcon : pauseIcon}
          </button>
          <button
            type="button"
            title={m.stop}
            aria-label={m.stop}
            onClick={() => void stop()}
          >
            {stopIcon}
          </button>
        </div>
      ) : playing ? (
        <Player
          key={playing.id}
          api={api}
          recording={playing}
          onBack={() => setPlaying(null)}
        />
      ) : (
        <>
          <div className="mms-voice__row">
            <button
              type="button"
              className="mms-voice__record"
              disabled={starting}
              onClick={() => void record()}
            >
              {recordIcon}
              {m.record}
            </button>
            <button
              type="button"
              title={m.addFile}
              aria-label={m.addFile}
              disabled={starting}
              onClick={() => fileRef.current?.click()}
            >
              {PlusIcon}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="audio/*"
              data-add-audio
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) {
                  void addFile(file);
                }
              }}
            />
            <button
              type="button"
              className="mms-voice__close"
              title={m.close}
              aria-label={m.close}
              onClick={() => setOpen(false)}
            >
              {CloseIcon}
            </button>
          </div>
          {!recordings.length && <p>{m.none}</p>}
          {recordings.length > 0 && (
            <ul>
              {recordings.map((recording) => (
                <li key={recording.id}>
                  <button
                    type="button"
                    data-recording={recording.id}
                    onClick={() => setPlaying(recording)}
                  >
                    {playIcon}
                    <b>{recording.title}</b>
                    <span>{clockText(recording.duration)}</span>
                  </button>
                  <button
                    type="button"
                    title={asked === recording.id ? m.removeSure : m.remove}
                    aria-label={
                      asked === recording.id ? m.removeSure : m.remove
                    }
                    className={asked === recording.id ? "is-danger" : ""}
                    onClick={() => {
                      if (asked === recording.id) {
                        void removeRecording(recording.id).then(() =>
                          setAsked(null),
                        );
                      } else {
                        setAsked(recording.id);
                      }
                    }}
                  >
                    {asked === recording.id ? m.removeSure : TrashIcon}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>,
    slot,
  );
};

const canRecord = () =>
  usesDocuments() &&
  typeof MediaRecorder !== "undefined" &&
  !!navigator.mediaDevices?.getUserMedia;

export const Voice = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) =>
  excalidrawAPI && canRecord() ? <VoicePanel api={excalidrawAPI} /> : null;

export const VoiceMenuItem = () => {
  const setOpen = useSetAtom(openAtom);
  const m = useVoiceMessages();
  return canRecord() ? (
    <MainMenu.Item icon={microphoneIcon} onSelect={() => setOpen(true)}>
      {m.title}
    </MainMenu.Item>
  ) : null;
};
