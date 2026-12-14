/**
 * The kerning video (kerning-video.html):  press play, and the automatic kerning shows itself off.
 * It uses the kerning lab's settings and overrides, saved in this browser, as they were when the
 * page loaded.  Reload after changing them in the lab.
 * @module
 */

import { canvasRecorder } from "canvas-recorder-lib";
import { ease } from "canvas-recorder-lib/src/interpolate";
import type { Showable } from "canvas-recorder-lib/src/showable";
import { ComponentWithFixedDuration } from "canvas-recorder-lib/src/slide-components/fixed-duration";
import { InParallelComponent } from "canvas-recorder-lib/src/slide-components/in-parallel";
import { InSeriesComponent } from "canvas-recorder-lib/src/slide-components/in-series";
import { blackBackground } from "canvas-recorder-lib/src/utility";

import {
  AutoKerner,
  type KerningSettings,
  loadOverrides,
  loadSettings,
  pairKey,
  type PairKern,
} from "./auto-kern.ts";
import { drawLine, drawPairDiagram, formatEm, RULE_COLORS } from "./draw.ts";
import {
  inContext,
  SAMPLE_TEXTS,
  SHEET_CHARACTERS,
  TROUBLE_PAIRS,
} from "./pair-lists.ts";

// MARK: Shared

const settings = loadSettings();
const overrides = loadOverrides();
const kerner = new AutoKerner(settings, overrides);

/** The video is 16 × 9 units. */
const WIDTH = 16;
const TODAY_COLOR = "#9e9e9e";
const KERNED_COLOR = "white";
const NOTE_COLOR = "#bdbdbd";

/** The line font has no − (U+2212), so text drawn in it uses a hyphen. */
function ascii(text: string): string {
  return text.replaceAll("−", "-");
}

/** Kerners at other boldnesses, for the Boldness slide.  One per step of 0.05. */
const kernersByBoldness = new Map<number, AutoKerner>();
function kernerAt(boldness: number): AutoKerner {
  const key = Math.round(boldness * 20) / 20;
  let result = kernersByBoldness.get(key);
  if (!result) {
    const changed: KerningSettings = { ...settings, boldness: key };
    result = new AutoKerner(changed, overrides);
    kernersByBoldness.set(key, result);
  }
  return result;
}

/**
 * A slide:  a title at the top, a note at the bottom, and `draw()` in between.
 * One plain Showable inside a fixed duration, since nothing here is edited in the Visual Editor.
 */
function slide(
  title: string,
  duration: number,
  note: string,
  draw: (context: CanvasRenderingContext2D, timeInMs: number) => void,
): Showable {
  const result = new ComponentWithFixedDuration(title, duration);
  result.add({
    description: title,
    duration: 0,
    show({ context, timeInMs }) {
      drawLine(context, kerner, title, {
        x: WIDTH / 2,
        baseline: 0.95,
        size: 0.55,
        amount: 1,
        color: KERNED_COLOR,
        align: "center",
      });
      if (note) {
        drawLine(context, kerner, note, {
          x: WIDTH / 2,
          baseline: 8.65,
          size: 0.24,
          amount: 1,
          color: NOTE_COLOR,
          align: "center",
        });
      }
      draw(context, timeInMs);
    },
  });
  return result;
}

/**
 * 0 to 1 and back, over and over:  `hold0` ms at 0, `move` ms easing to 1, `hold1` ms at 1, `move` back.
 * @param offset Start later in the cycle, in ms.
 */
function cycle(
  timeInMs: number,
  hold0: number,
  move: number,
  hold1: number,
  offset = 0,
): number {
  const period = hold0 + move + hold1 + move;
  const t = (((timeInMs - offset) % period) + period) % period;
  if (t < hold0) return 0;
  if (t < hold0 + move) return ease((t - hold0) / move);
  if (t < hold0 + move + hold1) return 1;
  return 1 - ease((t - hold0 - move - hold1) / move);
}

