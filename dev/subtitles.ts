import type { PlacedSoundClip } from "./soundtrack.ts";
import type { TranscriptWord } from "./transcript-align.ts";

/**
 * Subtitles for a saved video, made from the transcripts of its sound clips.
 *
 * Word by word, the way YouTube shows its own automatic captions:  each word appears as it's
 * spoken, and the line before stays on screen above the one being spoken.  Every change is its
 * own cue, so any player shows it this way, with no styling and no timestamps inside a cue.
 *
 * See "Transcript Editor" in development-plans/saturday-afternoon.md.
 */

/** One word, in the video's time. */
export type SubtitleWord = {
  readonly text: string;
  readonly startMs: number;
  readonly endMs: number;
};

/** A line breaks before it gets longer than this.  About as long as YouTube's own lines. */
const MAX_LINE_CHARACTERS = 42;
/** A silence this long starts a new line. */
const PAUSE_MS = 1000;
/** How long the last line stays up after its last word, unless the next line comes sooner. */
const HOLD_MS = 1500;

/**
 * Every word the video says, in the video's time, in order.
 *
 * A word belongs to the clip that plays its start.  Speech Whisper left out (timing `letters`)
 * isn't included:  it's nearly always a repeat, a false start or an um.  Editing one in the
 * Transcript Editor makes it a real word.
 *
 * @param clips Every sound clip in the video.
 * @param wordsOf A file's words, or undefined if its transcript isn't ready.
 */
export function subtitleWords(
  clips: readonly PlacedSoundClip[],
  wordsOf: (source: string) => readonly TranscriptWord[] | undefined,
): SubtitleWord[] {
  const result: SubtitleWord[] = [];
  for (const clip of clips) {
    const words = wordsOf(clip.source);
    if (!words) continue;
    const fromMs = clip.trimMs;
    const toMs = clip.trimMs + clip.lengthMs;
    /** File time to video time. */
    const shift = clip.startMs - clip.trimMs;
    for (const word of words) {
      if (word.startMs < fromMs || word.startMs >= toMs) continue;
      if (word.timing === "letters") continue;
      const text = word.text.trim();
      if (text === "") continue;
      result.push({
        text,
        startMs: word.startMs + shift,
        endMs: Math.max(word.startMs, Math.min(word.endMs, toMs)) + shift,
      });
    }
  }
  return result.sort((a, b) => a.startMs - b.startMs);
}

/** Group the words into lines, breaking at the length limit, a pause, or the end of a sentence. */
function toLines(words: readonly SubtitleWord[]): SubtitleWord[][] {
  const lines: SubtitleWord[][] = [];
  let line: SubtitleWord[] = [];
  let length = 0;
  for (const word of words) {
    const previous = line.at(-1);
    if (
      previous &&
      (length + 1 + word.text.length > MAX_LINE_CHARACTERS ||
        word.startMs - previous.endMs > PAUSE_MS ||
        /[.?!]["'”’)]*$/.test(previous.text))
    ) {
      lines.push(line);
      line = [];
      length = 0;
    }
    length += (line.length ? 1 : 0) + word.text.length;
    line.push(word);
  }
  if (line.length) lines.push(line);
  return lines;
}

type Cue = {
  readonly startMs: number;
  readonly endMs: number;
  readonly text: string;
};

/**
 * One cue for each word:  the line so far, under the previous line when there was no gap.
 * The cues are in order and never overlap.
 */
function toCues(words: readonly SubtitleWord[]): Cue[] {
  const lines = toLines(words);
  const result: Cue[] = [];
  /** The previous line, while it's still on screen. */
  let above: string | undefined;
  for (let l = 0; l < lines.length; l++) {
    const line = lines[l]!;
    const nextStart = lines[l + 1]?.[0]!.startMs ?? Infinity;
    const lineEnd = Math.min(nextStart, line.at(-1)!.endMs + HOLD_MS);
    for (let i = 0; i < line.length; i++) {
      const startMs = line[i]!.startMs;
      const endMs = i + 1 < line.length ? line[i + 1]!.startMs : lineEnd;
      // Two words at the same moment:  the next cue shows both.
      if (endMs <= startMs) continue;
      const spoken = line
        .slice(0, i + 1)
        .map((word) => word.text)
        .join(" ");
      result.push({
        startMs,
        endMs,
        text: above === undefined ? spoken : `${above}\n${spoken}`,
      });
    }
    // The next line keeps this one above it only if they touch.
    above =
      lineEnd >= nextStart
        ? line.map((word) => word.text).join(" ")
        : undefined;
  }
  return result;
}

/**
 * A WebVTT file for part of the video.
 * @param fromMs Where the saved file starts, in the video's time.  It becomes 0.
 * @param toMs Where the saved file ends.
 * @returns Undefined if no words are spoken in that time.
 */
export function webVtt(
  words: readonly SubtitleWord[],
  fromMs: number,
  toMs: number,
): string | undefined {
  const cues: string[] = [];
  for (const cue of toCues(words)) {
    const startMs = Math.round(Math.max(cue.startMs, fromMs) - fromMs);
    const endMs = Math.round(Math.min(cue.endMs, toMs) - fromMs);
    if (endMs <= startMs) continue;
    cues.push(
      `${timestamp(startMs)} --> ${timestamp(endMs)}\n${escapeCueText(cue.text)}`,
    );
  }
  return cues.length ? `WEBVTT\n\n${cues.join("\n\n")}\n` : undefined;
}

/** hh:mm:ss.ttt, as WebVTT wants. */
function timestamp(ms: number): string {
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor(ms / 60_000) % 60;
  const seconds = Math.floor(ms / 1000) % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(ms % 1000, 3)}`;
}

/** WebVTT cue text is a little like HTML.  This also rules out "-->". */
function escapeCueText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
