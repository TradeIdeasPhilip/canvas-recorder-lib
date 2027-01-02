// MARK: Multi Text

import { Point } from "bezier-js";
import { ReadOnlyRect } from "phil-lib/misc";
import { Font } from "../glib/letters-base.ts";
import {
  MIN_BOLDNESS,
  MIN_FONT_SIZE,
  MIN_FONT_WIDTH,
} from "../glib/line-font.ts";
import {
  checkCharacters,
  FONT_NAMES,
  FontName,
  makeFontByName,
  MissingCharacters,
} from "../glib/font-choices.ts";
import {
  LaidOut,
  ParagraphLayout,
  WordInPlace,
} from "../glib/paragraph-layout.ts";
import { PathShape } from "../glib/path-shape.ts";
import {
  PointScheduleInfo,
  SelectScheduleInfo,
  NumberScheduleInfo,
  StringScheduleInfo,
  StringScalarInfo,
  ColorScheduleInfo,
} from "../schedule-helper.ts";
import {
  ComponentOptions,
  firstWords,
  ShowOptions,
  Showable,
  ShowableParent,
  ScheduleInfo,
  Scalar,
} from "../showable.ts";
import { DurationAgnosticComponent } from "./duration-agnostic.ts";
import { showError } from "./show-error.ts";
import {
  EffectLetter,
  isTextEffect,
  TextEffect,
  TEXT_EFFECT,
} from "./text-effect.ts";
import { TimedKeyframe } from "../interpolate.ts";
// Type-only: registry.ts imports this module, so a runtime import would be circular.
import type { ComponentRegistryEntry } from "./registry.ts";
// Only for the links in the documentation comments.  It extends MultiTextComponent, so a runtime import would be circular.
import type { MultiText2Component } from "./multi-text-2.ts";

/**
 * This is needed as a default in some places but should never actually be used.
 */
/** Made the first time it's needed, so this module loads without a browser. */
let baseFont: Font | undefined;

const TEXT_FORMAT_LIST = Symbol("Text Format List");
function getFormat(
  name: string,
  available: readonly TextFormatComponent[],
): TextFormatComponent | undefined {
  return available.findLast((component) => component.nameScalar.value == name);
}
/**
 *
 * @param options The incoming options, which might include formatters from MultiTextComponent ancestors.
 * @param current New formatters
 * @returns A list of formatters.
 * Any and all formatters read of `options` will come first,
 * followed by the formatters associated with the `current` MultiTextComponent.
 */
function extractTextFormatList(
  options: ShowOptions & {
    [TEXT_FORMAT_LIST]?: readonly TextFormatComponent[];
  },
  current: readonly TextFormatComponent[],
) {
  if (options[TEXT_FORMAT_LIST]) {
    return [...options[TEXT_FORMAT_LIST], ...current];
  } else {
    return current;
  }
}
/**
 *
 * @param options These are the incoming options.
 * Start from a copy of these.
 * @param textFormatList Add these into the options,
 * replacing any previous TEXT_FORMAT_LIST.
 * Presumably you created this list from a call to {@link extractTextFormatList}().
 * So one immutable array will be replacing another.
 * But the contents of the array will only grow, with new formatters being added to the end.
 * @returns A new ShowableOptions to share with children.
 * This will contain the next list of formatters.
 */
function setTextFormatList(
  options: ShowOptions,
  textFormatList: readonly TextFormatComponent[],
) {
  return { ...options, [TEXT_FORMAT_LIST]: textFormatList };
}

// MARK: Reading schedules

/**
 * Reads a schedule's value.  Usually that's its value at one time,
 * `(schedule) => schedule.at(timeInMs)`.
 *
 * Multi Text 2 also lays the text out the way it will be after one change and before the next.
 * When changes overlap, that isn't what the schedules say at any one time.
 */
export type ScheduleReader = <T>(schedule: { at(timeInMs: number): T }) => T;

// MARK: Stroking

/** How to stroke some text, once its path is known. */
export type TextLook = {
  readonly color: string;
  readonly strokeWidth: number;
  readonly alpha: number;
};

/**
 * A function that strokes a path with this look.
 * A Multi Text uses these as tags:  see {@link EffectLetter.tag}.
 */
export function strokeWith({ color, strokeWidth, alpha }: TextLook) {
  return ({ context }: ShowOptions, pathShape: PathShape): void => {
    context.strokeStyle = color;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineWidth = strokeWidth;
    context.globalAlpha = alpha;
    context.stroke(pathShape.canvasPath);
    context.globalAlpha = 1;
  };
}

/** The fonts used most recently, by everything that makes them different.  The last one is the newest. */
const recentFonts = new Map<string, Font>();
/** Enough for a `shrink font` search, or for both ends of a few changes at once. */
const MAX_RECENT_FONTS = 50;
/**
 * {@link makeFontByName}, remembering the last few.  The Line Font takes most of a millisecond
 * to build, and one frame can need several sizes.
 */
function recentFont(
  name: FontName,
  options: {
    readonly size: number;
    readonly width: number;
    readonly boldness: number;
    readonly obliqueness: number;
  },
): Font {
  const { size, width, boldness, obliqueness } = options;
  const key = [name, size, width, boldness, obliqueness].join("|");
  const font = recentFonts.get(key) ?? makeFontByName(name, options);
  // Move it to the end.
  recentFonts.delete(key);
  recentFonts.set(key, font);
  if (recentFonts.size > MAX_RECENT_FONTS) {
    recentFonts.delete(recentFonts.keys().next().value!);
  }
  return font;
}

// MARK: Format strings

/** One piece of a format string:  a format's name, and the text after it. */
export type FormattedSpan = {
  readonly format: string;
  readonly content: string;
};

const FORMAT_STRING_SPLITTER = /^⸨([^⸨⸩]*)⸩([^⸨⸩]*)(.*)$/s;

/**
 * Split a format string, `"⸨format1⸩content1⸨format2⸩content2"`, into its spans.
 *
 * This is what {@link MultiTextComponent.addText1} and {@link MultiTextComponent.setSpans} read.
 * Each `⸨name⸩` names a Text Format, and the content after it, up to the next `⸨`, is one span.
 * There's no way to escape `⸨` or `⸩`, so content can't contain them.
 *
 * @throws If `all` isn't empty and doesn't start with a format.
 */
export function parseFormatString(all: string): FormattedSpan[] {
  const result: FormattedSpan[] = [];
  while (all != "") {
    const pieces = FORMAT_STRING_SPLITTER.exec(all);
    if (!pieces) {
      throw new Error("Invalid here:  " + all);
    }
    result.push({ format: pieces[1], content: pieces[2] });
    all = pieces[3];
  }
  return result;
}

// MARK: Auto Sizing