/** Today, then kerned, then today…, every `halfPeriod` ms. */
function flicker(timeInMs: number, halfPeriod = 700): number {
  return Math.floor(timeInMs / halfPeriod) % 2;
}

/** A label at the top right:  "today" or "kerned". */
function stateLabel(context: CanvasRenderingContext2D, amount: number) {
  drawLine(context, kerner, amount >= 0.5 ? "kerned" : "today", {
    x: WIDTH - 0.4,
    baseline: 1.75,
    size: 0.3,
    amount: 1,
    color: amount >= 0.5 ? "#81c784" : TODAY_COLOR,
    align: "right",
  });
}

/** Lines of text, as big as fits, centered.  `amount` 1 is kerned. */
function drawLines(
  context: CanvasRenderingContext2D,
  lines: readonly string[],
  amount: number,
  top: number,
  bottom: number,
  maxSize: number,
) {
  const widest = Math.max(...lines.map((line) => kerner.layout(line, 0).width));
  const lineHeight = (bottom - top) / lines.length;
  const size = Math.min(maxSize, (WIDTH - 1) / widest, lineHeight / 1.6);
  lines.forEach((line, index) => {
    drawLine(context, kerner, line, {
      x: WIDTH / 2,
      baseline: top + index * lineHeight + lineHeight * 0.7,
      size,
      amount,
      color: amount >= 0.5 ? KERNED_COLOR : TODAY_COLOR,
      align: "center",
    });
  });
}

/** The pairs `kerner` has, as PairKern objects. */
function pairsOf(keys: readonly string[]): PairKern[] {
  return keys.flatMap((key) => {
    const [a, b] = [...key];
    const pair = a && b ? kerner.pair(a, b) : undefined;
    return pair ? [pair] : [];
  });
}

/**
 * A grid of pairs in context.  Each cell is today (gray) over kerned (white), or one line that
 * slides between them.
 */
function drawGrid(
  context: CanvasRenderingContext2D,
  pairs: readonly PairKern[],
  columns: number,
  options: {
    readonly top: number;
    readonly bottom: number;
    /** A number to slide every cell, or undefined to stack today over kerned. */
    readonly amount: (column: number, row: number) => number | undefined;
  },
) {
  const rows = Math.ceil(pairs.length / columns);
  const cellWidth = (WIDTH - 0.6) / columns;
  const cellHeight = (options.bottom - options.top) / rows;
  pairs.forEach((pair, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const centerX = 0.3 + (column + 0.5) * cellWidth;
    const top = options.top + row * cellHeight;
    const text = inContext(pairKey(pair.a, pair.b));
    const amount = options.amount(column, row);
    const lines =
      amount === undefined
        ? ([
            [0, TODAY_COLOR],
            [1, KERNED_COLOR],
          ] as const)
        : ([[amount, KERNED_COLOR]] as const);
    const labelSpace = 0.3;
    const lineHeight = (cellHeight - labelSpace) / lines.length;
    const size = Math.min(
      lineHeight / 1.55,
      (cellWidth * 0.85) / kerner.layout(text, 0).width,
    );
    lines.forEach(([value, color], line) => {
      drawLine(context, kerner, text, {
        x: centerX,
        baseline: top + line * lineHeight + size * 1.25,
        size,
        amount: value,
        color,
        align: "center",
      });
    });
    drawLine(context, kerner, ascii(formatEm(pair.kern)), {
      x: centerX,
      baseline: top + cellHeight - 0.08,
      size: 0.16,
      amount: 1,
      color: RULE_COLORS[pair.rule],
      align: "center",
    });
  });
}

// MARK: Slides

