import { WORD_FLAG_COLORS } from "./timeline-display.ts";
import { type TranscriptWord, wordFlag } from "./transcript-align.ts";

/**
 * ✎ Edit Transcript:  fix the words of one sound file's transcript, and their times.
 *
 * The file is shown in rows, like the timeline:  the sound's waveform, with each word under
 * it.  The words alternate between two lanes, so a short word still has room for its label.
 *
 * Every change is made right away, and the timeline, 📖 Text and the subtitles follow.
 * Revert puts back the words as they were when the dialog opened.  See "Dialogs with live
 * changes" in CLAUDE.md, and "Transcript Editor" in development-plans/saturday-afternoon.md.
 */

/** What the dialog needs from the Visual Editor.  It never reaches into canvas-recorder.ts directly. */
export type TranscriptEditorHooks = {
  /** The sound file's URL. */
  readonly source: string;
  /** The file's words right now, or undefined if its transcript isn't ready. */
  readonly words: () => readonly TranscriptWord[] | undefined;
  /** Replace the file's words.  Everything that shows the transcript follows. */
  readonly setWords: (words: readonly TranscriptWord[]) => void;
  /** The file's sound, decoded, or null if it isn't ready. */
  readonly audio: () => AudioBuffer | null;
  /** The parts of the file the video plays, in the file's time.  The rest is shaded. */
  readonly used: readonly { readonly fromMs: number; readonly toMs: number }[];
  /** Start with the word at this time selected, in the file's time. */
  readonly startAtMs: number;
  /** Stop the video, so two things don't play at once. */
  readonly pausePlayer: () => void;
  /** The dialog closed. */
  readonly closed: () => void;
};

// MARK: Sizes and colors

/** In CSS px. */
const WAVE_HEIGHT = 56;
const LANE_HEIGHT = 18;
const ROW_HEIGHT = WAVE_HEIGHT + 2 * LANE_HEIGHT;
const ROW_GAP = 8;
/** How close to an edge of the selected word a click grabs it, in CSS px. */
const EDGE_GRAB_PX = 6;
/** No word is shorter than this. */
const MIN_WORD_MS = 20;
/** A new word's length, when there's room. */
const NEW_WORD_MS = 400;
const FONT = "12px sans-serif";

const SELECTED_COLOR = "#1a73e8";
const EDITED_COLOR = "#2e7d32";
const PLAIN_COLOR = "#555";

// MARK: Words

/** How a word is labeled.  Speech Whisper left out is in [brackets], as everywhere else. */
function labelOf(word: TranscriptWord): string {
  if (word.text.trim() === "") return "␣";
  return word.timing === "letters" ? `[${word.text}]` : word.text;
}

/** `word` with new times.  Its cut points stay outside it. */
function retimed(
  word: TranscriptWord,
  startMs: number,
  endMs: number,
): TranscriptWord {
  return {
    ...word,
    startMs,
    endMs,
    cutBeforeMs: Math.min(word.cutBeforeMs, startMs),
    cutAfterMs: Math.max(word.cutAfterMs, endMs),
    timing: "edited",
  };
}

/** A word nobody heard:  typed into a gap. */
function newWord(startMs: number, endMs: number): TranscriptWord {
  return {
    text: "",
    startMs,
    endMs,
    cutBeforeMs: startMs,
    cutAfterMs: endMs,
    timing: "edited",
    confidence: 1,
    heard: "",
  };
}

/** One word into several, sharing its time in proportion to their lengths. */
function splitWord(
  word: TranscriptWord,
  parts: readonly string[],
): TranscriptWord[] {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const spanMs = word.endMs - word.startMs;
  let startMs = word.startMs;
  return parts.map((text, k) => {
    const last = k === parts.length - 1;
    const endMs = last
      ? word.endMs
      : startMs + (spanMs * text.length) / Math.max(1, total);
    const piece: TranscriptWord = {
      ...word,
      text,
      startMs,
      endMs,
      cutBeforeMs: k === 0 ? word.cutBeforeMs : startMs,
      cutAfterMs: last ? word.cutAfterMs : endMs,
      timing: "edited",
      heard: k === 0 ? word.heard : "",
    };
    startMs = endMs;
    return piece;
  });
}