/**
 * How the frame's **width** constrains the text.
 *
 * * `unbounded` — ignore Width entirely.  No word wrap, so the text is as wide
 *   as it wants to be, and only a "\n" starts a new line.
 * * `wrap` — Width is a word wrap limit.  This is the traditional text box,
 *   and it is the default.
 * * `scale` — Width is a target.  Lay the text out with no wrapping, then
 *   scale the finished block until it is exactly Width wide.
 * * `wrap, then scale` — wrap to Width, and *additionally* scale down if a
 *   single unbreakable word still doesn't fit.  A safety net, not a layout.
 *
 * `scale` here means a uniform transform applied to the finished paragraph.
 * The line breaks never move, so the paragraph keeps its shape and only
 * changes size.  Contrast {@link HEIGHT_MODES}'s `shrink font`.
 */
export const WIDTH_MODES = [
  "unbounded",
  "wrap",
  "scale",
  "wrap, then scale",
] as const;

/**
 * How the frame's **height** constrains the text.
 *
 * * `unbounded` — ignore Height.  The paragraph is as tall as it needs to be.
 *   This is the default, and it's what every version before auto sizing did.
 * * `scale` — scale the finished block so it fits Height.  Cheap and exact:
 *   the answer is Height divided by the measured height, and the line breaks
 *   don't move.
 * * `shrink font` — shrink the *font* and lay out again until the result fits
 *   Height.  The line breaks do move, so the paragraph changes shape, which is
 *   the only way to chase a width and a height at the same time.  This is the
 *   expensive one:  it searches, so it costs several layouts per frame.  See
 *   {@link MultiTextComponent.autoSizeScalar} for how to pay that cost once.
 */
export const HEIGHT_MODES = ["unbounded", "scale", "shrink font"] as const;

/**
 * What {@link MultiTextComponent.layoutAt}() returns:  everything you need to
 * know about what show() is about to draw, without drawing it.
 *
 * To reproduce what show() draws:  turn by {@link quarterTurns} about
 * {@link pivot}, translate by {@link offset}, scale by {@link scale}, then draw
 * {@link laidOut} in its own coordinates.  In that order.
 */
export type PlacedText = {
  /**
   * The paragraph in its own coordinates, where the top of the first line is
   * at y = 0 and x = 0 is the left edge of the wrap width.
   *
   * This is the layout *before* {@link scale} is applied, so `laidOut.width`
   * and `laidOut.height` both need multiplying by `scale` to get the size the
   * text actually takes up on screen.
   */
  readonly laidOut: LaidOut;
  /**
   * Which Text Span each word came from, counting from 0 among the spans.
   * See {@link EffectLetter.spanIndex}.
   */
  readonly spanIndexOf: ReadonlyMap<WordInPlace["wordInfo"], number>;
  /**
   * Where the top left of the (scaled) paragraph lands.
   *
   * Anyone measuring the text needs to include this.  The layout alone says
   * how big the text is, not where it ends up.
   */
  readonly offset: Point;
  /**
   * The uniform scale factor auto sizing chose.  1 when nothing is being
   * scaled, which includes every mode that leaves Width Mode on `wrap` and
   * Height Mode on `unbounded`.
   */
  readonly scale: number;
  /**
   * The font size multiplier that `shrink font` chose, or 1 for every other
   * mode.  Reported mostly so you can see what the search decided.
   */
  readonly sizeMultiplier: number;
  /** Quarter turns clockwise, from {@link MultiTextComponent.rotationScalar}.  0 for none. */
  readonly quarterTurns: QuarterTurns;
  /** What the text turns about:  Position, the one point that never moves. */
  readonly pivot: Point;
  /**
   * Where the finished text actually is, in this component's coordinates:
   * after scaling and turning.  What an overlay should outline.
   */
  readonly box: ReadOnlyRect;
};

/** What a Multi Text is about to stroke.  See {@link MultiTextComponent.textToDraw}. */
export type TextToDraw = {
  readonly placed: PlacedText;
  /** Every letter, for a text effect. */
  letters(): readonly EffectLetter[];
  /** What to stroke when there's no text effect, by tag. */
  paths(): Map<unknown, PathShape>;
};

// MARK: Rotation

/**
 * How the text is turned, as it looks on screen.  The index is the number of
 * quarter turns clockwise.
 *
 * Only quarter turns, deliberately.  At 90° the word wrap width is simply the
 * frame's other side; at 30° there's no sensible one.  Any other angle, and
 * any animated spin, is what a Slide is for.
 */
export const ROTATIONS = [
  "none",
  "90° clockwise",
  "180°",
  "90° counterclockwise",
] as const;

export type QuarterTurns = 0 | 1 | 2 | 3;

/** Turn a point about the origin.  Clockwise as seen on screen, where y points down. */
function turn({ x, y }: Point, quarterTurns: QuarterTurns): Point {
  switch (quarterTurns) {
    case 1:
      return { x: -y, y: x };
    case 2:
      return { x: -x, y: -y };
    case 3:
      return { x: y, y: -x };
    default:
      return { x, y };
  }
}

/** The rectangle `rect` covers after turning it about the origin.  Exact, since a quarter turn keeps it axis-aligned. */
function turnRect(
  rect: ReadOnlyRect,
  quarterTurns: QuarterTurns,
): ReadOnlyRect {
  const a = turn({ x: rect.x, y: rect.y }, quarterTurns);
  const b = turn(
    { x: rect.x + rect.width, y: rect.y + rect.height },
    quarterTurns,
  );
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  };
}

/** Where an anchor puts the text relative to {@link MultiTextComponent.positionSchedule}. */
const ANCHOR_FRACTION = {
  left: 0,
  center: 0.5,
  right: 1,
  top: 0,
  middle: 0.5,
  bottom: 1,
} as const;

/**
 * Use this to combine multiple formats into one paragraph.
 *
 * **Frozen (2027-01-01).**  Existing videos count on what this draws, so it doesn't change.
 * New features go in {@link MultiText2Component}, which does everything this does, and morphs.
 * That class extends this one, for the frame, the sizing, the spans and the Visual Editor's panels.
 *
 * This contains a sequence of TextSpanComponent objects with the text to display.
 * And a sequence of TextFormatComponent objects with formatting instructions.
 * Each TextSpanComponent object points to a TextFormatComponent object by name.
 * Presumably a lot of formatting will be reused, like "normal" and bold.
 *
 * In the Visual Editor, ✎ Edit Text… (in the Text Frame panel) edits the Text Span children as
 * one piece of text, with a menu in front of each part naming its format.  See {@link setSpans}.
 * Text Formats are still edited one at a time, in the component list.
 * Ideally it would be impossible to add a TextSpanComponent or a TextFormatComponent to anything but one of these components.
 * And these components should have two *preferred* types of children:  TextSpanComponent or TextFormatComponent.
 *
 * Currently we print a warning on the screen for any errors.
 *
 * We can now have other children.
 * TextSpanComponent and TextFormatComponent have special meanings.
 * So does a text effect, like HandwritingEffectComponent:  at most one, which changes
 * how the text is stroked.  See {@link TEXT_EFFECT}.
 * Any other children are drawn like normal.
 * These children are drawn before the TextSpanComponents are drawn.
 * One reason is that descendants get full access to this component's formatters.
 * So a top level Multi Text can create formatters shared by other Multi Text Components.
 * This includes Multi Text Components that are wrapped in other components.
 */