function intro(): Showable {
  const lines = [
    "A first attempt, for the line font.",
    "Each pair's spacing comes from the shapes of its two letters.",
    "The settings and hand overrides come from the Kerning Lab, in this browser.",
  ];
  const s = settings;
  const summary =
    // The line font has no "·".
    `Target gap ${s.targetGap} sw, depth ${s.depth} em, closing ${s.closingAngle}°, ` +
    `min clearance ${s.minClearance} sw, strength ${s.strength}, ignore below ${s.ignoreBelow} em` +
    (overrides.size ? `, ${overrides.size} overrides` : "");
  return slide("Automatic Kerning", 8000, summary, (context, timeInMs) => {
    lines.forEach((line, index) => {
      drawLine(context, kerner, line, {
        x: WIDTH / 2,
        baseline: 2.1 + index * 0.55,
        size: 0.3,
        amount: 1,
        color: NOTE_COLOR,
        align: "center",
      });
    });
    const amount = cycle(timeInMs, 1500, 1200, 2500, 0);
    drawLine(context, kerner, "To AV Ty", {
      x: WIDTH / 2,
      baseline: 6.6,
      size: 1.6,
      amount,
      color: KERNED_COLOR,
      align: "center",
    });
    stateLabel(context, amount);
  });
}

function flickerSlide(
  title: string,
  lines: readonly string[],
  duration: number,
): Showable {
  return slide(
    title,
    duration,
    "Switching every 0.7 seconds.  Differences too small to see side by side jump out.",
    (context, timeInMs) => {
      const amount = flicker(timeInMs);
      drawLines(context, lines, amount, 1.6, 8.2, 0.75);
      stateLabel(context, amount);
    },
  );
}

function rulesSlide(): Showable {
  const pairs = pairsOf(["To", "AV", "LY"]);
  return slide(
    "What the Rules See",
    18000,
    "Yellow:  the gap the area model averages.  Orange, blue:  the edges it sees.  Red:  the closest ink.  Gray:  today.",
    (context, timeInMs) => {
      const amount = cycle(timeInMs, 1500, 1500, 3000);
      const size = 2.3;
      pairs.forEach((pair, index) => {
        const centerX = ((index + 0.5) * WIDTH) / pairs.length;
        const width = (pair.usual + 0.6) * size;
        drawPairDiagram(context, kerner, pair, {
          x: centerX - width / 2,
          baseline: 5.9,
          size,
          amount,
          hairline: 0.012,
        });
        drawLine(
          context,
          kerner,
          `${pair.a}${pair.b}:  ${ascii(formatEm(pair.kern))} em, ${pair.rule}`,
          {
            x: centerX,
            baseline: 7.5,
            size: 0.26,
            amount: 1,
            color: RULE_COLORS[pair.rule],
            align: "center",
          },
        );
      });
      stateLabel(context, amount);
    },
  );
}

function troubleSlide(): Showable {
  const pairs = pairsOf(TROUBLE_PAIRS).slice(0, 30);
  return slide(
    "Classic Trouble Pairs",
    15000,
    "Each pair between H's or n's, sliding from today to kerned.  The number is the change, in em.",
    (context, timeInMs) => {
      drawGrid(context, pairs, 6, {
        top: 1.4,
        bottom: 8.3,
        amount: (column, row) =>
          cycle(timeInMs, 1500, 1000, 3500, (column + row) * 120),
      });
    },
  );
}

function biggestSlide(): Showable {
  const chars = [...SHEET_CHARACTERS];
  const all: PairKern[] = [];
  for (const a of chars) {
    for (const b of chars) {
      const pair = kerner.pair(a, b);
      if (pair) all.push(pair);
    }
  }
  const biggest = all
    .sort((x, y) => Math.abs(y.kern) - Math.abs(x.kern))
    .slice(0, 18);
  return slide(
    "The Biggest Changes",
    12000,
    `Of all ${all.length} pairs of ${chars.length} characters.  Gray:  today.  White:  kerned.`,
    (context) => {
      drawGrid(context, biggest, 6, {
        top: 1.4,
        bottom: 8.3,
        amount: () => undefined,
      });
    },
  );
}

