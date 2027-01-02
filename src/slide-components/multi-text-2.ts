// MARK: Multi Text 2

import { lerp, sum } from "phil-lib/misc";
import { FontName } from "../glib/font-choices.ts";
import { Command, PathShape, Point } from "../glib/path-shape.ts";
import { PathShapeSplitter } from "../glib/path-shape-splitter.ts";
import {
  interpolateColor,
  timedKeyframes,
  TimedKeyframe,
} from "../interpolate.ts";
import { fixCorners, matchShapes } from "../morph-animation.ts";
import { ShowOptions } from "../showable.ts";
import {
  MultiTextComponent,
  PlacedText,
  ScheduleReader,
  strokeWith,
  TextFormatComponent,
  TextLook,
  TextToDraw,
} from "./multi-text.ts";
import { EffectLetter } from "./text-effect.ts";

/*
 * How it works
 *
 * A **change** is one schedule on its way from one keyframe to the next:  a span's text, a
 * format's size, the frame's width.  Several can be in progress at once.
 *
 * Nothing is ever laid out halfway through a change.  A **stage** is an ordinary layout, with
 * ordinary word wrap, where each change is either finished or not started.  Where a letter goes
 * is an average of where the stages put it.
 *
 * With one change, there are two stages, before and after.  At 30%, the average is 70% before and
 * 30% after.  So each letter goes in a straight line from its old place to its new one, and the
 * word wrap is only decided twice.
 *
 * With more changes, take them in order of progress.  Say A is at 80% and B is at 30%.  The
 * stages are "neither", "A", and "A and B", and they count for 20%, 50% and 30%.  So A's side of
 * things counts for 80% in total, and B's for 30%, as they should.  Why this way:
 * - Nothing jumps when a change starts or ends, because that's when its stage counts for 0%.
 * - On one line of text, neighbors can't collide.  They don't in any stage, so they don't in the
 *   average.
 * - Ten staggered changes need eleven layouts, not 1,024.
 * - Changes with the same timing are like one change.
 *
 * That takes care of where things go.  A span whose own text changes also has to turn into
 * something else.  That's matchShapes(), from the letters in some stages to the letters in others.
 */

// MARK: Stages

/** A schedule that helps decide where the letters go. */
type LayoutSchedule = {
  readonly schedule: readonly TimedKeyframe<unknown>[];
  at(timeInMs: number): unknown;
};

/** A place in the text, in the Multi Text's own coordinates, before Rotation. */
type Spot = Point & {
  /** Which line, counting word wrap too. */
  readonly row: number;
};

type PlacedLetter = Spot & {
  /** The word it's in, and where in the word, to find the same letter in another size. */
  readonly word: string;
  readonly indexInWord: number;
  readonly wordIndex: number;
  readonly hardLineIndex: number;
};

/** One layout, and how much it counts.  See the top of this file. */
class Stage {
  readonly #letters = new Map<number, PlacedLetter[]>();
  readonly #words: {
    readonly spanIndex: number;
    readonly start: Spot;
    readonly end: Spot;
  }[];
  /**
   * @param weight More than 0.  All of the stages add up to 1.
   * @param valueOf What the schedules say in this stage.
   */
  constructor(
    readonly weight: number,
    readonly valueOf: ScheduleReader,
    readonly placed: PlacedText,
  ) {
    const { laidOut, offset, scale, spanIndexOf } = placed;
    this.#words = laidOut.words.map((word, wordIndex) => {
      const { wordInfo, hardLineIndex, baseline } = word;
      const spanIndex = spanIndexOf.get(wordInfo) ?? -1;
      const row = laidOut.allRowMetrics.findIndex(
        (metrics) => metrics.baseline === baseline,
      );
      const y = offset.y + scale * baseline;
      const spotAt = (x: number): Spot => ({
        x: offset.x + scale * (word.x + x),
        y,
        row,
      });
      this.#letters
        .getOrInsertComputed(spanIndex, () => [])
        .push(
          ...wordInfo.letters.map((letter, indexInWord) => ({
            ...spotAt(letter.x),
            word: wordInfo.text,
            indexInWord,
            wordIndex,
            hardLineIndex,
          })),
        );
      return { spanIndex, start: spotAt(0), end: spotAt(wordInfo.width) };
    });
  }
  /** True if there's no text at all, so {@link placed} has no useful size or place. */
  get isEmpty(): boolean {
    return this.#words.length === 0;
  }
  /** Every letter of one span, in reading order.  Empty if the span is. */
  letters(spanIndex: number): readonly PlacedLetter[] {
    return this.#letters.get(spanIndex) ?? [];
  }
  /** The end of the text before this span, even if the span itself is empty. */
  endOfTextBefore(spanIndex: number): Spot | undefined {
    return this.#words.findLast((word) => word.spanIndex < spanIndex)?.end;
  }
  /** The end of this span's own text. */
  endOf(spanIndex: number): Spot | undefined {
    return this.#words.findLast((word) => word.spanIndex === spanIndex)?.end;
  }
  /** The start of the text after this span, even if the span itself is empty. */
  startOfTextAfter(spanIndex: number): Spot | undefined {
    return this.#words.find((word) => word.spanIndex > spanIndex)?.start;
  }
}