export class MultiTextComponent extends DurationAgnosticComponent {
  readonly registryKey: string;
  /** The first few words of its Text Spans, at their first keyframes.  See {@link Showable.madeName}. */
  madeName(): string {
    return firstWords(
      this.children
        .map(({ child }) => child)
        .filter((child) => child instanceof TextSpanComponent)
        .map((span) => span.contentSchedule.at(0))
        .join(""),
    );
  }
  /**
   * Text Span and Text Format are what a Multi Text is made of, so offer them first.
   * Text Format and the text effects only work as direct children of a Multi Text, so
   * they are hidden everywhere else and have to be added back here.
   */
  protected override customizeComponentChoices(
    choices: string[],
    purpose: "insert" | "wrap",
    registry: ReadonlyMap<string, ComponentRegistryEntry>,
  ): void {
    if (purpose !== "insert") return;
    const effects = [...registry]
      .filter(([, entry]) => entry.isTextEffect)
      .map(([key]) => key);
    choices.unshift("Text Span", "Text Format", ...effects);
  }
  /**
   * Spans added by {@link addText} and {@link addText1}:  text the *program* owns.
   *
   * They're drawn after every Text Span child, but they aren't children, so the Visual Editor
   * never sees them and they're never saved.  That's on purpose.  A program may rebuild them on
   * every frame from live values (`clearText().addText1(…)` inside `show()`), and as children
   * they would change the tree, and mark the video as changed, on every frame.
   * They used to be replaceable children.  Loading a save replaced them with new objects, and
   * the program went on changing the old ones, which were no longer in the tree.
   *
   * Text that the Visual Editor should show, save and undo belongs in Text Span children
   * instead.  See {@link setSpans}.
   */
  readonly #programText = new Array<TextSpanComponent>();
  /**
   * Create, initialize, and add a TextSpanComponent to this MultiTextComponent.
   *
   * The span is hidden from the Visual Editor and never saved.  See {@link clearText}.
   * @param style The name of the style to apply to this text.
   * @param content The text to display.
   * @returns `this`, for chaining.
   */
  addText(style: string, content: string): this {
    const span = new TextSpanComponent();
    span.styleSchedule.set(style);
    span.contentSchedule.set(content);
    this.#programText.push(span);
    return this;
  }
  /**
   * `component.addText1("⸨format1⸩content1⸨format2⸩content2⸨format3⸩content3")`
   * is equivalent to
   * `component.addText("format1", "content1").addText("format2", "content2").addText("format3", "content3")`
   *
   * Like {@link addText}, this text is hidden from the Visual Editor and never saved, so it's
   * the right choice for text built from live values, even on every frame.  For text the user
   * should be able to edit, use {@link setSpans}.
   * @param all A string containing all of the text and styles to add.  See {@link parseFormatString}.
   * @returns this;
   */
  addText1(all: string): this {
    for (const { format, content } of parseFormatString(all)) {
      this.addText(format, content);
    }
    return this;
  }
  /**
   * Remove all TextSpanComponent objects created by addText() or addText1().
   */
  clearText() {
    this.#programText.length = 0;
    return this;
  }
  /** True if {@link addText} or {@link addText1} added text that {@link clearText} hasn't removed. */
  get hasProgramText(): boolean {
    return this.#programText.length > 0;
  }

  // MARK: Editable spans

  /**
   * The Text Span children the Visual Editor can add and remove, in order.
   *
   * Not the spans from {@link addText}, and not Text Spans added in TypeScript with `addFixed()`.
   */
  editableSpans(): TextSpanComponent[] {
    return this.replaceableComponents!.get().filter(
      (child): child is TextSpanComponent => child instanceof TextSpanComponent,
    );
  }
  /**
   * The {@link editableSpans} as one format string, using their values at time 0.
   * The inverse of {@link setSpans}.
   */
  getSpans(): string {
    return this.editableSpans()
      .map((span) => {
        const { style, content } = span.get(0);
        return `⸨${style}⸩${content}`;
      })
      .join("");
  }
  /**
   * Make the {@link editableSpans} match a format string, the same format {@link addText1} reads.
   *
   * Unlike addText1(), these spans are real children:  the Visual Editor shows, saves and
   * undoes them.  So set them once, as the starting text, never inside `show()`.  Every
   * change is an edit.
   *
   * The existing spans are reused, in order, so typing a letter changes one span and nothing
   * else.  A span's Content or Style is only changed if its value at time 0 differs, and then
   * it gets that single value, which flattens any animation it had.  New spans go right after
   * the last span (at the end, if there were none) and extra spans are removed from the end.
   * Other children keep their places.  The list of children only changes when the number of
   * spans does.
   * @param value See {@link parseFormatString}.
   * @returns `this`, for chaining.
   * @throws If `value` isn't a valid format string.  Nothing changes.
   */
  setSpans(value: string): this {
    const wanted = parseFormatString(value);
    const spans = this.editableSpans();
    wanted.forEach(({ format, content }, index) => {
      const span = spans[index];
      if (!span) return;
      const current = span.get(0);
      if (current.content !== content) span.contentSchedule.set(content);
      if (current.style !== format) span.styleSchedule.set(format);
    });
    if (wanted.length !== spans.length) {
      const children = this.replaceableComponents!.get();
      if (wanted.length < spans.length) {
        const removed = new Set<Showable>(spans.slice(wanted.length));
        this.replaceableComponents!.replace(
          children.filter((child) => !removed.has(child)),
        );
      } else {
        const added = wanted
          .slice(spans.length)
          .map(
            ({ format, content }) =>
              new TextSpanComponent({ content, style: format }),
          );
        const last = spans.at(-1);
        const at = last ? children.indexOf(last) + 1 : children.length;
        children.splice(at, 0, ...added);
        this.replaceableComponents!.replace(children);
      }
    }
    return this;
  }

  // MARK: Formats in scope

