import type { PlacedSoundClip } from "./soundtrack.ts";
import { continuesWord } from "./transcript-align.ts";
import type { TranscriptWord } from "./transcript-align.ts";

/**
 * Subtitles for a saved video, made from the transcripts of its sound clips.
 *
 * Pop-on captions, the usual style for recorded video:  a block of one or two lines appears
 * all at once when its first word is spoken, and stays up until the next block, or a little
 * after its last word.  Centered, as is usual.  A block never changes while it's up, so nothing
 * moves, and a translator (like YouTube's auto-translate) gets whole phrases to work with.
 *
 * See "Transcript Editor" in development-plans/saturday-afternoon.md.
 */

/** One word, in the video's time. */
export type SubtitleWord = {
  readonly text: string;
  readonly startMs: number;
  readonly endMs: number;
};

/** A line breaks before it gets longer than this.  42 is a common limit for captions. */
const MAX_LINE_CHARACTERS = 42;
/** A silence this long starts a new line, and a new block. */
const PAUSE_MS = 1000;
/** How long a block stays up after its last word, unless the next block comes sooner. */
const HOLD_MS = 1500;
/** The most lines in one block. */
const MAX_BLOCK_LINES = 2;

/**
 * Every word the video says, in the video's time, in order.
 *
 * A word belongs to the clip that plays its start.  Speech Whisper left out (timing `letters`)
 * isn't included:  it's nearly always a repeat, a false start or an um.  Editing one in the
 * Transcript Editor makes it a real word.
 *
 * A word that Whisper split at a hyphen, like "AI" and "-generated", comes out as one word.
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
  return joinHyphenated(result.sort((a, b) => a.startMs - b.startMs));
}

/**
 * Whisper writes some hyphenated words as two, like "AI" and "-generated".
 * Transcripts are joined as they load ({@link continuesWord}), so this is only for an edit that
 * puts them back, or a cut that ends one clip right before "-generated" in the next.
 */
function joinHyphenated(words: readonly SubtitleWord[]): SubtitleWord[] {
  const result: SubtitleWord[] = [];
  for (const word of words) {
    const previous = result.at(-1);
    if (previous && continuesWord(previous.text, word.text)) {
      result[result.length - 1] = {
        text: previous.text + word.text,
        startMs: previous.startMs,
        endMs: Math.max(previous.endMs, word.endMs),
      };
    } else {
      result.push(word);
    }
  }
  return result;
}

/** True if this word ends a sentence, like "effect." or "AI?". */
function endsSentence(word: SubtitleWord): boolean {
  return /[.?!]["'”’)]*$/.test(word.text);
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
        endsSentence(previous))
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
 * One cue for each block of up to {@link MAX_BLOCK_LINES} lines.  A pause or the end of a
 * sentence starts a new block, so a sentence starts at the top of a block.
 * The cues are in order and never overlap.
 */
function toCues(words: readonly SubtitleWord[]): Cue[] {
  const blocks: SubtitleWord[][][] = [];
  for (const line of toLines(words)) {
    const block = blocks.at(-1);
    const previous = block?.at(-1)?.at(-1);
    if (
      block &&
      block.length < MAX_BLOCK_LINES &&
      !endsSentence(previous!) &&
      line[0]!.startMs - previous!.endMs <= PAUSE_MS
    ) {
      block.push(line);
    } else {
      blocks.push([line]);
    }
  }
  const result: Cue[] = [];
  for (let b = 0; b < blocks.length; b++) {
    const block = blocks[b]!;
    const startMs = block[0]![0]!.startMs;
    const nextStart = blocks[b + 1]?.[0]![0]!.startMs ?? Infinity;
    const endMs = Math.min(nextStart, block.at(-1)!.at(-1)!.endMs + HOLD_MS);
    if (endMs <= startMs) continue;
    result.push({
      startMs,
      endMs,
      text: block
        .map((line) => line.map((word) => word.text).join(" "))
        .join("\n"),
    });
  }
  return result;
}

/**
 * A WebVTT file for part of the video.
 *
 * Only the words that start in that part are included, and the blocks are made from them alone.
 * So the last words of the chapter before, still held on screen for a moment, don't show up
 * at the start of this one.
 * @param fromMs Where the saved file starts, in the video's time.  It becomes 0.
 * @param toMs Where the saved file ends.
 * @returns Undefined if no words are spoken in that time.
 */
export function webVtt(
  words: readonly SubtitleWord[],
  fromMs: number,
  toMs: number,
): string | undefined {
  const inRange = words.filter(
    (word) => word.startMs >= fromMs && word.startMs < toMs,
  );
  const cues: string[] = [];
  for (const cue of toCues(inRange)) {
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
