import { myRainbow } from "canvas-recorder-lib/src/glib/my-rainbow";
import { ease, TimedKeyframe } from "canvas-recorder-lib/src/interpolate";
import { Showable } from "canvas-recorder-lib/src/showable";
import { ComponentWithFixedDuration } from "canvas-recorder-lib/src/slide-components/fixed-duration";
import {
  TextFormatComponent,
  TextSpanComponent,
} from "canvas-recorder-lib/src/slide-components/multi-text";
import { MultiText2Component } from "canvas-recorder-lib/src/slide-components/multi-text-2";

import { bottomNote, title } from "./multi-text-manual.ts";

const DURATION_MS = 14000;
const MORPH_MS = 1000;

/**
 * Show each value for a while, and morph from each one to the next.
 *
 * Every value gets two keyframes, when it arrives and when it leaves.  The text stands still
 * between two keyframes with the same value.
 * @param values `[time, value]`, where `time` is when to start morphing into that value.
 */
function morphs(
  first: string,
  ...values: (readonly [time: number, value: string])[]
): TimedKeyframe<string>[] {
  const result: TimedKeyframe<string>[] = [{ time: 0, value: first }];
  for (const [time, value] of values) {
    result.push(
      { time, value: result.at(-1)!.value, easeAfter: ease },
      { time: time + MORPH_MS, value },
    );
  }
  return result;
}

type Text = string | TimedKeyframe<string>[];

/**
 * @param spans Strings are in the normal format.  Each one in `[brackets]` is in the format for
 * things to notice.
 */
function demo(
  options: ConstructorParameters<typeof MultiText2Component>[0] & {
    size: number;
    highlight: string;
    highlightSize?: TimedKeyframe<number>[];
  },
  ...spans: (Text | readonly [Text])[]
): MultiText2Component {
  const { size, highlight, highlightSize, ...rest } = options;
  const result = new MultiText2Component(rest);
  result.addFixed({
    child: new TextFormatComponent({ name: "normal", color: "white", size }),
  });
  result.addFixed({
    child: new TextFormatComponent({
      name: "highlight",
      color: highlight,
      size: highlightSize ?? size,
    }),
  });
  for (const span of spans) {
    const isHighlighted =
      Array.isArray(span) && (span.length === 1 || !("time" in span[0]));
    const content = (isHighlighted ? span[0] : span) as Text;
    result.addFixed({
      child: new TextSpanComponent({
        content,
        style: isHighlighted ? "highlight" : "normal",
      }),
    });
  }
  return result;
}

/** The "Multi Text 2: Morphing" slide. */
export function multiText2(): Showable {
  const result = new ComponentWithFixedDuration(
    "Multi Text 2: Morphing",
    DURATION_MS,
  );
  const parts: Showable[] = [
    title("Multi Text 2: Morphing"),
    demo(
      {
        description: "One span changes, and the rest make room",
        position: { x: 8, y: 1.35 },
        width: 15,
        size: 0.6,
        highlight: myRainbow.cyan,
      },
      "I used ",
      [
        morphs(
          "24 ",
          [1000, "174 "],
          [3500, "8 "],
          [6000, "1024 "],
          [8500, "∞ "],
          [11500, "24 "],
        ),
      ],
      "terms",
    ),
    demo(
      {
        description: "From nothing, and to nothing",
        position: { x: 0.75, y: 2.75 },
        width: 14.5,
        anchorX: "left",
        alignment: "left",
        size: 0.6,
        highlight: myRainbow.yellow,
      },
      "The ",
      [morphs("", [1500, "quick "], [9000, ""])],
      [morphs("", [2250, "brown "], [10000, ""])],
      "fox jumps ",
      [morphs("", [4000, "over"], [7500, "into"], [11000, ""])],
    ),
    demo(
      {
        description: "Word wrap, with overlapping changes",
        position: { x: 0.75, y: 3.9 },
        width: 6.75,
        anchorX: "left",
        alignment: "left",
        size: 0.4,
        highlight: myRainbow.orange,
      },
      "When one ",
      [morphs("word ", [2000, "long phrase "], [8000, "word "])],
      "changes, the others find a new place, and ",
      [morphs("move ", [2500, "slowly fly "], [8500, "move "])],
      "to the next line ",
      [morphs("once", [3000, "only once"], [9000, "once"])],
      ".",
    ),
    demo(
      {
        description: "Font Size",
        position: { x: 15.25, y: 3.9 },
        width: 6.75,
        anchorX: "right",
        alignment: "right",
        size: 0.4,
        highlight: myRainbow.green,
        highlightSize: [
          { time: 0, value: 0.4 },
          { time: 3500, value: 0.4, easeAfter: ease },
          { time: 5500, value: 0.7 },
          { time: 9500, value: 0.7, easeAfter: ease },
          { time: 11500, value: 0.4 },
        ],
      },
      "Changing the ",
      ["Font Size "],
      "or the Boldness can move a line break, too.",
    ),
    bottomNote(
      "Each colored Text Span has keyframes for its Content. Every schedule has its own timing, and they can overlap. An easing of hold jumps, like Multi Text always does.",
      { color: "#9a9a9a" },
    ),
  ];
  parts.forEach((child) => result.addFixed({ child }));
  return result;
}