  /**
   * Every Text Format this Multi Text's spans can use, in the order {@link show} searches them:
   * the formats of the outermost Multi Text first, this one's own last.
   * When two share a name, the *last* one wins.
   */
  #formatsInScope(): TextFormatComponent[] {
    const chain: MultiTextComponent[] = [];
    let node: ShowableParent | undefined = this;
    while (node) {
      if (node instanceof MultiTextComponent) chain.unshift(node);
      node = node.parent;
    }
    return chain.flatMap((multiText) => multiText.#ownFormatters());
  }
  /**
   * The names this Multi Text's spans can use:  its own Text Formats', then those of each
   * Multi Text it's inside, nearest first.  Each name once.
   *
   * {@link show} finds the outer Multi Texts while drawing.  This walks up the `parent` chain
   * instead, so it works any time.
   */
  formatNamesInScope(): string[] {
    const names: string[] = [];
    let node: ShowableParent | undefined = this;
    while (node) {
      if (node instanceof MultiTextComponent) {
        names.push(
          ...node.#ownFormatters().map((format) => format.nameScalar.value),
        );
      }
      node = node.parent;
    }
    return [...new Set(names)];
  }
  /** The Text Format that a span in this Multi Text named `name` would use, or undefined. */
  formatInScope(name: string): TextFormatComponent | undefined {
    return getFormat(name, this.#formatsInScope());
  }
  /** Like {@link formatInScope}, but the way {@link show} does it, from its options. */
  protected formatWhileDrawing(
    name: string,
    options: ShowOptions,
  ): TextFormatComponent | undefined {
    return getFormat(
      name,
      extractTextFormatList(options, this.#ownFormatters()),
    );
  }
  /** Every span, in order:  the Text Span children, then the spans from {@link addText}. */
  protected allSpans(): TextSpanComponent[] {
    return [
      ...this.children.flatMap(({ child }) =>
        child instanceof TextSpanComponent ? [child] : [],
      ),
      ...this.#programText,
    ];
  }
  /**
   * Characters in this text that its fonts can't draw.  They're left out of
   * the layout, so they never reach the canvas.  For the Visual Editor's
   * status.
   *
   * Checked over the whole timeline, not just the playhead:  at every keyframe
   * of every span's Content and Style, and of every Text Format's Font.
   * A span whose format can't be found is skipped; {@link show} draws an
   * error for that already.
   */
  missingCharacters(): MissingCharacters[] {
    const formats = this.#formatsInScope();
    const spans = this.allSpans();
    const times = [
      ...spans.flatMap((span) => [
        ...span.contentSchedule.schedule,
        ...span.styleSchedule.schedule,
      ]),
      ...formats.flatMap((format) => format.fontSchedule.schedule),
    ].map(({ time }) => time);
    return checkCharacters(times, (timeInMs) =>
      spans.flatMap((span) => {
        const { content, style } = span.get(timeInMs);
        const format = getFormat(style, formats);
        return format
          ? [
              {
                text: content,
                fontName: format.fontSchedule.at(timeInMs),
                formatName: style,
              },
            ]
          : [];
      }),
    );
  }
  /**
   * The point the finished text is anchored to.
   *
   * Which part of the text lands here is up to {@link anchorXSchedule} and
   * {@link textBaselineSchedule}.  Note that the text is anchored by *its own*
   * size, so Width and Height move the text only insofar as they change how
   * big it is.
   */
  readonly positionSchedule = new PointScheduleInfo("Position", {
    x: 8,
    y: 0.25,
  });
  /**
   * How ragged the lines are *within* the paragraph, and nothing else.
   *
   * This used to do two jobs:  raggedness, and deciding which part of the
   * paragraph attached to {@link positionSchedule}.  The second job now
   * belongs to {@link anchorXSchedule}, which means you can finally ask for
   * left-ragged lines in a box that is centered on a point.
   *
   * `justify` needs a real width to stretch to; with Width Mode `unbounded` it
   * stretches the short lines to match the longest one, which is rarely what
   * anybody means.
   */
  readonly alignmentSchedule = new SelectScheduleInfo("Alignment", "center", [
    "left",
    "center",
    "right",
    "justify",
  ]);
  /**
   * Which part of the text lands on {@link positionSchedule} horizontally.
   *
   * `center` matches what {@link alignmentSchedule}'s default used to do, so
   * existing videos are unaffected.
   */
  readonly anchorXSchedule = new SelectScheduleInfo("Anchor X", "center", [
    "left",
    "center",
    "right",
  ]);
  /**
   * Which part of the text lands on {@link positionSchedule} vertically.
   *
   * The name is historical — this is the vertical twin of
   * {@link anchorXSchedule}, and has nothing to do with a font's baseline.
   */
  readonly textBaselineSchedule = new SelectScheduleInfo("Baseline", "top", [
    "top",
    "middle",
    "bottom",
  ]);
  /** The frame's width.  What it *means* is up to {@link widthModeScalar}. */
  readonly widthSchedule = new NumberScheduleInfo("Width", 7.5);
  /**
   * The frame's height.  Ignored unless {@link heightModeScalar} is asking for
   * something, which it is not by default.
   */
  readonly heightSchedule = new NumberScheduleInfo("Height", 4);
  readonly additionalLineHeightSchedule = new NumberScheduleInfo(
    "Additional Line Height",
    0,
  );
  /**
   * See {@link ROTATIONS}.  The text and its whole frame turn together, about
   * Position, like a PowerPoint text box.
   *
   * Width, Height and the two modes keep meaning the text's *own* directions:
   * Width runs along the lines, Height across them.  So a frame turned 90°
   * with Width 9 is 9 units *tall* on screen.  To work in screen terms instead,
   * use the Visual Editor's Text Frame panel, or {@link frameAt} and
   * {@link setFrame}.
   */
  readonly rotationScalar: Scalar<"select"> = {
    description: "Rotation",
    // Saved as "Rotation", shown as "Direction":  the menu shows which way the text reads.
    label: "Direction",
    type: "select",
    choices: ROTATIONS,
    // Which way the text reads.  Saved as the names in ROTATIONS.
    choiceLabels: {
      none: "→",
      "90° clockwise": "↓",
      "180°": "←",
      "90° counterclockwise": "↑",
    } satisfies Record<(typeof ROTATIONS)[number], string>,
    value: "none",
  };
  /** See {@link WIDTH_MODES}. */
  readonly widthModeScalar: Scalar<"select"> = {
    description: "Width Mode",
    type: "select",
    choices: WIDTH_MODES,
    value: "wrap",
  };
  /** See {@link HEIGHT_MODES}. */
  readonly heightModeScalar: Scalar<"select"> = {
    description: "Height Mode",
    type: "select",
    choices: HEIGHT_MODES,
    value: "unbounded",
  };
  /**
   * May auto sizing make the text *bigger*, or only smaller?
   *
   * This is the difference between a limit ("don't exceed this") and a target
   * ("be exactly this").  Word wrap is always a limit.  `scale` is a target
   * unless you say otherwise here.
   *
   * Wrapping overrules this:  when Width Mode wraps, scaling up would push the
   * text back past the width we just wrapped it to, so scaling may only shrink
   * no matter what this says.
   */
  readonly mayGrowScalar: Scalar<"select"> = {
    description: "May Grow",
    type: "select",
    choices: ["shrink or grow", "shrink only"],
    value: "shrink or grow",
  };
  /**
   * `live` recomputes the size every frame.  `frozen` computes it once and
   * then reuses the answer, which matters for two reasons:
   *
   * 1. `shrink font` searches, so it costs several layouts per frame.
   * 2. More importantly, if the *content* animates, a live size animates with
   *    it, and the text visibly breathes as words appear.  Freezing is the fix.
   *
   * Freezing bakes the computed number into {@link frozenSizeScalar}, where you
   * can see it, edit it, and save it with the project.  Set that back to 0 to
   * bake it again.
   */
  readonly autoSizeScalar: Scalar<"select"> = {
    description: "Auto Size",
    type: "select",
    choices: ["live", "frozen"],
    value: "live",
  };
  /**
   * The baked answer from {@link autoSizeScalar}, or 0 for "not baked yet".
   *
   * `shrink font` bakes a font size multiplier; every other mode bakes a scale
   * factor.  A component uses one or the other, never both, so one number
   * covers both cases.
   */
  readonly frozenSizeScalar: Scalar<"number"> = {
    description: "Frozen Size",
    type: "number",
    value: 0,
  };
  constructor(
    initialValues: {
      description?: string;
      registryKey?: string;
      position?: Point | readonly TimedKeyframe<Point>[];
      alignment?: Parameters<MultiTextComponent["alignmentSchedule"]["set"]>[0];
      anchorX?: Parameters<MultiTextComponent["anchorXSchedule"]["set"]>[0];
      textBaseline?: Parameters<
        MultiTextComponent["textBaselineSchedule"]["set"]
      >[0];
      width?: number | readonly TimedKeyframe<number>[];
      height?: number | readonly TimedKeyframe<number>[];
      additionalLineHeight?: number | readonly TimedKeyframe<number>[];
      widthMode?: (typeof WIDTH_MODES)[number];
      heightMode?: (typeof HEIGHT_MODES)[number];
      mayGrow?: "shrink or grow" | "shrink only";
      autoSize?: "live" | "frozen";
      frozenSize?: number;
      rotation?: (typeof ROTATIONS)[number];
    } = {},
  ) {
    super(initialValues.description ?? "Multi Text");
    this.registryKey = initialValues.registryKey ?? "Multi Text";
    this.schedules.push(
      this.positionSchedule,
      this.alignmentSchedule,
      this.anchorXSchedule,
      this.textBaselineSchedule,
      this.widthSchedule,
      this.heightSchedule,
      this.additionalLineHeightSchedule,
    );
    this.scalars.push(
      this.rotationScalar,
      this.widthModeScalar,
      this.heightModeScalar,
      this.mayGrowScalar,
      this.autoSizeScalar,
      this.frozenSizeScalar,
    );
    if (initialValues.position !== undefined)
      this.positionSchedule.set(initialValues.position);
    if (initialValues.alignment !== undefined)
      this.alignmentSchedule.set(initialValues.alignment);
    if (initialValues.anchorX !== undefined)
      this.anchorXSchedule.set(initialValues.anchorX);
    if (initialValues.textBaseline !== undefined)
      this.textBaselineSchedule.set(initialValues.textBaseline);
    if (initialValues.width !== undefined)
      this.widthSchedule.set(initialValues.width);
    if (initialValues.height !== undefined)
      this.heightSchedule.set(initialValues.height);
    if (initialValues.additionalLineHeight !== undefined)
      this.additionalLineHeightSchedule.set(initialValues.additionalLineHeight);
    if (initialValues.widthMode !== undefined)
      this.widthModeScalar.value = initialValues.widthMode;
    if (initialValues.heightMode !== undefined)
      this.heightModeScalar.value = initialValues.heightMode;
    if (initialValues.mayGrow !== undefined)
      this.mayGrowScalar.value = initialValues.mayGrow;
    if (initialValues.autoSize !== undefined)
      this.autoSizeScalar.value = initialValues.autoSize;
    if (initialValues.frozenSize !== undefined)
      this.frozenSizeScalar.value = initialValues.frozenSize;
    if (initialValues.rotation !== undefined)
      this.rotationScalar.value = initialValues.rotation;
  }
  /**
   * Our own {@link TextFormatComponent} children.
   * These name the styles that our {@link TextSpanComponent} children can ask for.
   */
  #ownFormatters(): TextFormatComponent[] {
    return this.children.flatMap(({ child }) =>
      child instanceof TextFormatComponent ? [child] : [],
    );
  }
  /**
   * Lay the text out exactly as {@link show}() does, but draw nothing.
   *
   * This is how another component can find out what this text is really going
   * to look like.
   * See `galaga.ts`'s `FittedText` for a worked example:
   * it measures the text, then picks a transform that makes the text fit a given rectangle.
   *
   * Nothing is cached.
   * The spans, the formats, and the layout can all change from one frame to the next,
   * so this repeats the same work show() does.
   * Measuring and then drawing therefore costs twice, which has not been a problem in practice.
   */
  /**
   * How many layouts `shrink font` is allowed to run while searching.
   * Ten halvings take the answer to within about a tenth of a percent, which
   * is far finer than anyone can see.
   */
  static readonly SHRINK_FONT_ITERATIONS = 10;
  /** The smallest font multiplier `shrink font` will consider. */
  static readonly MIN_FONT_MULTIPLIER = 0.05;
  /** The largest font multiplier `shrink font` will consider when it may grow. */
  static readonly MAX_FONT_MULTIPLIER = 20;

  /**
   * Step 1 and 2 of the pipeline:  lay the text out at a given font size
   * multiplier and wrap width, and measure the result.  Draws nothing.
   *
   * `sizeMultiplier` scales every format's font size, and the line spacing
   * along with it, so the paragraph shrinks as a whole.  It deliberately does
   * *not* scale `wrapWidth` — that is exactly what makes `shrink font`
   * reflow instead of just getting smaller.
   */
  #layOut(
    options: ShowOptions,
    wrapWidth: number,
    sizeMultiplier: number,
    valueOf: ScheduleReader,
  ): Pick<PlacedText, "laidOut" | "spanIndexOf"> {
    const { context } = options;
    const spanIndexOf = new Map<WordInPlace["wordInfo"], number>();
    const allFormatters = extractTextFormatList(options, this.#ownFormatters());
    const paragraphLayout = new ParagraphLayout((baseFont ??= Font.cursive(1)));
    const initializedFormatters = new Map<
      string,
      ReturnType<TextFormatComponent["freeze"]> | undefined
    >();
    this.allSpans().forEach((source, spanIndex) => {
      const content = valueOf(source.contentSchedule);
      const style = valueOf(source.styleSchedule);
      const initializedFormatter = initializedFormatters.getOrInsertComputed(
        style,
        (style) => {
          const formatter = getFormat(style, allFormatters);
          return formatter?.freezeWith(valueOf, sizeMultiplier);
        },
      );
      if (!initializedFormatter) {
        // Throwing an exception seems extreme or even a warning to the console,
        // as this happens in the animation frame handler.
        showError(context, `Unknown style:\n“${style}”`);
      } else {
        for (const wordInfo of initializedFormatter(content, paragraphLayout)) {
          spanIndexOf.set(wordInfo, spanIndex);
        }
      }
    });
    // Note:  paragraphLayout.align() has partial support for more.
    // Things like capital top or (normal text) baseline.
    // But that code seems to be in a state of flux at the moment.
    // TODO fix it.
    const laidOut = paragraphLayout.align(
      wrapWidth,
      valueOf(this.alignmentSchedule),
      valueOf(this.additionalLineHeightSchedule) * sizeMultiplier,
    );
    return { laidOut, spanIndexOf };
  }

  /**
   * The `shrink font` search:  the largest font multiplier whose laid-out
   * height still fits `frameHeight`.
   *
   * Height is monotonic in the font size (smaller text is never taller) and
   * piecewise constant, because the number of lines is an integer.  So the
   * answer is well defined and bisection converges on it.  What it costs is a
   * full layout per probe, which is the reason
   * {@link autoSizeScalar} exists.
   */
  #searchFontMultiplier(
    options: ShowOptions,
    wrapWidth: number,
    frameHeight: number,
    mayGrow: boolean,
    valueOf: ScheduleReader,
  ): number {
    const fits = (multiplier: number) =>
      this.#layOut(options, wrapWidth, multiplier, valueOf).laidOut.height <=
      frameHeight;
    let hi = mayGrow
      ? MultiTextComponent.MAX_FONT_MULTIPLIER
      : /* Never larger than the size the author actually asked for. */ 1;
    if (fits(hi)) {
      return hi;
    }
    let lo = MultiTextComponent.MIN_FONT_MULTIPLIER;
    if (!fits(lo)) {
      // Even the smallest text we're willing to draw is too tall.  Give up and
      // overflow rather than shrinking the text to nothing.
      return lo;
    }
    for (let i = 0; i < MultiTextComponent.SHRINK_FONT_ITERATIONS; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    // lo always fits; hi may not.  Return the one we know is safe.
    return lo;
  }

  /**
   * Lay the text out exactly as {@link show}() does, but draw nothing.
   *
   * This is how another component can find out what this text is really going
   * to look like, and it is the whole auto sizing pipeline:
   *
   * 1. Pick a wrap width — the frame's Width, or `Infinity`.
   * 2. Lay out and measure.
   * 3. Pick a scale factor.  (The only step that differs between modes.)
   * 4. Only for `shrink font`:  adjust the font size and go back to step 2.
   * 5. Anchor the finished block on Position.
   *
   * Nothing is cached between frames.
   * The spans, the formats, and the layout can all change from one frame to the
   * next, so this repeats the same work show() does.
   * Measuring and then drawing therefore costs twice, which has not been a
   * problem in practice.
   */
  layoutAt(options: ShowOptions): PlacedText {
    return this.layOutWith(options, (schedule) =>
      schedule.at(options.timeInMs),
    );
  }
  /** {@link layoutAt}, with every schedule read by `valueOf`. */
  protected layOutWith(
    options: ShowOptions,
    valueOf: ScheduleReader,
  ): PlacedText {
    const widthMode = this.widthModeScalar.value;
    const heightMode = this.heightModeScalar.value;
    const frameWidth = valueOf(this.widthSchedule);
    const frameHeight = valueOf(this.heightSchedule);
    const wraps = widthMode === "wrap" || widthMode === "wrap, then scale";
    // Step 1.
    const wrapWidth = wraps ? frameWidth : Infinity;
    // Wrapping is a limit that the layout has already honored.  Growing past it
    // would undo that, so wrapping forces shrink-only no matter what May Grow
    // says.  See mayGrowScalar.
    const mayGrow = !wraps && this.mayGrowScalar.value === "shrink or grow";
    const frozen = this.autoSizeScalar.value === "frozen";
    const baked = this.frozenSizeScalar.value;
    const useBaked = frozen && baked > 0;

    // Steps 2 through 4.
    let sizeMultiplier = 1;
    if (heightMode === "shrink font") {
      sizeMultiplier = useBaked
        ? baked
        : this.#searchFontMultiplier(
            options,
            wrapWidth,
            frameHeight,
            mayGrow,
            valueOf,
          );
    }
    const { laidOut, spanIndexOf } = this.#layOut(
      options,
      wrapWidth,
      sizeMultiplier,
      valueOf,
    );
    // align() reports the width we *asked* for, so the only way to notice an
    // unbreakable word poking out past it is to look at the individual rows.
    // Normally this is <= laidOut.width and changes nothing.
    const widestRow = Math.max(
      0,
      ...laidOut.allRowMetrics.map(({ minWidth }) => minWidth),
    );