/**
 * The layouts to average at one moment, in order, from the fewest changes finished to the most.
 * @returns undefined when nothing is changing, so the schedules' normal values are all there is.
 */
function findStages(
  schedules: Iterable<LayoutSchedule>,
  timeInMs: number,
  layOut: (valueOf: ScheduleReader) => PlacedText,
): readonly Stage[] | undefined {
  const changes = new Map<
    unknown,
    { readonly from: unknown; readonly to: unknown; readonly progress: number }
  >();
  for (const schedule of schedules) {
    const now = timedKeyframes(timeInMs, schedule.schedule);
    if (!now.single && now.from !== now.to && now.progress > 0) {
      changes.set(schedule, now);
    }
  }
  if (changes.size === 0) return undefined;
  /** In each stage, the changes that are at least this far along are finished. */
  const levels = [
    1,
    ...new Set(
      changes
        .values()
        .map(({ progress }) => progress)
        .filter((progress) => progress < 1),
    ),
  ].sort((a, b) => b - a);
  return levels.map((level, index) => {
    const valueOf = <T>(schedule: { at(timeInMs: number): T }): T => {
      const change = changes.get(schedule);
      return change
        ? ((change.progress >= level ? change.to : change.from) as T)
        : schedule.at(timeInMs);
    };
    return new Stage(
      level - (levels[index + 1] ?? 0),
      valueOf,
      layOut(valueOf),
    );
  });
}

function totalWeight(stages: readonly Stage[]): number {
  return sum(stages.map(({ weight }) => weight));
}

/**
 * The average over some of the stages, by weight.
 * @param measure Return undefined to leave a stage out.
 * @returns undefined if every stage was left out.
 */
function average(
  stages: readonly Stage[],
  measure: (stage: Stage) => number | undefined,
): number | undefined {
  let total = 0;
  let weight = 0;
  for (const stage of stages) {
    const value = measure(stage);
    if (value === undefined) continue;
    total += value * stage.weight;
    weight += stage.weight;
  }
  return weight > 0 ? total / weight : undefined;
}

/** {@link average}, for a point. */
function averagePoint(
  stages: readonly Stage[],
  measure: (stage: Stage) => Point | undefined,
): Point | undefined {
  const x = average(stages, (stage) => measure(stage)?.x);
  const y = average(stages, (stage) => measure(stage)?.y);
  return x === undefined || y === undefined ? undefined : { x, y };
}

const NOWHERE: Point = { x: 0, y: 0 };

