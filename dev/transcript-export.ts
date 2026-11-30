import { SoundClip } from "../src/showable.ts";
import { MODELS, PIPELINE_VERSION } from "./transcribe-core.ts";
import { type TranscriptWord, wordFlag } from "./transcript-align.ts";
import type { Transcript } from "./transcripts.ts";

/**
 * A transcript saved as JSON, for reading and searching outside the editor,
 * by a person or by another program.  It's meant for finding what to cut:  a
 * fluffed line, a repeated word, a "do that again".
 *
 * The whole file's transcript is saved, with the one clip it was saved from
 * described at the top.
 */

/** Everything about the clip that the file itself doesn't know. */
export type ClipContext = {
  readonly clip: SoundClip;
  /** The component the clip belongs to. */
  readonly ownerName: string;
  /** When the clip starts, in video time. */
  readonly startsInVideoMs: number;
  /** How long it plays, if known yet. */
  readonly lengthMs: number | undefined;
};

/** One decimal place of a millisecond is plenty, and keeps the file readable. */
const ms = (n: number) => Math.round(n * 10) / 10;

/** Whisper's words as they are; speech it left out in [brackets]. */
function asText(words: readonly TranscriptWord[]): string {
  return words
    .map((w) => (w.timing === "letters" ? `[${w.text}]` : w.text))
    .join(" ");
}

/**
 * The JSON text to save.  Each word is on its own line, so the file reads
 * well and diffs and greps by word.
 */
export function transcriptJson(
  transcript: Transcript,
  context: ClipContext,
): string {
  const { clip } = context;
  const fromMs = clip.startMsIntoClip ?? 0;
  const toMs =
    context.lengthMs === undefined ? undefined : fromMs + context.lengthMs;
  const inClip = (w: TranscriptWord) =>
    w.endMs > fromMs && (toMs === undefined || w.startMs < toMs);
  const clipWords = transcript.words.filter(inClip);
  const first = clipWords.length
    ? transcript.words.indexOf(clipWords[0])
    : undefined;
  const last = clipWords.length
    ? transcript.words.indexOf(clipWords[clipWords.length - 1])
    : undefined;

  const header = {
    about: [
      "A word-by-word transcript of one sound file, saved from the canvas-recorder Visual Editor.",
      "Every time is in milliseconds from the start of the FILE.  For video time:  " +
        "clip.startsInVideoMs + (time - clip.playsFileFromMs).",
      "timing:  'aligned' is Whisper's word, timed by a letter model (wav2vec2).  " +
        "'whisper' kept Whisper's rougher times.  'letters' is speech Whisper LEFT OUT " +
        "(repeats, false starts, ums), found by the letter model; its text is spelled by sound.",
      "heard:  what the letter model heard on its own between cutBeforeMs and cutAfterMs, spelled by sound.  " +
        "When it disagrees with text, or is empty, that's worth a listen:  Whisper tidies, the letter model doesn't.",
      "confidence:  0 to 1, how well the audio matched the letters.  Low means noise, mumbling, or a word that wasn't said.",
      "cutBeforeMs / cutAfterMs:  the quietest moment just before and after the word:  the best places to cut.",
      "flag:  only on words worth an editor's attention.  'left out' (timing 'letters') is almost always a mistake:  " +
        "a repeat, a false start, an um.  'doubtful' means the letter model heard nothing there, or something else.",
    ],
    file: clip.source,
    clip: {
      owner: context.ownerName,
      notes: clip.notes,
      startsInVideoMs: ms(context.startsInVideoMs),
      playsFileFromMs: ms(fromMs),
      playsFileToMs: toMs === undefined ? null : ms(toMs),
      firstWordIndex: first ?? null,
      lastWordIndex: last ?? null,
      text: asText(clipWords),
    },
    transcript: {
      madeAt: new Date(transcript.madeAt).toISOString(),
      device: transcript.device,
      pipelineVersion: PIPELINE_VERSION,
      models: MODELS,
      wordCount: transcript.words.length,
      recoveredCount: transcript.words.filter((w) => w.timing === "letters")
        .length,
      doubtfulCount: transcript.words.filter((w) => wordFlag(w) === "doubtful")
        .length,
      text: asText(transcript.words),
    },
    words: "@@WORDS@@",
  };
  const wordLines = transcript.words.map((w, index) =>
    JSON.stringify({
      index,
      text: w.text,
      startMs: ms(w.startMs),
      endMs: ms(w.endMs),
      cutBeforeMs: ms(w.cutBeforeMs),
      cutAfterMs: ms(w.cutAfterMs),
      timing: w.timing,
      confidence: Math.round(w.confidence * 1000) / 1000,
      heard: w.heard,
      // Only on flagged words:  JSON leaves out undefined.
      flag: wordFlag(w),
      inClip: inClip(w),
    }),
  );
  return JSON.stringify(header, null, 2).replace(
    '"@@WORDS@@"',
    wordLines.length ? `[\n    ${wordLines.join(",\n    ")}\n  ]` : "[]",
  );
}