    // Step 3, for everything that scales the finished block instead.
    let scale = 1;
    if (heightMode !== "shrink font") {
      if (useBaked) {
        scale = baked;
      } else {
        // Every active constraint proposes a factor; the smallest one wins,
        // because it's the only one that satisfies all of them at once.
        const candidates = new Array<number>();
        if (widthMode === "scale" && laidOut.width > 0) {
          candidates.push(frameWidth / laidOut.width);
        }
        if (widthMode === "wrap, then scale" && widestRow > frameWidth) {
          candidates.push(frameWidth / widestRow);
        }
        if (heightMode === "scale" && laidOut.height > 0) {
          candidates.push(frameHeight / laidOut.height);
        }
        if (candidates.length > 0) {
          scale = Math.min(...candidates);
          if (!mayGrow) {
            scale = Math.min(scale, 1);
          }
        }
      }
    }
    if (!(scale > 0) || !Number.isFinite(scale)) {
      // Empty text, or a frame with no size.  Nothing sensible to scale by.
      scale = 1;
    }

    // Bake the answer so it stops being recomputed, and so the author can see
    // and edit the number the search picked.
    if (frozen && !useBaked) {
      this.frozenSizeScalar.value =
        heightMode === "shrink font" ? sizeMultiplier : scale;
    }