function boldnessSlide(): Showable {
  const text = "To Ty AV LT P. ky f(x) 11";
  const low = 0.4;
  const high = 2.4;
  const duration = 16000;
  return slide(
    "Boldness",
    duration,
    "Kerning is computed for each boldness:  a bolder letter has less room around it.  Gray:  today.",
    (context, timeInMs) => {
      const boldness =
        low +
        ((high - low) * (1 - Math.cos((2 * Math.PI * timeInMs) / duration))) /
          2;
      const atBoldness = kernerAt(boldness);
      const size = Math.min(
        1.1,
        (WIDTH - 1.5) / atBoldness.layout(text, 0).width,
      );
      for (const [baseline, amount, color] of [
        [4.3, 1, KERNED_COLOR],
        [6.9, 0, TODAY_COLOR],
      ] as const) {
        drawLine(context, atBoldness, text, {
          x: WIDTH / 2,
          baseline,
          size,
          amount,
          color,
          align: "center",
        });
      }
      drawLine(context, kerner, `boldness ${boldness.toFixed(2)}`, {
        x: WIDTH - 0.4,
        baseline: 1.75,
        size: 0.3,
        amount: 1,
        color: NOTE_COLOR,
        align: "right",
      });
    },
  );
}

/** Greedy word wrap, measured kerned. */
function wrap(text: string, widthEm: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const tryLine = line ? `${line} ${word}` : word;
    if (line && kerner.layout(tryLine, 0).width > widthEm) {
      lines.push(line);
      line = word;
    } else {
      line = tryLine;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function paragraphSlide(): Showable {
  const text =
    "There are seven ways to draw a star with seven points, and two of them can be drawn " +
    "without lifting the pen.  To see why, try it yourself:  pick any vertex, and follow the " +
    "edges.  Every polynomial of odd degree has at least one real root, because its graph has " +
    'to cross the axis.  "Kerning" is the space between two letters.  Typography:  WAVE, ' +
    "Yoyo, f(x) = (x + 1)².";
  const size = 0.3;
  const columnWidth = 7.2;
  const lines = wrap(text, columnWidth / size);
  return slide(
    "A Paragraph",
    14000,
    "The same text, wrapped the same way.",
    (context) => {
      for (const [left, amount, label] of [
        [0.5, 0, "today"],
        [8.3, 1, "kerned"],
      ] as const) {
        drawLine(context, kerner, label, {
          x: left,
          baseline: 1.9,
          size: 0.28,
          amount: 1,
          color: amount ? "#81c784" : TODAY_COLOR,
        });
        lines.forEach((line, index) => {
          drawLine(context, kerner, line, {
            x: left,
            baseline: 2.7 + index * size * 1.55,
            size,
            amount,
            color: amount ? KERNED_COLOR : TODAY_COLOR,
          });
        });
      }
    },
  );
}

// MARK: The video

function makeKerningVideo(): Showable {
  const slides = new InSeriesComponent({ description: "Slides" });
  for (const make of [
    intro,
    () =>
      flickerSlide(
        "Flicker",
        [
          SAMPLE_TEXTS[0]!,
          SAMPLE_TEXTS[1]!,
          SAMPLE_TEXTS[3]!,
          SAMPLE_TEXTS[6]!,
        ],
        12000,
      ),
    rulesSlide,
    troubleSlide,
    biggestSlide,
    boldnessSlide,
    () =>
      flickerSlide(
        "Math",
        [
          "f(x) = (x + 1)²",
          "y = 2x + 7 and y' = 2",
          "[0, 1] and {x, y} and (j, k)",
          "π/2 and 2π and θ²",
        ],
        10000,
      ),
    () =>
      flickerSlide(
        "Lowercase and Capitals",
        [SAMPLE_TEXTS[4]!, SAMPLE_TEXTS[5]!, SAMPLE_TEXTS[7]!],
        10000,
      ),
    paragraphSlide,
  ]) {
    slides.add(make());
  }
  const video = new InParallelComponent("Kerning");
  video.add(blackBackground);
  video.add(slides);
  return video;
}

// The slides are drawn for 16 × 9.
canvasRecorder.lockSize();
// Don't await this.  See canvasRecorder.start().
canvasRecorder.start(makeKerningVideo(), { name: "kerning" });