/** A file name for the saved transcript:  the sound file's name, with `.transcript.json`. */
export function transcriptFileName(source: string): string {
  const name =
    decodeURIComponent(source.split("/").pop() ?? "sound") || "sound";
  return name.replace(/\.[^.]*$/, "") + ".transcript.json";
}

// MARK: Every transcript in the video

/** One sound file the video uses, for {@link transcriptsFileText}. */
export type VideoTranscript = {
  readonly source: string;
  /** Undefined until it's ready.  Then {@link status} says why. */
  readonly transcript: Transcript | undefined;
  /** "ready", or how it's coming along. */
  readonly status: string;
  /** Each place the video plays this file. */
  readonly uses: readonly {
    readonly startsInVideoMs: number;
    readonly playsFileFromMs: number;
    /** Null when it plays to the end of the file. */
    readonly playsFileToMs: number | null;
  }[];
};

/**
 * Every transcript the video uses, for the "Sync transcripts to file" checkbox.  It's written
 * for a second pair of eyes, a person or Claude, looking for words that are probably wrong.
 * Each word is on its own line, so the file diffs and greps by word.
 */
export function transcriptsFileText(
  videoName: string,
  files: readonly VideoTranscript[],
): string {
  const wordLists: string[] = [];
  const body = {
    about: [
      "Every word-by-word transcript the video uses, saved from the canvas-recorder Visual Editor.",
      "Fix words in the editor:  select a sound clip, then ✎ (Edit Transcript).  This file is only a copy, and changes made here are overwritten.",
      "Times are in milliseconds from the start of each FILE.  For video time:  startsInVideoMs + (time - playsFileFromMs).",
      "timing:  'aligned' is Whisper's word, timed by a letter model (wav2vec2).  'whisper' kept Whisper's rougher times.  " +
        "'letters' is speech Whisper LEFT OUT (repeats, false starts, ums), spelled by sound; it isn't in the subtitles.  " +
        "'edited' was typed, timed or checked by a person.",
      "heard:  what the letter model heard on its own, spelled by sound.  When it disagrees with text, or is empty, that's worth a listen.",
      "confidence:  0 to 1, how well the audio matched the letters.",
      "flag:  only on words worth a look.  See 'timing' and 'heard'.",
    ],
    video: videoName,
    pipelineVersion: PIPELINE_VERSION,
    models: MODELS,
    files: files.map(({ source, transcript, status, uses }) => {
      if (!transcript) return { file: source, status, usedInVideo: uses };
      const placeholder = `@@WORDS${wordLists.length}@@`;
      wordLists.push(wordList(transcript.words));
      return {
        file: source,
        status,
        madeAt: new Date(transcript.madeAt).toISOString(),
        editedAt:
          transcript.editedAt === undefined
            ? null
            : new Date(transcript.editedAt).toISOString(),
        usedInVideo: uses.map((use) => ({
          startsInVideoMs: ms(use.startsInVideoMs),
          playsFileFromMs: ms(use.playsFileFromMs),
          playsFileToMs:
            use.playsFileToMs === null ? null : ms(use.playsFileToMs),
        })),
        text: asText(transcript.words),
        words: placeholder,
      };
    }),
  };
  let text = JSON.stringify(body, null, 2);
  wordLists.forEach((list, i) => {
    text = text.replace(`"@@WORDS${i}@@"`, () => list);
  });
  return text + "\n";
}

/** One word per line, indented to sit inside a file's entry. */
function wordList(words: readonly TranscriptWord[]): string {
  if (words.length === 0) return "[]";
  const lines = words.map((w) =>
    JSON.stringify({
      text: w.text,
      startMs: ms(w.startMs),
      endMs: ms(w.endMs),
      timing: w.timing,
      confidence: Math.round(w.confidence * 1000) / 1000,
      heard: w.heard,
      flag: wordFlag(w),
    }),
  );
  return `[\n        ${lines.join(",\n        ")}\n      ]`;
}