    // Step 5.  The text is anchored by its own (scaled) size, which is why the
    // frame's width and height never appear here.
    //
    // The paragraph box runs from 0 to laidOut.width, but a word too long to
    // wrap sticks out past one or both edges, and centered text sticks out of
    // both equally.  Anchoring the union of the box and the ink puts the text
    // where it visibly is.  Whenever nothing overflows this *is* the paragraph
    // box, so ordinary text is unaffected.
    const inkLeft = Math.min(0, ...laidOut.words.map((word) => word.x));
    const inkRight = Math.max(
      laidOut.width,
      ...laidOut.words.map((word) => word.x + word.wordInfo.width),
    );
    const position = valueOf(this.positionSchedule);
    const blockLeft = inkLeft * scale;
    const blockWidth = (inkRight - inkLeft) * scale;
    const blockHeight = laidOut.height * scale;
    const anchorX = ANCHOR_FRACTION[valueOf(this.anchorXSchedule)];
    const anchorY = ANCHOR_FRACTION[valueOf(this.textBaselineSchedule)];
    // Everything above is in the text's own directions.  The turn happens
    // last, about Position, so none of the sizing logic knows the angle.
    const quarterTurns = this.quarterTurns;
    const turned = turnRect(
      {
        x: -anchorX * blockWidth,
        y: -anchorY * blockHeight,
        width: blockWidth,
        height: blockHeight,
      },
      quarterTurns,
    );
    return {
      laidOut,
      spanIndexOf,
      scale,
      sizeMultiplier,
      quarterTurns,
      pivot: position,
      box: {
        x: position.x + turned.x,
        y: position.y + turned.y,
        width: turned.width,
        height: turned.height,
      },
      offset: {
        x: position.x - anchorX * blockWidth - blockLeft,
        y: position.y - anchorY * blockHeight,
      },
    };
  }

  /** {@link rotationScalar} as a number of quarter turns clockwise. */
  get quarterTurns(): QuarterTurns {
    const index = ROTATIONS.indexOf(
      this.rotationScalar.value as (typeof ROTATIONS)[number],
    );
    return (index < 0 ? 0 : index) as QuarterTurns;
  }

  // MARK: The frame in screen terms

  /**
   * The frame as it appears on screen, in this component's coordinates:
   * Width × Height, anchored on Position, turned by Rotation about Position.
   *
   * Width and Height themselves are in the text's own directions (see
   * {@link rotationScalar}); this is the same rectangle after the turn.  It's
   * what the Visual Editor draws and lets you drag.
   */
  frameAt(timeInMs: number): ReadOnlyRect {
    const position = this.positionSchedule.at(timeInMs);
    const width = this.widthSchedule.at(timeInMs);
    const height = this.heightSchedule.at(timeInMs);
    const turned = turnRect(
      {
        x: -ANCHOR_FRACTION[this.anchorXSchedule.at(timeInMs)] * width,
        y: -ANCHOR_FRACTION[this.textBaselineSchedule.at(timeInMs)] * height,
        width,
        height,
      },
      this.quarterTurns,
    );
    return {
      x: position.x + turned.x,
      y: position.y + turned.y,
      width: turned.width,
      height: turned.height,
    };
  }

  /**
   * True when everything {@link frameAt} reads holds a single value, which is
   * when {@link setFrame} can work.  An animated frame has no one rectangle
   * to set.
   */
  get frameIsEditable(): boolean {
    return [
      this.positionSchedule,
      this.widthSchedule,
      this.heightSchedule,
      this.anchorXSchedule,
      this.textBaselineSchedule,
    ].every(({ schedule }) => schedule.length === 1);
  }

  /**
   * The inverse of {@link frameAt}:  set Position, Width and Height so the
   * frame covers `rect` on screen.  The anchors and Rotation are kept, so the
   * text sits in the frame the same way it did before.
   *
   * Only for a frame that isn't animated (see {@link frameIsEditable}); does
   * nothing otherwise.  It changes the existing keyframes in place, so editor
   * fields bound to them stay bound.
   */
  setFrame(rect: ReadOnlyRect): void {
    if (!this.frameIsEditable) return;
    const quarterTurns = this.quarterTurns;
    // A quarter turn swaps which screen direction each of the text's own runs along.
    const [width, height] =
      quarterTurns % 2 ? [rect.height, rect.width] : [rect.width, rect.height];
    const turned = turnRect(
      {
        x: -ANCHOR_FRACTION[this.anchorXSchedule.at(0)] * width,
        y: -ANCHOR_FRACTION[this.textBaselineSchedule.at(0)] * height,
        width,
        height,
      },
      quarterTurns,
    );
    // Rounded so 14.4 + 0.8 is stored, and shown in the editor, as 15.2
    // rather than 15.200000000000001.
    const tidy = (n: number) => Math.round(n * 1e9) / 1e9;
    this.positionSchedule.schedule[0].value = {
      x: tidy(rect.x - turned.x),
      y: tidy(rect.y - turned.y),
    };
    this.widthSchedule.schedule[0].value = width;
    this.heightSchedule.schedule[0].value = height;
  }
  /**
   * Every letter of `placed`, in reading order, in the form a
   * {@link TextEffect} wants.
   */
  static effectLetters(placed: PlacedText): EffectLetter[] {
    const { laidOut, spanIndexOf } = placed;
    const result: EffectLetter[] = [];
    laidOut.words.forEach((word, wordIndex) => {
      const { wordInfo, hardLineIndex, baseline } = word;
      const spanIndex = spanIndexOf.get(wordInfo) ?? -1;
      for (const letter of wordInfo.letters) {
        const x = word.x + letter.x;
        const untranslatedShape = letter.description.shape;
        result.push({
          shape: untranslatedShape.translate(x, baseline),
          untranslatedShape,
          x,
          baseline,
          tag: wordInfo.tag,
          wordIndex,
          hardLineIndex,
          spanIndex,
        });
      }
    });
    return result;
  }
  /**
   * What {@link show} strokes, and where:  the text, before any text effect.
   * {@link MultiText2Component} overrides this to morph.
   */
  protected textToDraw(options: ShowOptions): TextToDraw {
    const placed = this.layoutAt(options);
    return {
      placed,
      letters: () => MultiTextComponent.effectLetters(placed),
      paths: () => placed.laidOut.pathShapeByTag(),
    };
  }
  override show(options: ShowOptions): void {
    const { context } = options;
    // Children that are neither spans nor formats draw normally, before the
    // text, and they can see our formatters.
    // TODO:  draw the text in its children's place, so zIndex works.  For now
    // it's always drawn last, above everything else.
    const childOptions = setTextFormatList(
      options,
      extractTextFormatList(options, this.#ownFormatters()),
    );
    const effects: TextEffect[] = [];
    this.children.forEach(({ child }) => {
      if (
        child instanceof TextSpanComponent ||
        child instanceof TextFormatComponent
      ) {
        return;
      }
      // These work in our coordinates, which are our parent's.  So the editor
      // draws their markers (an effect's Center, say) in the right place,
      // even inside a moved or scaled Slide.
      options.registerTransform?.(child, context.getTransform());
      if (isTextEffect(child)) {
        effects.push(child);
      } else {
        child.show(childOptions);
      }
    });
    const text = this.textToDraw(options);
    const { placed } = text;
    const { offset, scale, quarterTurns, pivot } = placed;
    // Sizing and placement above came from the complete text.  An effect only
    // changes what gets stroked, so the text doesn't move while, say,
    // handwriting fills it in.
    const toStroke =
      effects.length == 1
        ? effects[0][TEXT_EFFECT](text.letters(), options, placed)
        : text.paths();
    // The scale goes on the context rather than the path, so the stroke width
    // scales with the letters.  Scaling the PathShape alone would leave the
    // pen the same size, and small text would come out looking too heavy.
    context.save();
    if (quarterTurns) {
      // Turn about Position, the one point that never moves.
      context.translate(pivot.x, pivot.y);
      context.rotate((quarterTurns * Math.PI) / 2);
      context.translate(-pivot.x, -pivot.y);
    }
    context.translate(offset.x, offset.y);
    context.scale(scale, scale);
    toStroke.forEach((pathShape, callback) => {
      (callback as (options: ShowOptions, pathShape: PathShape) => void)(
        options,
        pathShape,
      );
    });
    context.restore();
    if (effects.length > 1) {
      showError(
        context,
        `A Multi Text can have\nonly one text effect.\nThis one has ${effects.length}.`,
      );
    }
  }
}