/** 83 456 ms → "1:23.5" */
function formatTime(ms: number): string {
  const tenths = Math.round(Math.max(0, ms) / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = (tenths % 600) / 10;
  return `${minutes}:${seconds.toFixed(1).padStart(4, "0")}`;
}

/** Marks a word that runs from one row onto the next. */
const SPLIT_ARROW = "→";
const SPLIT_COLOR = "#ffd400";

/** `text`, cut short with "…" to fit in `width` px, or "" if not even that fits. */
function fitText(
  context: CanvasRenderingContext2D,
  text: string,
  width: number,
): string {
  if (context.measureText(text).width <= width) return text;
  // By code point, so a letter like 𝙿 is never cut in half.
  const letters = Array.from(text);
  for (let length = letters.length - 1; length > 0; length--) {
    const shorter = letters.slice(0, length).join("") + "…";
    if (context.measureText(shorter).width <= width) return shorter;
  }
  return "";
}

// MARK: The dialog

/** Open the editor.  Does nothing if the transcript isn't ready. */
export function openTranscriptEditor(hooks: TranscriptEditorHooks): void {
  const original = hooks.words();
  if (!original) return;
  let words: TranscriptWord[] = [...original];
  /** Index into {@link words}. */
  let selected: number | undefined;
  /** Where ▶ Play starts when no word is selected, in the file's time. */
  let cursorMs = hooks.startAtMs;
  /** How much of the file each row shows. */
  let rowMs = 4000;
  /** The text box changed since this word was selected, so it needs {@link commitText}. */
  let textTouched = false;
  const used = [...hooks.used].sort((a, b) => a.fromMs - b.fromMs);
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = FONT;

  const totalMs = () => {
    const audio = hooks.audio();
    return Math.max(
      audio ? audio.duration * 1000 : 0,
      words.at(-1)?.endMs ?? 0,
      1000,
    );
  };

  // MARK: Layout

  const element = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    css = "",
    text = "",
  ): HTMLElementTagNameMap[K] => {
    const result = document.createElement(tag);
    result.style.cssText = css;
    result.textContent = text;
    return result;
  };
  const button = (label: string, title: string, action: () => void) => {
    const result = element("button", "", label);
    result.type = "button";
    result.title = title;
    result.addEventListener("click", action);
    return result;
  };

  const dialog = element(
    "dialog",
    "width:min(96vw,1800px);max-width:none;height:90vh;max-height:none;padding:0;border:1px solid #999;display:flex;flex-direction:column;overflow:hidden",
  );

  const top = element(
    "div",
    "padding:0.5em 0.8em;background:#f4f4f4;border-bottom:1px solid #ccc;flex-shrink:0",
  );
  const fileName = decodeURIComponent(
    hooks.source.split("/").pop() ?? hooks.source,
  );
  const heading = element(
    "h3",
    "margin:0 0 0.2em 0",
    `✎ Transcript:  ${fileName}`,
  );
  const hint = element(
    "div",
    "font-size:0.85em;color:#555",
    "Click a word to hear it.  Double-click it, or press Enter, to type a fix:  a space makes two words, and an empty word is deleted.  " +
      "Drag the blue edges to change when it's said.  Double-click an empty spot to add a word.  " +
      "↑ ↓ move between words, Enter in the text goes to the next one, Space or ⌥Space plays.  The darker sound isn't used in this video.",
  );

  const toolbar = element(
    "div",
    "display:flex;gap:0.5em;align-items:center;flex-wrap:wrap;margin-top:0.4em",
  );
  const rowSelect = element("select");
  for (const seconds of [2, 4, 8, 16, 32]) {
    const option = element("option", "", `${seconds} s`);
    option.value = String(seconds * 1000);
    rowSelect.append(option);
  }
  rowSelect.value = String(rowMs);
  rowSelect.title =
    "How much sound each row shows.  Less gives words more room.";
  const rowLabel = element("label", "", "Each row: ");
  rowLabel.append(rowSelect);
  const playBtn = button(
    "▶ Play",
    "Play from the selected word, or from where you clicked, until you stop it.  ⌥Space.",
    () => togglePlay(),
  );
  const nextFlaggedBtn = button(
    "Next flagged ⏭",
    "Go to the next red or orange word, and play it.",
    () => goToNextFlagged(),
  );
  const counts = element("span", "font-size:0.85em;color:#555");
  toolbar.append(rowLabel, playBtn, nextFlaggedBtn, counts);

  const wordBar = element(
    "div",
    "display:flex;gap:0.4em;align-items:center;flex-wrap:wrap;margin-top:0.4em",
  );
  const previousBtn = button("↑", "The previous word (↑).", () => step(-1));
  const nextBtn = button("↓", "The next word (↓).", () => step(1));
  const textInput = element("input", "width:16em");
  textInput.type = "text";
  textInput.placeholder = "type the word";
  textInput.title =
    "What was said.  A space makes two words.  Empty deletes the word.";
  const secondsInput = (title: string) => {
    const input = element("input", "width:6em");
    input.type = "number";
    input.step = "0.01";
    input.min = "0";
    input.title = title;
    return input;
  };
  const startInput = secondsInput(
    "When the word starts, in seconds from the start of the file.",
  );
  const endInput = secondsInput(
    "When the word ends, in seconds from the start of the file.",
  );
  const playWordBtn = button("▶ Word", "Hear the selected word.", () =>
    playWord(),
  );
  const okBtn = button(
    "✓ OK",
    "This word is right as it is:  clear its flag.  Next flagged ⏭ goes on to the next one.",
    () => markOk(),
  );
  const addBtn = button(
    "+ After",
    "Add a word after this one, in the gap if there is one, or else in the second half of this word.",
    () => addAfter(),
  );
  const mergeBtn = button(
    "Merge →",
    "Join this word and the next into one word, with no space.  Then fix the text.",
    () => mergeWithNext(),
  );
  const deleteBtn = button("🗑 Delete", "Delete this word.", () =>
    deleteSelected(),
  );
  wordBar.append(
    previousBtn,
    nextBtn,
    element("span", "", "Word:"),
    textInput,
    element("span", "", "Start:"),
    startInput,
    element("span", "", "End:"),
    endInput,
    playWordBtn,
    okBtn,
    addBtn,
    mergeBtn,
    deleteBtn,
  );
  const info = element(
    "div",
    "font-size:0.85em;color:#a06000;min-height:1.2em;margin-top:0.3em",
  );
  top.append(heading, hint, toolbar, wordBar, info);

  const list = element(
    "div",
    "flex:1;overflow-y:auto;padding:0.5em 0.8em;background:#fff;outline:none",
  );
  // Focusable, so the keys work after a click on the words.  See the keydown handler.
  list.tabIndex = -1;

  const bottom = element(
    "div",
    "display:flex;gap:0.5em;align-items:center;padding:0.5em 0.8em;background:#f4f4f4;border-top:1px solid #ccc;flex-shrink:0",
  );
  const status = element(
    "div",
    "flex:1;font-size:0.85em;color:#555",
    "Every change is made right away.  The timeline, 📖 Text and the subtitles follow.",
  );
  const revertBtn = button(
    "Revert",
    "Put back every word the way it was when this opened.",
    () => revert(),
  );
  revertBtn.disabled = true;
  const doneBtn = button(
    "Done",
    "Close.  Every change has already been made.",
    () => dialog.close(),
  );
  bottom.append(status, revertBtn, doneBtn);
  dialog.append(top, list, bottom);

  /** A line that follows the sound while it plays. */
  const playhead = element(
    "div",
    `position:absolute;top:0;width:2px;height:${ROW_HEIGHT}px;background:#e00;pointer-events:none;z-index:1`,
  );

  // MARK: Rows

  /**
   * A row's canvases exist only while it's on screen, or nearly.  A long file has hundreds
   * of rows, too many canvases to keep.
   */
  type LiveRow = {
    readonly wave: HTMLCanvasElement;
    readonly overlay: HTMLCanvasElement;
    /** In CSS px. */
    readonly width: number;
  };
  let holders: HTMLDivElement[] = [];
  const live = new Map<number, LiveRow>();
  let observer: IntersectionObserver | undefined;

  const newCanvas = (width: number, height: number) => {
    const canvas = element(
      "canvas",
      `position:absolute;left:0;top:0;width:${width}px;height:${height}px`,
    );
    const dpr = devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    return canvas;
  };

  const context = (canvas: HTMLCanvasElement, width: number) => {
    const result = canvas.getContext("2d")!;
    const scale = canvas.width / width;
    result.setTransform(scale, 0, 0, scale, 0, 0);
    return result;
  };

  function buildRows(): void {
    observer?.disconnect();
    live.clear();
    holders = [];
    const count = Math.max(1, Math.ceil(totalMs() / rowMs));
    const rows: HTMLDivElement[] = [];
    for (let r = 0; r < count; r++) {
      const row = element(
        "div",
        `display:flex;gap:0.5em;height:${ROW_HEIGHT}px;margin-bottom:${ROW_GAP}px`,
      );
      const label = element(
        "div",
        "width:3.5em;flex-shrink:0;font:12px monospace;color:#555;text-align:right",
        formatTime(r * rowMs),
      );
      const holder = element(
        "div",
        `position:relative;flex:1;min-width:0;height:${ROW_HEIGHT}px;background:#eee`,
      );
      holder.dataset.row = String(r);
      row.append(label, holder);
      rows.push(row);
      holders.push(holder);
    }
    list.replaceChildren(...rows);
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const r = Number((entry.target as HTMLElement).dataset.row);
          if (entry.isIntersecting) mount(r);
          else unmount(r);
        }
      },
      { root: list, rootMargin: "400px 0px" },
    );
    for (const holder of holders) observer.observe(holder);
  }

  function mount(r: number): void {
    const holder = holders[r];
    if (!holder || live.has(r)) return;
    const width = holder.clientWidth;
    if (width <= 0) return;
    const wave = newCanvas(width, WAVE_HEIGHT);
    const overlay = newCanvas(width, ROW_HEIGHT);
    overlay.addEventListener("pointerdown", (event) => onPointerDown(event, r));
    overlay.addEventListener("pointermove", (event) => onPointerMove(event, r));
    overlay.addEventListener("pointerup", endDrag);
    overlay.addEventListener("pointercancel", endDrag);
    overlay.addEventListener("dblclick", (event) => onDoubleClick(event, r));
    holder.append(wave, overlay);
    live.set(r, { wave, overlay, width });
    drawWave(r);
    drawOverlay(r);
  }

  function unmount(r: number): void {
    const row = live.get(r);
    if (!row) return;
    row.wave.remove();
    row.overlay.remove();
    live.delete(r);
  }

  /** Min / max bars, one per pixel column, like the timeline. */
  function drawWave(r: number): void {
    const row = live.get(r);
    if (!row) return;
    const { wave, width } = row;
    const ctx = context(wave, width);
    ctx.fillStyle = "#3aab3a";
    ctx.fillRect(0, 0, width, WAVE_HEIGHT);
    const audio = hooks.audio();
    if (!audio) {
      ctx.font = `italic ${FONT}`;
      ctx.fillStyle = "#fff";
      ctx.textBaseline = "middle";
      ctx.fillText(
        "The sound isn't loaded, so there's nothing to show or play.",
        6,
        WAVE_HEIGHT / 2,
      );
      return;
    }
    const data = audio.getChannelData(0);
    const samplesPerMs = audio.sampleRate / 1000;
    const fromMs = r * rowMs;
    const middle = WAVE_HEIGHT / 2;
    const half = WAVE_HEIGHT / 2 - 1;
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
    for (let px = 0; px < width; px++) {
      const from = Math.floor((fromMs + (px / width) * rowMs) * samplesPerMs);
      if (from >= data.length) break;
      const to = Math.min(
        data.length,
        Math.max(
          from + 1,
          Math.floor((fromMs + ((px + 1) / width) * rowMs) * samplesPerMs),
        ),
      );
      let low = data[from]!;
      let high = low;
      for (let i = from + 1; i < to; i++) {
        const v = data[i]!;
        if (v < low) low = v;
        else if (v > high) high = v;
      }
      ctx.fillRect(
        px,
        middle - high * half,
        1,
        Math.max(1, (high - low) * half),
      );
    }
  }

  /** Everything over the waveform:  the shading, the words, the selection. */
  function drawOverlay(r: number): void {
    const row = live.get(r);
    if (!row) return;
    const { overlay, width } = row;
    const ctx = context(overlay, width);
    ctx.clearRect(0, 0, width, ROW_HEIGHT);
    const fromMs = r * rowMs;
    const toMs = fromMs + rowMs;
    const x = (ms: number) => ((ms - fromMs) / rowMs) * width;

    // The parts of the file this video doesn't play.
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    let shadeFrom = fromMs;
    for (const range of used) {
      if (range.toMs <= shadeFrom) continue;
      if (range.fromMs >= toMs) break;
      if (range.fromMs > shadeFrom) {
        ctx.fillRect(
          x(shadeFrom),
          0,
          x(range.fromMs) - x(shadeFrom),
          WAVE_HEIGHT,
        );
      }
      shadeFrom = range.toMs;
    }
    if (shadeFrom < toMs) {
      ctx.fillRect(x(shadeFrom), 0, width - x(shadeFrom), WAVE_HEIGHT);
    }

    ctx.fillStyle = "#2a2a2a";
    ctx.fillRect(0, WAVE_HEIGHT, width, 2 * LANE_HEIGHT);

    ctx.font = FONT;
    ctx.textBaseline = "middle";
    for (let i = firstWordEndingAfter(fromMs); i < words.length; i++) {
      const word = words[i]!;
      if (word.startMs >= toMs) break;
      const x0 = x(word.startMs);
      const x1 = x(word.endMs);
      const top = WAVE_HEIGHT + (i % 2) * LANE_HEIGHT;
      const flag = wordFlag(word);
      // Where each word starts, on the sound.
      ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
      ctx.fillRect(Math.round(x0), 0, 1, WAVE_HEIGHT);
      ctx.fillStyle =
        i === selected
          ? SELECTED_COLOR
          : flag
            ? WORD_FLAG_COLORS[flag]
            : word.timing === "edited"
              ? EDITED_COLOR
              : PLAIN_COLOR;
      ctx.fillRect(x0, top + 1, Math.max(2, x1 - x0), LANE_HEIGHT - 2);
      // A word cut by the row's edge gets a yellow arrow there, at both
      // ends of the cut, so it doesn't look like the same word said twice.
      const middle = top + LANE_HEIGHT / 2;
      const arrowWidth = ctx.measureText(SPLIT_ARROW).width;
      const continues = word.endMs > toMs;
      const continued = word.startMs < fromMs;
      ctx.fillStyle = SPLIT_COLOR;
      if (continues) ctx.fillText(SPLIT_ARROW, width - 3 - arrowWidth, middle);
      if (continued) ctx.fillText(SPLIT_ARROW, 3, middle);
      // The label can run past its word, up to the next word in the same lane.
      const nextInLane = words[i + 2];
      const limit = Math.min(
        continues ? width - 6 - arrowWidth : width,
        nextInLane ? x(nextInLane.startMs) : width,
      );
      const textX = Math.max(x0, 0) + 3 + (continued ? arrowWidth + 3 : 0);
      const text = fitText(ctx, labelOf(word), limit - 3 - textX);
      if (text) {
        ctx.fillStyle = "#fff";
        ctx.fillText(text, textX, middle);
      }
    }

    const chosen = selected === undefined ? undefined : words[selected];
    if (chosen && chosen.endMs > fromMs && chosen.startMs < toMs) {
      const x0 = x(chosen.startMs);
      const x1 = x(chosen.endMs);
      ctx.fillStyle = "rgba(26, 115, 232, 0.3)";
      ctx.fillRect(x0, 0, x1 - x0, WAVE_HEIGHT);
      // The edges, with handles to drag.
      ctx.fillStyle = SELECTED_COLOR;
      for (const edge of [x0, x1]) {
        ctx.fillRect(edge - 1, 0, 2, ROW_HEIGHT);
        ctx.fillRect(edge - 4, WAVE_HEIGHT / 2 - 9, 8, 18);
      }
    } else if (
      selected === undefined &&
      cursorMs >= fromMs &&
      cursorMs < toMs
    ) {
      ctx.fillStyle = "#ffd400";
      ctx.fillRect(x(cursorMs) - 1, 0, 2, ROW_HEIGHT);
    }
  }

  function drawAllOverlays(): void {
    for (const r of live.keys()) drawOverlay(r);
  }

  /** The first word that ends after `ms`, or words.length. */
  function firstWordEndingAfter(ms: number): number {
    let low = 0;
    let high = words.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (words[middle]!.endMs > ms) high = middle;
      else low = middle + 1;
    }
    return low;
  }

  /** Bring the row holding `ms` into view. */
  function reveal(ms: number, block: ScrollLogicalPosition = "nearest"): void {
    const holder = holders[Math.floor(ms / rowMs)];
    holder?.parentElement?.scrollIntoView({ block });
  }

  // MARK: Changes

  /** Make a change, everywhere at once. */
  function apply(newWords: TranscriptWord[]): void {
    words = newWords;
    hooks.setWords(words);
    revertBtn.disabled = false;
    drawAllOverlays();
    showCounts();
  }

  function replaceWord(index: number, word: TranscriptWord): void {
    apply(words.toSpliced(index, 1, word));
  }

  /**
   * Finish typing in the text box:  a space makes several words, and nothing deletes the
   * word.  Call before anything that moves the selection.
   * @returns The index of the word after the one that was typed in.
   */
  function commitText(): number | undefined {
    if (selected === undefined) return undefined;
    const index = selected;
    if (!textTouched) return index + 1;
    textTouched = false;
    const word = words[index];
    if (!word) return undefined;
    const parts = word.text.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      selected = undefined;
      apply(words.toSpliced(index, 1));
      return index;
    }
    if (parts.length === 1) {
      if (parts[0] !== word.text)
        replaceWord(index, { ...word, text: parts[0]! });
      return index + 1;
    }
    apply(words.toSpliced(index, 1, ...splitWord(word, parts)));
    return index + parts.length;
  }

  function select(index: number | undefined, focusText = false): void {
    selected =
      index === undefined || words.length === 0
        ? undefined
        : Math.max(0, Math.min(words.length - 1, index));
    textTouched = false;
    showSelected();
    drawAllOverlays();
    if (selected !== undefined) {
      reveal(words[selected]!.startMs);
      if (focusText) {
        textInput.focus();
        textInput.select();
      }
    }
  }

  /** Move the selection by `delta` words, and play the new one. */
  function step(delta: 1 | -1, focusText = true): void {
    const after = commitText();
    if (selected === undefined && after === undefined) {
      select(firstWordEndingAfter(cursorMs), focusText);
    } else {
      select(delta > 0 ? after : (selected ?? after ?? 0) - 1, focusText);
    }
    playWord();
  }

  function retimeSelected(startMs: number, endMs: number): void {
    if (selected === undefined) return;
    const word = words[selected]!;
    const previous = words[selected - 1];
    const next = words[selected + 1];
    // Never past a neighbor, unless it was already there.
    const earliest = previous ? Math.min(previous.endMs, word.startMs) : 0;
    const latest = next
      ? Math.max(next.startMs, word.endMs)
      : Math.max(totalMs(), word.endMs);
    const start = Math.round(
      Math.max(earliest, Math.min(startMs, endMs - MIN_WORD_MS)),
    );
    const end = Math.round(
      Math.min(latest, Math.max(endMs, start + MIN_WORD_MS)),
    );
    replaceWord(selected, retimed(word, start, end));
  }

  /**
   * Clear the selected word's flag, and stay on it.
   * Reading every word is the usual way through, so it doesn't jump ahead:  Next flagged ⏭ does that.
   */
  function markOk(): void {
    commitText();
    if (selected === undefined) return;
    replaceWord(selected, { ...words[selected]!, timing: "edited" });
    showSelected();
  }

  function deleteSelected(): void {
    if (selected === undefined) return;
    const index = selected;
    selected = undefined;
    apply(words.toSpliced(index, 1));
    select(Math.min(index, words.length - 1));
  }

  function addAfter(): void {
    const after = commitText();
    if (selected === undefined || after === undefined) return;
    const index = after - 1;
    const word = words[index]!;
    const next = words[index + 1];
    const gapEnd = next ? next.startMs : totalMs();
    if (gapEnd - word.endMs >= 100) {
      const added = newWord(
        word.endMs,
        Math.min(gapEnd, word.endMs + NEW_WORD_MS),
      );
      apply(words.toSpliced(index + 1, 0, added));
    } else {
      // No room:  take the second half of this word.
      const middle = Math.round((word.startMs + word.endMs) / 2);
      const added = newWord(middle, word.endMs);
      apply(
        words.toSpliced(index, 1, retimed(word, word.startMs, middle), added),
      );
    }
    select(index + 1, true);
  }

  /** A new word where someone double-clicked, if there's room. */
  function addAt(ms: number): void {
    commitText();
    const index = firstWordEndingAfter(ms);
    const previous = words[index - 1];
    const next = words[index];
    if (next && next.startMs <= ms) return; // On a word, not in a gap.
    const startMs = Math.round(Math.max(ms, previous?.endMs ?? 0));
    const endMs = Math.round(
      Math.min(startMs + NEW_WORD_MS, next ? next.startMs : totalMs()),
    );
    if (endMs - startMs < MIN_WORD_MS) return;
    apply(words.toSpliced(index, 0, newWord(startMs, endMs)));
    select(index, true);
  }

  function mergeWithNext(): void {
    commitText();
    if (selected === undefined) return;
    const index = selected;
    const word = words[index]!;
    const next = words[index + 1];
    if (!next) return;
    const merged: TranscriptWord = {
      ...word,
      text: word.text.trim() + next.text.trim(),
      endMs: Math.max(word.endMs, next.endMs),
      cutAfterMs: Math.max(word.cutAfterMs, next.cutAfterMs),
      timing: "edited",
      confidence: Math.min(word.confidence, next.confidence),
      heard: [word.heard, next.heard].filter(Boolean).join(" "),
    };
    apply(words.toSpliced(index, 2, merged));
    select(index, true);
  }

  function goToNextFlagged(from?: number): void {
    const start = from ?? (selected ?? firstWordEndingAfter(cursorMs) - 1) + 1;
    for (let k = 0; k < words.length; k++) {
      const index = (start + k) % words.length;
      if (wordFlag(words[index]!)) {
        select(index, true);
        reveal(words[index]!.startMs, "center");
        playWord();
        info.textContent =
          (index < start ? "Back at the start.  " : "") + info.textContent;
        return;
      }
    }
    info.textContent = "No flagged words left.";
  }

  function revert(): void {
    stop();
    selected = undefined;
    textTouched = false;
    apply([...original!]);
    revertBtn.disabled = true;
    showSelected();
  }

  // MARK: The selected word

  const seconds = (ms: number) => String(Math.round(ms) / 1000);

  function showSelected(): void {
    const word = selected === undefined ? undefined : words[selected];
    for (const control of [
      textInput,
      startInput,
      endInput,
      playWordBtn,
      okBtn,
      addBtn,
      mergeBtn,
      deleteBtn,
    ]) {
      control.disabled = !word;
    }
    mergeBtn.disabled = !word || selected === words.length - 1;
    if (!word) {
      textInput.value = "";
      startInput.value = "";
      endInput.value = "";
      info.textContent = words.length
        ? "Click a word to select it."
        : "No words yet.  Double-click an empty spot to add one.";
      return;
    }
    textInput.value = word.text;
    startInput.value = seconds(word.startMs);
    endInput.value = seconds(word.endMs);
    const flag = wordFlag(word);
    const notes: string[] = [];
    if (flag === "left out") {
      notes.push(
        "Speech Whisper left out:  probably a repeat, a false start or an um.  " +
          "It's not in the subtitles unless you fix it or press ✓ OK.  Delete it if it's just noise.",
      );
    } else if (flag === "doubtful") {
      notes.push(
        word.heard
          ? `The letter model heard “${word.heard}”.  Worth a listen.`
          : "The letter model heard nothing here.  Worth a listen.",
      );
    } else if (word.timing === "edited") {
      notes.push("Edited.");
    }
    if (word.timing !== "edited") {
      notes.push(`${Math.round(word.confidence * 100)}% sure.`);
    }
    info.textContent = notes.join("  ");
  }

  function showCounts(): void {
    const flagged = words.filter((word) => wordFlag(word)).length;
    const edited = words.filter((word) => word.timing === "edited").length;
    counts.textContent = `${words.length} words · ${flagged} flagged · ${edited} edited`;
  }

  textInput.addEventListener("input", () => {
    if (selected === undefined) return;
    textTouched = true;
    replaceWord(selected, {
      ...words[selected]!,
      text: textInput.value,
      timing: "edited",
    });
  });
  // Clicking elsewhere finishes the word, so a space there makes two words right away.
  textInput.addEventListener("blur", () => {
    if (!textTouched) return;
    commitText();
    showSelected();
  });

  const onSecondsInput = () => {
    if (selected === undefined) return;
    const word = words[selected]!;
    const start = startInput.valueAsNumber * 1000;
    const end = endInput.valueAsNumber * 1000;
    if (!Number.isFinite(start) || !Number.isFinite(end)) return;
    if (start === word.startMs && end === word.endMs) return;
    retimeSelected(start, end);
  };
  startInput.addEventListener("input", onSecondsInput);
  endInput.addEventListener("input", onSecondsInput);
  // While typing, a number can be out of range for a moment.  Afterwards, show what was used.
  for (const input of [startInput, endInput]) {
    input.addEventListener("blur", () => showSelected());
  }

  // MARK: Mouse

  let drag:
    | { readonly edge: "start" | "end"; readonly overlay: HTMLCanvasElement }
    | undefined;

  const where = (event: PointerEvent | MouseEvent, r: number) => {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = event.clientX - rect.left;
    return {
      x,
      y: event.clientY - rect.top,
      width: rect.width,
      ms: r * rowMs + (x / rect.width) * rowMs,
    };
  };

  /** The edge of the selected word under `x`, if any:  the closer one. */
  function edgeAt(r: number, x: number, width: number) {
    const word = selected === undefined ? undefined : words[selected];
    if (!word) return undefined;
    const toX = (ms: number) => ((ms - r * rowMs) / rowMs) * width;
    const start = Math.abs(toX(word.startMs) - x);
    const end = Math.abs(toX(word.endMs) - x);
    if (Math.min(start, end) > EDGE_GRAB_PX) return undefined;
    return start <= end ? "start" : "end";
  }

  /**
   * The word under the mouse.  Over the sound, the word being said.  Over the words, the word
   * or its label.
   */
  function wordAt(r: number, x: number, y: number, width: number, ms: number) {
    if (y < WAVE_HEIGHT) {
      const index = firstWordEndingAfter(ms);
      const word = words[index];
      return word && word.startMs <= ms ? index : undefined;
    }
    const lane = y < WAVE_HEIGHT + LANE_HEIGHT ? 0 : 1;
    const toX = (t: number) => ((t - r * rowMs) / rowMs) * width;
    // The last word in this lane that starts before the mouse.
    let index = firstWordEndingAfter(ms);
    while (
      index >= 0 &&
      (index % 2 !== lane || (words[index]?.startMs ?? Infinity) > ms)
    ) {
      index--;
    }
    const word = words[index];
    if (!word) return undefined;
    const right = Math.max(
      toX(word.endMs),
      Math.max(toX(word.startMs), 0) +
        3 +
        measure.measureText(labelOf(word)).width,
    );
    return x <= right ? index : undefined;
  }

  function onPointerDown(event: PointerEvent, r: number): void {
    if (event.button !== 0) return;
    event.preventDefault();
    // Out of the text box, which finishes the word there, so Space plays and Enter edits.
    list.focus({ preventScroll: true });
    const { x, y, width } = where(event, r);
    const edge = edgeAt(r, x, width);
    if (edge) {
      const overlay = event.currentTarget as HTMLCanvasElement;
      overlay.setPointerCapture(event.pointerId);
      drag = { edge, overlay };
      return;
    }
    commitText();
    const { ms } = where(event, r);
    const index = wordAt(r, x, y, width, ms);
    if (index === undefined) {
      stop();
      cursorMs = ms;
      select(undefined);
    } else {
      select(index);
      playWord();
    }
  }

  function onPointerMove(event: PointerEvent, r: number): void {
    const { x, y, width, ms } = where(event, r);
    const overlay = event.currentTarget as HTMLCanvasElement;
    if (!drag) {
      overlay.style.cursor = edgeAt(r, x, width)
        ? "ew-resize"
        : wordAt(r, x, y, width, ms) === undefined
          ? "default"
          : "pointer";
      return;
    }
    if (selected === undefined) return;
    const word = words[selected]!;
    if (drag.edge === "start") retimeSelected(ms, word.endMs);
    else retimeSelected(word.startMs, ms);
    showSelected();
  }

  function endDrag(event: PointerEvent): void {
    if (!drag) return;
    drag.overlay.releasePointerCapture(event.pointerId);
    drag = undefined;
    playWord();
  }

  function onDoubleClick(event: MouseEvent, r: number): void {
    const { x, y, width, ms } = where(event, r);
    if (edgeAt(r, x, width)) return;
    if (wordAt(r, x, y, width, ms) === undefined) {
      addAt(ms);
    } else {
      textInput.focus();
      textInput.select();
    }
  }

  // MARK: Sound

  let audioContext: AudioContext | undefined;
  let playing:
    | {
        readonly node: AudioBufferSourceNode;
        readonly fromMs: number;
        readonly startedAt: number;
        /** Scroll to keep up with it. */
        readonly follow: boolean;
      }
    | undefined;

  function play(fromMs: number, toMs: number, follow: boolean): void {
    stop();
    const audio = hooks.audio();
    if (!audio) return;
    hooks.pausePlayer();
    audioContext ??= new AudioContext();
    void audioContext.resume();
    const node = audioContext.createBufferSource();
    node.buffer = audio;
    node.connect(audioContext.destination);
    const from = Math.max(0, fromMs);
    if (Number.isFinite(toMs)) {
      node.start(0, from / 1000, Math.max(0.01, (toMs - from) / 1000));
    } else {
      node.start(0, from / 1000);
    }
    const current = {
      node,
      fromMs: from,
      startedAt: audioContext.currentTime,
      follow,
    };
    playing = current;
    node.addEventListener("ended", () => {
      if (playing === current) stop();
    });
    playBtn.textContent = "■ Stop";
    requestAnimationFrame(movePlayhead);
  }

  function stop(): void {
    if (!playing) return;
    const { node } = playing;
    playing = undefined;
    try {
      node.stop();
    } catch {
      // It already ended.
    }
    playhead.remove();
    playBtn.textContent = "▶ Play";
  }

  function movePlayhead(): void {
    if (!playing || !audioContext) return;
    const ms =
      playing.fromMs + (audioContext.currentTime - playing.startedAt) * 1000;
    const r = Math.floor(ms / rowMs);
    const holder = holders[r];
    if (holder) {
      if (playhead.parentElement !== holder) {
        holder.append(playhead);
        if (playing.follow) reveal(ms);
      }
      playhead.style.left = `${((ms - r * rowMs) / rowMs) * holder.clientWidth - 1}px`;
    }
    requestAnimationFrame(movePlayhead);
  }

  function playWord(): void {
    const word = selected === undefined ? undefined : words[selected];
    if (word) play(word.cutBeforeMs, word.cutAfterMs, false);
  }

  function togglePlay(): void {
    if (playing) {
      stop();
      return;
    }
    const word = selected === undefined ? undefined : words[selected];
    play(word ? word.cutBeforeMs : cursorMs, Infinity, true);
  }

  // MARK: Keys

  dialog.addEventListener("keydown", (event) => {
    // The player's own hot keys (⌥Space, ⌥←, Cmd+Z…) mustn't act behind the dialog.
    event.stopPropagation();
    const target = event.target;
    const inText = target === textInput;
    const inField =
      target instanceof HTMLInputElement || target instanceof HTMLSelectElement;
    /**
     * The word is selected in the text box, as it is after ↑, ↓ or Enter, and nothing typed
     * yet.  Then Space plays, rather than replacing the word with a space.
     */
    const untouchedText =
      inText &&
      textInput.value !== "" &&
      textInput.selectionStart === 0 &&
      textInput.selectionEnd === textInput.value.length;
    if (event.code === "Space" && (event.altKey || !inField || untouchedText)) {
      event.preventDefault();
      togglePlay();
    } else if (
      event.key === "Enter" &&
      !inField &&
      !(target instanceof HTMLButtonElement) &&
      selected !== undefined
    ) {
      event.preventDefault();
      textInput.focus();
      textInput.select();
    } else if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      (inText || !inField)
    ) {
      event.preventDefault();
      step(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" && inText) {
      event.preventDefault();
      step(1);
    } else if (
      (event.key === "Delete" || event.key === "Backspace") &&
      !inField
    ) {
      event.preventDefault();
      deleteSelected();
    }
  });
  dialog.addEventListener("keypress", (event) => event.stopPropagation());

  // MARK: Open and close

  rowSelect.addEventListener("input", () => {
    const keep = selected === undefined ? cursorMs : words[selected]!.startMs;
    rowMs = Number(rowSelect.value);
    stop();
    buildRows();
    reveal(keep, "center");
  });

  // The rows' canvases are as wide as the dialog was.  Start over when that changes.
  let lastWidth = 0;
  const resizeObserver = new ResizeObserver(() => {
    const width = list.clientWidth;
    if (width === lastWidth) return;
    lastWidth = width;
    for (const r of [...live.keys()]) unmount(r);
    observer?.disconnect();
    for (const holder of holders) observer?.observe(holder);
  });

  // Escape, as well as Done.  Every change is already made, so closing is always safe.
  dialog.addEventListener("close", () => {
    commitText();
    stop();
    void audioContext?.close();
    observer?.disconnect();
    resizeObserver.disconnect();
    dialog.remove();
    hooks.closed();
  });

  document.body.append(dialog);
  dialog.showModal();
  // Not the first control, which showModal() picks, so the keys work right away.
  list.focus({ preventScroll: true });
  buildRows();
  lastWidth = list.clientWidth;
  resizeObserver.observe(list);
  showCounts();
  const first = firstWordEndingAfter(hooks.startAtMs);
  select(first < words.length ? first : undefined);
  reveal(words[selected ?? -1]?.startMs ?? cursorMs, "center");
}