/** Each point times its amount, added up. */
function mixPoints(...points: (readonly [Point, number])[]): Point {
  return {
    x: sum(points.map(([{ x }, amount]) => x * amount)),
    y: sum(points.map(([{ y }, amount]) => y * amount)),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// MARK: One span

/**
 * What a span's letters are.  In two stages with the same version, the span has the same letters,
 * only in different places.  Between two versions there's no such pairing, so the span morphs.
 */
type Version = {
  readonly content: string;
  readonly style: string;
  /** undefined if there's no such style. */
  readonly fontName: FontName | undefined;
};

/** Something to stroke, and how. */
type Ink = { readonly path: PathShape; readonly look: TextLook };

function morph(from: Ink, to: Ink, progress: number): Ink {
  return {
    path: matchShapes(fixCorners(from.path), fixCorners(to.path))(progress),
    look: {
      color:
        from.look.color === to.look.color
          ? from.look.color
          : interpolateColor(progress, from.look.color, to.look.color),
      strokeWidth: lerp(from.look.strokeWidth, to.look.strokeWidth, progress),
      alpha: lerp(from.look.alpha, to.look.alpha, progress),
    },
  };
}

/**
 * What one span looks like at this moment.
 * @param stages At least one.
 * @param versionOf What the span's letters are in one stage.
 * @param lookOf How to draw a version's letters at this moment.  undefined if there's no such style.
 * @param placed Where the paragraph is at this moment.
 * @param tagFor See {@link EffectLetter.tag}.
 * @returns The span's letters.  Or, if it's turning into something else, one big letter.
 */
function drawSpan(
  stages: readonly Stage[],
  spanIndex: number,
  versionOf: (stage: Stage) => Version,
  lookOf: (
    version: Version,
  ) => ReturnType<TextFormatComponent["lookWith"]> | undefined,
  placed: PlacedText,
  tagFor: (look: TextLook) => unknown,
): EffectLetter[] {
  const isVisible = (stage: Stage) => stage.letters(spanIndex).length > 0;
  const firstVisible = stages.findIndex(isVisible);
  if (firstVisible < 0) return [];
  const lastVisible = stages.findLastIndex(isVisible);
  // There can be a gap in the middle, if a font doesn't have any of these characters.
  const visible = stages.filter(isVisible);
  /** Above 0 while the span is coming from nothing. */
  const stillEmpty = totalWeight(stages.slice(0, firstVisible));
  /** Above 0 while the span is turning into nothing. */
  const nowEmpty = totalWeight(stages.slice(lastVisible + 1));

  /** How much of the time something is true, 0 to 1. */
  const share = (test: (stage: Stage) => boolean) =>
    average(visible, (stage) => (test(stage) ? 1 : 0))!;
  const firstLetter = (stage: Stage) => stage.letters(spanIndex)[0];
  const lastLetter = (stage: Stage) => stage.letters(spanIndex).at(-1)!;
  const before = (stage: Stage) => stage.endOfTextBefore(spanIndex);
  const after = (stage: Stage) => stage.startOfTextAfter(spanIndex);
  /** Is there text on the same line, just to the left or right?  0 to 1. */
  const textOnLeft = share(
    (stage) => before(stage)?.row === firstLetter(stage).row,
  );
  const textOnRight = share(
    (stage) => after(stage)?.row === lastLetter(stage).row,
  );

  // The stages without this span say nothing about where its letters go.  The others say where they
  // go when all the room has been made, and that isn't now.  So move the letters next to where a
  // neighbor is now.  Each of these is 0 when the change is finished, so nothing jumps.
  const follow = (neighbor: (stage: Stage) => Point | undefined): Point => {
    const now = averagePoint(stages, neighbor);
    const then = averagePoint(visible, neighbor);
    return now && then ? { x: now.x - then.x, y: now.y - then.y } : NOWHERE;
  };
  // If there's no neighbor on one side, the one on the other side is where this text would go.
  const followLeft = follow((stage) => before(stage) ?? after(stage));
  const followRight = follow((stage) => after(stage) ?? before(stage));
  const width = average(visible, (stage) => {
    const start = firstLetter(stage);
    const end = stage.endOf(spanIndex)!;
    return end.row === start.row ? end.x - start.x : 0;
  })!;
  let shift = NOWHERE;
  if (stillEmpty > 0) {
    // Writing starts at the left, while the text on the right gets out of the way.
    // With no text on the left, stay put if the part that's written fits.
    const { x, y } = followRight;
    const stay = { x: clamp(0, x, x + stillEmpty * width), y };
    shift = mixPoints(
      [followLeft, textOnLeft],
      [stay, (1 - textOnLeft) * textOnRight],
    );
  } else if (nowEmpty > 0) {
    // Erasing starts at the left, too, while the text on the right closes in.
    const { x, y } = followLeft;
    const stay = { x: clamp(0, x - nowEmpty * width, x), y };
    shift = mixPoints(
      [followRight, textOnRight],
      [stay, (1 - textOnRight) * textOnLeft],
    );
  }

  /** The letters of one version. */
  const lettersOf = (
    version: Version,
    versionStages: readonly Stage[],
  ): { letters: EffectLetter[]; look: TextLook } | undefined => {
    const look = lookOf(version);
    if (!look) return undefined;
    const tag = tagFor(look);
    const letters = versionStages[0].letters(spanIndex).flatMap((letter, i) => {
      // Not the stage's own letter:  the size might be changing, too.
      const description = look.font.getWord(letter.word)[letter.indexInWord];
      if (!description) return [];
      const { x, y } = averagePoint(
        versionStages,
        (stage) => stage.letters(spanIndex)[i],
      )!;
      const { offset, scale } = placed;
      const paragraphX = (x + shift.x - offset.x) / scale;
      const baseline = (y + shift.y - offset.y) / scale;
      return [
        {
          shape: description.shape.translate(paragraphX, baseline),
          untranslatedShape: description.shape,
          x: paragraphX,
          baseline,
          tag,
          wordIndex: letter.wordIndex,
          hardLineIndex: letter.hardLineIndex,
          spanIndex,
        },
      ];
    });
    return { letters, look };
  };

  /** Stages with the same version are always next to each other. */
  const versions: { version: Version; stages: Stage[] }[] = [];
  for (const stage of visible) {
    const version = versionOf(stage);
    const previous = versions.at(-1);
    if (
      previous &&
      previous.version.content === version.content &&
      previous.version.style === version.style &&
      previous.version.fontName === version.fontName
    ) {
      previous.stages.push(stage);
    } else {
      versions.push({ version, stages: [stage] });
    }
  }
  if (versions.length === 1 && stillEmpty === 0 && nowEmpty === 0) {
    // The usual case.  Nothing is happening to this span, except that it might be moving.
    return lettersOf(versions[0].version, versions[0].stages)?.letters ?? [];
  }

  let ink: Ink | undefined;
  let inkWeight = 0;
  for (const { version, stages: versionStages } of versions) {
    const next = lettersOf(version, versionStages);
    if (!next) continue;
    const path = new PathShape(
      next.letters.flatMap(({ shape }) => [...shape.commands]),
    );
    if (path.isEmpty) continue;
    const weight = totalWeight(versionStages);
    inkWeight += weight;
    const nextInk: Ink = { path, look: next.look };
    ink = ink ? morph(ink, nextInk, weight / inkWeight) : nextInk;
  }
  if (!ink) return [];

  let { path } = ink;
  if (stillEmpty > 0 || nowEmpty > 0) {
    // Like handwriting.  New text appears from its beginning to its end, and old text disappears
    // the same way, so the end is the last thing to go.
    // The pen doesn't go at the same speed as the room opens up.  When there's something to bump
    // into, squaring this keeps the pen back at first, and keeps the eraser ahead.
    const written = (1 - stillEmpty) ** (1 + textOnRight);
    const erased = 1 - (1 - nowEmpty) ** (1 + textOnLeft);
    const splitter = PathShapeSplitter.create(path);
    const { length } = splitter;
    // A period has no length.  It's there until it isn't.
    if (length > 0) {
      if (erased >= written) return [];
      path = splitter.trim(erased * length, written * length);
    }
  }
  const { wordIndex, hardLineIndex } = firstLetter(visible[0]);
  return [
    {
      shape: path,
      untranslatedShape: path,
      x: 0,
      baseline: 0,
      tag: tagFor(ink.look),
      wordIndex,
      hardLineIndex,
      spanIndex,
    },
  ];
}

// MARK: The component

/**
 * A {@link MultiTextComponent} where changes are animated.
 *
 * * **A span's text changes:**  the old text morphs into the new text, from one keyframe to the
 *   next.  From nothing, the new text is written by hand.  To nothing, the old text is erased the
 *   same way, from its beginning.  A change of Style, or of the format's Font, morphs too.
 * * **Everything else makes room:**  each letter goes in a straight line from its old place to its
 *   new one.
 * * **Word wrap is decided once per change,** not on every frame.  So a word that has to move to
 *   the next line flies there.  The same goes for anything else that moves the text around, like
 *   Font Size, Boldness, Width or Alignment.
 * * **A keyframe with the easing "hold" jumps,** like Multi Text always does.  So does
 *   everything that had to make room for it.
 *
 * Each schedule keeps its own timing, and changes may overlap or be staggered.  On one line,
 * neighbors stay out of each other's way.  With word wrap, words might cross each other on their
 * way to another line.
 *
 * When nothing is changing, this draws exactly what a Multi Text draws.  Everything else is the
 * same, too:  the children, the frame, the sizing and the Visual Editor's panels.
 *
 * Text effects, like Handwriting Effect, still work.  This decides what the paths are, and then
 * the effect decides how to draw them.  To an effect, a span that's morphing is one big letter.
 */
export class MultiText2Component extends MultiTextComponent {
  constructor(
    initialValues: ConstructorParameters<typeof MultiTextComponent>[0] = {},
  ) {
    super({
      ...initialValues,
      description: initialValues.description ?? "Multi Text 2",
      registryKey: initialValues.registryKey ?? "Multi Text 2",
    });
  }
  /**
   * Everything that helps decide where the letters go.
   *
   * Not Position, which moves everything together, and not the colors, which don't move anything.
   * They follow their own schedules.
   */
  *#layoutSchedules(options: ShowOptions): Generator<LayoutSchedule> {
    yield this.alignmentSchedule;
    yield this.anchorXSchedule;
    yield this.textBaselineSchedule;
    yield this.widthSchedule;
    yield this.heightSchedule;
    yield this.additionalLineHeightSchedule;
    const formats = new Set<TextFormatComponent>();
    for (const { contentSchedule, styleSchedule } of this.allSpans()) {
      yield contentSchedule;
      yield styleSchedule;
      for (const { value } of styleSchedule.schedule) {
        const format = this.formatWhileDrawing(value, options);
        if (format) formats.add(format);
      }
    }
    for (const format of formats) {
      yield format.fontSchedule;
      yield format.sizeSchedule;
      yield format.fontWidthSchedule;
      yield format.boldnessSchedule;
      yield format.obliquenessSchedule;
    }
  }
  #stagesAt(options: ShowOptions): readonly Stage[] | undefined {
    return findStages(
      this.#layoutSchedules(options),
      options.timeInMs,
      (valueOf) => this.layOutWith(options, valueOf),
    );
  }
  /** See {@link layoutAt}. */
  static #average(stages: readonly Stage[]): PlacedText {
    const mix = (measure: (placed: PlacedText) => number) =>
      average(stages, (stage) =>
        stage.isEmpty ? undefined : measure(stage.placed),
      ) ?? measure(stages[0].placed);
    return {
      ...stages[0].placed,
      offset: {
        x: mix(({ offset }) => offset.x),
        y: mix(({ offset }) => offset.y),
      },
      scale: mix(({ scale }) => scale),
      sizeMultiplier: mix(({ sizeMultiplier }) => sizeMultiplier),
      box: {
        x: mix(({ box }) => box.x),
        y: mix(({ box }) => box.y),
        width: mix(({ box }) => box.width),
        height: mix(({ box }) => box.height),
      },
    };
  }
  /**
   * The same as {@link MultiTextComponent.layoutAt} when nothing is changing.
   *
   * During a change, {@link show} doesn't draw any one layout.  Then `laidOut` is the layout
   * before the changes, and the rest, like `box`, is where the text is now.
   */
  override layoutAt(options: ShowOptions): PlacedText {
    const stages = this.#stagesAt(options);
    return stages
      ? MultiText2Component.#average(stages)
      : super.layoutAt(options);
  }
  protected override textToDraw(options: ShowOptions): TextToDraw {
    const stages = this.#stagesAt(options);
    if (!stages) {
      return super.textToDraw(options);
    }
    const { timeInMs } = options;
    const placed = MultiText2Component.#average(stages);
    const tags = new Map<string, unknown>();
    const tagFor = (look: TextLook) =>
      tags.getOrInsertComputed(
        [look.color, look.strokeWidth, look.alpha].join("|"),
        () => strokeWith(look),
      );
    const findFormat = (style: string) =>
      this.formatWhileDrawing(style, options);
    const letters = this.allSpans().flatMap((span, spanIndex) =>
      drawSpan(
        stages,
        spanIndex,
        ({ valueOf }) => {
          const style = valueOf(span.styleSchedule);
          const format = findFormat(style);
          return {
            content: valueOf(span.contentSchedule),
            style,
            fontName: format && valueOf(format.fontSchedule),
          };
        },
        ({ style, fontName }) => {
          const format = findFormat(style);
          return format?.lookWith(
            <T>(schedule: { at(timeInMs: number): T }) =>
              (schedule as unknown) === format.fontSchedule
                ? (fontName as T)
                : schedule.at(timeInMs),
            placed.sizeMultiplier,
          );
        },
        placed,
        tagFor,
      ),
    );
    return {
      placed,
      letters: () => letters,
      paths() {
        const commands = new Map<unknown, Command[]>();
        for (const { tag, shape } of letters) {
          commands.getOrInsertComputed(tag, () => []).push(...shape.commands);
        }
        return new Map(
          [...commands].map(([tag, list]) => [tag, new PathShape(list)]),
        );
      },
    };
  }
}