// MARK: Text Span

export class TextSpanComponent implements Showable {
  readonly registryKey: string;
  /** Its first few words, at its first keyframe.  See {@link Showable.madeName}. */
  madeName(): string {
    return firstWords(this.contentSchedule.at(0));
  }
  public contentSchedule = new StringScheduleInfo("Content", "");
  // TODO do not allow easing in styleSchedule.
  /** Saved as "Style".  Shown as "Style Name", the same as the Text Format's. */
  public styleSchedule = Object.assign(new StringScheduleInfo("Style", ""), {
    label: "Style Name",
  });
  readonly schedules = [this.contentSchedule, this.styleSchedule] as const;
  readonly description: string;
  readonly duration = 0;
  constructor(
    initialValues: {
      content?: string | readonly TimedKeyframe<string>[];
      style?: string | readonly TimedKeyframe<string>[];
    } & ComponentOptions = {},
  ) {
    this.description = initialValues.description ?? "Text Span";
    this.registryKey = initialValues.registryKey ?? "Text Span";
    if (initialValues.content !== undefined)
      this.contentSchedule.set(initialValues.content);
    if (initialValues.style !== undefined)
      this.styleSchedule.set(initialValues.style);
  }
  show(options: ShowOptions): void {
    // TODO Can we update the Visual Editor's GUI to prevent this from happening in the first place?
    showError(
      options.context,
      "TextSpanComponent\nshould be a child of\nMultiTextComponent",
    );
  }
  get(timeInMs: number) {
    const content = this.contentSchedule.at(timeInMs);
    const style = this.styleSchedule.at(timeInMs);
    return { content, style };
  }
}

