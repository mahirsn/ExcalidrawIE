/** The time of a recording, without its pauses, and what was written when. */

/** What a stroke knows: which recording it was written in, and when in it. */
export type VoiceMark = readonly [recording: string, at: number];

export type Recording = {
  id: string;
  title: string;
  createdAt: number;
  /** in ms */
  duration: number;
  /** what kind of audio file it is; older ones are WebM */
  type?: string;
};

export class Clock {
  private ran = 0;
  private since: number | null;

  constructor(private now: () => number = () => performance.now()) {
    this.since = this.now();
  }

  get time() {
    return this.ran + (this.since === null ? 0 : this.now() - this.since);
  }

  get paused() {
    return this.since === null;
  }

  pause() {
    this.ran = this.time;
    this.since = null;
  }

  resume() {
    this.since ??= this.now();
  }
}

type Marked = { id: string; customData?: Record<string, any> };

/** Drawings may come from anywhere. */
export const markOf = ({ customData }: Marked): VoiceMark | null => {
  const mark = customData?.mmsVoice;
  return Array.isArray(mark) &&
    typeof mark[0] === "string" &&
    Number.isFinite(mark[1])
    ? [mark[0], mark[1]]
    : null;
};

/** What was written later than `time` of the recording, and the last before. */
export const replayAt = <T extends Marked>(
  elements: readonly T[],
  recording: string,
  time: number,
) => {
  const later: T[] = [];
  let last: T | null = null;
  let lastAt = -1;
  for (const element of elements) {
    const mark = markOf(element);
    if (mark?.[0] !== recording) {
      continue;
    }
    if (mark[1] > time) {
      later.push(element);
    } else if (mark[1] >= lastAt) {
      last = element;
      [, lastAt] = mark;
    }
  }
  return { later, last };
};

export const clockText = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const rest = `${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
  return hours ? `${hours}:${rest}` : rest;
};