// MARK: Text Format

export class TextFormatComponent implements Showable {
  readonly registryKey: string;
  /** Its Style Name.  See {@link Showable.madeName}. */
  madeName(): string {
    return this.nameScalar.value;
  }
  /**
   * The name Text Spans use to pick this format.  Saved as "Name", and shown as "Style Name",
   * so it isn't confused with the component's own Name.
   */
  readonly nameScalar = Object.assign(new StringScalarInfo("Name", ""), {
    label: "Style Name",
  });
  readonly scalars = [this.nameScalar] as const;
  readonly colorSchedule: ColorScheduleInfo;
  /**
   * Which font:  Line Font, Futura L or Cursive.  See {@link FONT_NAMES}.
   * Each font has its own set of characters.
   */
  readonly fontSchedule = new SelectScheduleInfo<FontName, FontName>(
    "Font",
    "Line Font",
    FONT_NAMES,
  );
  readonly sizeSchedule = new NumberScheduleInfo("Font Size", 1);
  /**
   * How wide the letters are, compared to normal, keeping their height.  See
   * {@link Font.stretch}.  Not Multi Text's own Width, which is its frame's.
   */
  readonly fontWidthSchedule = new NumberScheduleInfo("Font Width", 1);
  readonly boldnessSchedule = new NumberScheduleInfo("Boldness", 1);
  readonly obliquenessSchedule = new NumberScheduleInfo("Obliqueness", 0);
  readonly alphaSchedule = new NumberScheduleInfo("Alpha", 1);
  readonly schedules = new Array<ScheduleInfo>();
  readonly description: string;
  readonly duration = 0;
  constructor(
    initialValues: {
      description?: string;
      registryKey?: string;
      name?: string;
      color?: string | readonly TimedKeyframe<string>[] | ColorScheduleInfo;
      font?: FontName | readonly TimedKeyframe<FontName>[];
      size?: number | readonly TimedKeyframe<number>[];
      fontWidth?: number | readonly TimedKeyframe<number>[];
      boldness?: number | readonly TimedKeyframe<number>[];
      obliqueness?: number | readonly TimedKeyframe<number>[];
      alpha?: number | readonly TimedKeyframe<number>[];
    } = {},
  ) {
    this.registryKey = initialValues.registryKey ?? "Text Format";
    this.description = initialValues.description ?? "Text Format";
    if (initialValues.name !== undefined)
      this.nameScalar.value = initialValues.name;
    this.colorSchedule = new ColorScheduleInfo(
      "Color",
      initialValues.color ?? "#666",
    );
    if (initialValues.font !== undefined)
      this.fontSchedule.set(initialValues.font);
    if (initialValues.size !== undefined)
      this.sizeSchedule.set(initialValues.size);
    if (initialValues.fontWidth !== undefined)
      this.fontWidthSchedule.set(initialValues.fontWidth);
    if (initialValues.boldness !== undefined)
      this.boldnessSchedule.set(initialValues.boldness);
    if (initialValues.obliqueness !== undefined)
      this.obliquenessSchedule.set(initialValues.obliqueness);
    if (initialValues.alpha !== undefined)
      this.alphaSchedule.set(initialValues.alpha);
    this.schedules.push(
      this.colorSchedule,
      this.fontSchedule,
      this.sizeSchedule,
      this.fontWidthSchedule,
      this.boldnessSchedule,
      this.obliquenessSchedule,
      this.alphaSchedule,
    );
  }
  show(options: ShowOptions): void {
    // TODO Can we update the Visual Editor's GUI to prevent this from happening in the first place?
    showError(
      options.context,
      "TextFormatComponent\nshould be a child of\nMultiTextComponent",
    );
  }
  /**
   * The font and the look, with each schedule read by `valueOf`.
   * @param sizeMultiplier See {@link freeze}.
   */
  lookWith(
    valueOf: ScheduleReader,
    sizeMultiplier = 1,
  ): TextLook & { readonly font: Font } {
    const font = recentFont(valueOf(this.fontSchedule), {
      // 0 or less can't be drawn.  Too small to see is the closest thing.
      size: Math.max(
        MIN_FONT_SIZE,
        valueOf(this.sizeSchedule) * sizeMultiplier || 0,
      ),
      // 0 or less can't be drawn.  As thin as it goes is the closest thing.
      width: Math.max(MIN_FONT_WIDTH, valueOf(this.fontWidthSchedule) || 0),
      // 0 or less would hang the font builder.  As thin as it goes is the closest thing.
      boldness: Math.max(MIN_BOLDNESS, valueOf(this.boldnessSchedule) || 0),
      obliqueness: valueOf(this.obliquenessSchedule),
    });
    return {
      font,
      color: valueOf(this.colorSchedule),
      strokeWidth: font.strokeWidth,
      alpha: valueOf(this.alphaSchedule),
    };
  }
  /**
   * @param sizeMultiplier Scales Font Size.  This is how
   * {@link MultiTextComponent}'s `shrink font` mode makes the whole paragraph
   * smaller while keeping the sizes the author chose in proportion to each
   * other — a big word stays bigger than a small one.
   */
  freeze(timeInMs: number, sizeMultiplier = 1) {
    return this.freezeWith((schedule) => schedule.at(timeInMs), sizeMultiplier);
  }
  /** {@link freeze}, with each schedule read by `valueOf`. */
  freezeWith(valueOf: ScheduleReader, sizeMultiplier = 1) {
    const look = this.lookWith(valueOf, sizeMultiplier);
    const drawText = strokeWith(look);
    /** @returns The words it added, so they can be traced back to `content`. */
    function addText(content: string, paragraphLayout: ParagraphLayout) {
      return paragraphLayout.addText(content, look.font, drawText);
    }
    return addText;
  }
}
