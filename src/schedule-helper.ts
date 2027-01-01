import { Scalar } from "./showable.ts";
import {
  discreteKeyframes,
  durationKeyframes,
  interpolateColors,
  interpolateLattices,
  interpolateNumbers,
  interpolatePoints,
  interpolateRects,
  TimedKeyframe,
} from "./interpolate.ts";
import { ReadOnlyRect } from "phil-lib/misc";
import { Point } from "./glib/path-shape.ts";
import { Lattice, LatticeValue } from "./lattice.ts";
// Only for the links in the documentation comments.
import type { progressAxisLabel, Showable } from "./showable.ts";

// This code is often used to create schedules for Showable.schedules.
// This interface makes it easier for the TypeScript programmer to access the data.

export class StringScheduleInfo {
  readonly type = "string";
  /** The name the Visual Editor shows, if not `description`.  See `ScheduleInfo.label`. */
  label?: string;
  readonly schedule: TimedKeyframe<string>[];
  /**
   * When set, the Visual Editor renders each keyframe value as a combo box
   * (`<input list="…">`) instead of a plain textarea, offering these strings as
   * autocomplete suggestions.  The user can still type any value; the list is
   * not strictly enforced.
   *
   * Mutable so it can be populated asynchronously after construction — for
   * example, font family names loaded from `document.fonts.ready`.
   */
  choices?: readonly string[];
  /**
   * When true, the Visual Editor opens a font-picker dialog instead of a
   * combo box.  See `useDialog` on the `"string"` ScheduleInfo variant.
   */
  useDialog?: boolean;
  at(timeInMs: number): string {
    return discreteKeyframes(timeInMs, this.schedule);
  }
  set(overwriteWith: string | readonly TimedKeyframe<string>[]) {
    this.schedule.length = 0;
    if (typeof overwriteWith === "string") {
      this.schedule.push({ time: 0, value: overwriteWith });
    } else {
      this.schedule.push(...overwriteWith);
    }
  }
  /**
   * @param description Human-readable label shown in the visual editor.
   * Also serves as the sub-key that identifies this schedule within its
   * parent {@link Showable}'s database record.
   * @param schedule Initial keyframes. The array is explicitly mutable and
   * will be modified by the Visual Editor at runtime.
   */
  constructor(
    readonly description: string,
    schedule: TimedKeyframe<string>[] | string,
  ) {
    if (typeof schedule == "string") {
      this.schedule = [{ time: 0, value: schedule }];
    } else {
      this.schedule = schedule.slice();
    }
  }
}

/**
 * A select schedule shows the user a list of strings and lets him select one from the Visual Editor.
 * This is like `StringScheduleInfo` except that there are constraints.
 *
 * This class implements ScheduleInfo.
 * TypeScript isn't cooperating, but it is true.
 *
 * `T` contains all of the legal options.
 * It is usually inferred from the `choices` argument to the constructor.
 *
 * `U` is unfortunately required to keep TypeScript happy.
 * This is the type of the *initial* value or values in the schedule.
 * This will be a subset of `T`.
 * Just ignore `U` and focus on `T`.
 */
export class SelectScheduleInfo<T extends string, U extends T> {
  readonly type = "select";
  /** What the menu shows for each choice, if not the choice.  See `choiceLabel()`. */
  choiceLabels?: Readonly<Record<string, string>>;
  /** The name the Visual Editor shows, if not `description`.  See `ScheduleInfo.label`. */
  label?: string;
  readonly choices: readonly T[];
  readonly schedule: TimedKeyframe<T>[];
  set(overwriteWith: T | readonly TimedKeyframe<T>[]) {
    this.schedule.length = 0;
    if (typeof overwriteWith === "string") {
      this.schedule.push({ time: 0, value: overwriteWith });
    } else {
      this.schedule.push(...overwriteWith);
    }
  }
  /**
   *
   * @param description Displayed to the user and used as a database key.
   * @param schedule The initial value for `this.schedule`.
   * If `schedule` is an array, it is *copied* into place.
   * @param choices
   */
  constructor(
    readonly description: string,
    schedule: TimedKeyframe<U>[] | U,
    choices: readonly T[],
  ) {
    this.choices = choices.slice();
    if (typeof schedule === "string") {
      this.schedule = [{ time: 0, value: schedule }];
    } else {
      this.schedule = schedule.slice();
    }
  }
  at(timeInMs: number): T {
    return discreteKeyframes(timeInMs, this.schedule) as T;
  }
  /**
   * Check that all values in the schedule are legal.
   *
   * Note:  The constraints are not enforced everywhere.
   * It is possible that some code other than the Visual Editor is loading values into the schedule.
   * It is possible that a value got saved in the database and the code changed so that value is no longer valid.
   * There is no way for me to ensure that `T` and `choices` match perfectly.
   * And calling this on every call to {@link at}() seems unnecessarily expensive.
   *
   * @throws If there is a bad keyframe, throw an Error.
   */
  assertConstraints(): void {
    this.schedule.forEach((keyframe) => {
      const foundAt = this.choices.indexOf(keyframe.value);
      if (foundAt < 0) {
        throw new Error(
          `${keyframe.value} is not a valid choice for ${this.description}`,
        );
      }
    });
  }
}

export class ColorScheduleInfo {
  readonly type = "color";
  /** The name the Visual Editor shows, if not `description`.  See `ScheduleInfo.label`. */
  label?: string;
  readonly schedule: TimedKeyframe<string>[];
  at(timeInMs: number): string {
    return interpolateColors(timeInMs, this.schedule);
  }
  set(overwriteWith: string | readonly TimedKeyframe<string>[]) {
    this.schedule.length = 0;
    if (typeof overwriteWith === "string") {
      this.schedule.push({ time: 0, value: overwriteWith });
    } else {
      this.schedule.push(...overwriteWith);
    }
  }
  /**
   * @param description Human-readable label shown in the visual editor.
   * Also serves as the sub-key that identifies this schedule within its
   * parent {@link Showable}'s database record.
   *
   * This is mutable for one specific reason.
   * Often a Showable does not want to expose its subcomponents to the user.
   * Instead it will export specific schedules from its subcomponents.
   * If you create two subcomponents of the same type, their schedules will initially have identical descriptions.
   * You can change this description from "Color" to "Left Color" or "Right Color".
   * Do this once at initialization time and never change it.
   * @param schedule Initial keyframes.
   * * If you provide a single value, this will create an array with exactly one entry.
   * * If you provide an array, this will duplicate the array.
   * This is the *safe* option because the Visual Editor assumes all schedules have their own distinct arrays.
   * * If you provide another ColorScheduleInfo then these two ColorScheduleInfo objects will share an array.
   * Use this when you only plan to share one of the schedules with the Visual Editor.
   * Use this with **caution**.
   */
  constructor(
    public description: string,
    schedule: readonly TimedKeyframe<string>[] | string | ColorScheduleInfo,
  ) {
    if (typeof schedule === "string") {
      this.schedule = [{ time: 0, value: schedule }];
    } else if (schedule instanceof Array) {
      this.schedule = schedule.slice();
    } else {
      this.schedule = schedule.schedule;
    }
  }
}

export class NumberScheduleInfo {
  readonly type = "number";
  /** The name the Visual Editor shows, if not `description`.  See `ScheduleInfo.label`. */
  label?: string;
  /**
   * Whole numbers mean something here, like Step:  the Visual Editor adds ← → buttons that jump
   * to the previous or next time the value is a whole number.  See {@link nextWholeValueTime}.
   */
  wholeValueSteps?: boolean;
  readonly schedule: TimedKeyframe<number>[];
  at(timeInMs: number): number {
    return interpolateNumbers(timeInMs, this.schedule);
  }
  set(overwriteWith: number | readonly TimedKeyframe<number>[]) {
    this.schedule.length = 0;
    if (typeof overwriteWith === "number") {
      this.schedule.push({ time: 0, value: overwriteWith });
    } else {
      this.schedule.push(...overwriteWith);
    }
  }
  /**
   * @param description Human-readable label shown in the visual editor.
   * Also serves as the sub-key that identifies this schedule within its
   * parent {@link Showable}'s database record.
   * @param schedule Initial keyframes. The array is explicitly mutable and
   * will be modified by the Visual Editor at runtime.
   * @param timeAxisLabel Override the "Time (ms)" column header.
   * Use {@link progressAxisLabel} when keyframe times are 0–1 progress values.
   */
  constructor(
    readonly description: string,
    schedule: TimedKeyframe<number>[] | number,
    readonly timeAxisLabel?: string,
  ) {
    if (typeof schedule === "number") {
      this.schedule = [{ time: 0, value: schedule }];
    } else {
      this.schedule = schedule.slice();
    }
  }
}

export class NumberDurationScheduleInfo {
  readonly type = "number";
  /** The name the Visual Editor shows, if not `description`.  See `ScheduleInfo.label`. */
  label?: string;
  readonly editDurations = true;
  readonly schedule: TimedKeyframe<number>[];
  at(timeInMs: number) {
    return durationKeyframes(timeInMs, this.schedule);
  }
  /**
   * @param description Human-readable label shown in the visual editor.
   * Also serves as the sub-key that identifies this schedule within its
   * parent {@link Showable}'s database record.
   * @param schedule Initial keyframes. The array is explicitly mutable and
   * will be modified by the Visual Editor at runtime.
   */
  constructor(
    readonly description: string,
    schedule: TimedKeyframe<number>[] | number,
  ) {
    if (typeof schedule === "number") {
      this.schedule = [{ time: 0, value: schedule }];
    } else {
      this.schedule = schedule.slice();
    }
  }
}

export class RectangleScheduleInfo {
  set(overwriteWith: ReadOnlyRect | readonly TimedKeyframe<ReadOnlyRect>[]) {
    this.schedule.length = 0;
    if (overwriteWith instanceof Array) {
      this.schedule.push(...overwriteWith);
    } else {
      this.schedule.push({ time: 0, value: overwriteWith });
    }
  }
  readonly type = "rectangle";
  /** The name the Visual Editor shows, if not `description`.  See `ScheduleInfo.label`. */
  label?: string;
  readonly schedule: TimedKeyframe<ReadOnlyRect>[];
  at(timeInMs: number): ReadOnlyRect {
    return interpolateRects(timeInMs, this.schedule);
  }
  /**
   * @param description Human-readable label shown in the visual editor.
   * Also serves as the sub-key that identifies this schedule within its
   * parent {@link Showable}'s database record.
   * @param schedule Initial keyframes. The array is explicitly mutable and
   * will be modified by the Visual Editor at runtime.
   */
  constructor(
    readonly description: string,
    schedule: readonly TimedKeyframe<ReadOnlyRect>[] | ReadOnlyRect,
  ) {
    if (schedule instanceof Array) {
      this.schedule = schedule.slice();
    } else {
      this.schedule = [{ time: 0, value: schedule }];
    }
  }
}

// MARK: Lattice schedule

export class LatticeScheduleInfo {
  set(overwriteWith: LatticeValue | readonly TimedKeyframe<LatticeValue>[]) {
    this.schedule.length = 0;
    if (overwriteWith instanceof Array) {
      this.schedule.push(...overwriteWith);
    } else {
      this.schedule.push({ time: 0, value: overwriteWith as LatticeValue });
    }
  }
  readonly type = "lattice";
  /** The name the Visual Editor shows, if not `description`.  See `ScheduleInfo.label`. */
  label?: string;
  readonly schedule: TimedKeyframe<LatticeValue>[];
  at(timeInMs: number): LatticeValue {
    return interpolateLattices(timeInMs, this.schedule);
  }
  /**
   * The same value as {@link at}(), already wrapped up in a {@link Lattice} so
   * you can ask it where the cells are.  This is what drawing code usually wants.
   */
  latticeAt(timeInMs: number): Lattice {
    return new Lattice(this.at(timeInMs));
  }
  /**
   * @param description Human-readable label shown in the visual editor.
   * Also serves as the sub-key that identifies this schedule within its
   * parent {@link Showable}'s database record.
   * @param schedule Initial keyframes. The array is explicitly mutable and
   * will be modified by the Visual Editor at runtime.
   */
  constructor(
    readonly description: string,
    schedule: readonly TimedKeyframe<LatticeValue>[] | LatticeValue,
  ) {
    if (schedule instanceof Array) {
      this.schedule = schedule.slice();
    } else {
      this.schedule = [{ time: 0, value: schedule as LatticeValue }];
    }
  }
}

// MARK: Arrow schedule

export type ArrowValue = { flat: Point; pointy: Point };

export function interpolateArrow(
  timeInMs: number,
  schedule: readonly TimedKeyframe<ArrowValue>[],
): ArrowValue {
  return {
    flat: interpolatePoints(
      timeInMs,
      schedule.map((kf) => ({ ...kf, value: kf.value.flat })),
    ),
    pointy: interpolatePoints(
      timeInMs,
      schedule.map((kf) => ({ ...kf, value: kf.value.pointy })),
    ),
  };
}

export class ArrowScheduleInfo {
  readonly type = "arrow" as const;
  /** The name the Visual Editor shows, if not `description`.  See `ScheduleInfo.label`. */
  label?: string;
  readonly schedule: TimedKeyframe<ArrowValue>[];
  at(timeInMs: number): ArrowValue {
    return interpolateArrow(timeInMs, this.schedule);
  }
  set(overwriteWith: ArrowValue | readonly TimedKeyframe<ArrowValue>[]) {
    this.schedule.length = 0;
    if (overwriteWith instanceof Array) {
      this.schedule.push(...overwriteWith);
    } else {
      this.schedule.push({ time: 0, value: overwriteWith });
    }
  }
  constructor(
    readonly description: string,
    schedule: readonly TimedKeyframe<ArrowValue>[] | ArrowValue,
  ) {
    if (schedule instanceof Array) {
      this.schedule = schedule.slice();
    } else {
      this.schedule = [{ time: 0, value: schedule }];
    }
  }
}

export class PointScheduleInfo {
  readonly type = "point";
  /** The name the Visual Editor shows, if not `description`.  See `ScheduleInfo.label`. */
  label?: string;
  readonly schedule: TimedKeyframe<Point>[];
  at(timeInMs: number): Point {
    return interpolatePoints(timeInMs, this.schedule);
  }
  set(overwriteWith: Point | readonly TimedKeyframe<Point>[]) {
    this.schedule.length = 0;
    if (overwriteWith instanceof Array) {
      this.schedule.push(...overwriteWith);
    } else {
      this.schedule.push({ time: 0, value: overwriteWith });
    }
  }
  /**
   * @param description Human-readable label shown in the visual editor.
   * Also serves as the sub-key that identifies this schedule within its
   * parent {@link Showable}'s database record.
   * @param schedule Initial keyframes. The array is explicitly mutable and
   * will be modified by the Visual Editor at runtime.
   * This constructor always creates a new array.
   * If this value is a single point, a schedule will be created with that point as the only value.
   */
  constructor(
    readonly description: string,
    schedule: readonly TimedKeyframe<Point>[] | Point,
  ) {
    if (schedule instanceof Array) {
      this.schedule = schedule.slice();
    } else {
      this.schedule = [{ time: 0, value: schedule }];
    }
  }
}

// TODO:  Remove Scalar field helpers and StringScalarInfo.
// It's overkill.
// See type Scalar in showable.ts, and the examples that use it.

// ── Scalar field helpers ────────────────────────────────────────────────────
// These are like the *ScheduleInfo classes above but hold a single mutable
// value instead of a keyframe array.  They satisfy the ScalarInfo union type.

/** A string scalar field. */
export class StringScalarInfo implements Scalar<"string"> {
  #value: string;
  get value() {
    return this.#value;
  }
  set value(newValue) {
    // For debugging.  I needed a breakpoint.
    this.#value = newValue;
  }
  readonly type = "string" as const;
  /** The name the Visual Editor shows, if not `description`.  See `ScheduleInfo.label`. */
  label?: string;
  constructor(
    readonly description: string,
    initialValue: string,
  ) {
    this.#value = initialValue;
  }
}

// MARK: Next and previous

/** Two times closer than this are the same, so a jump always moves. */
const SAME_TIME_MS = 0.01;

/** Keyframes in order of time, as `interpolateNumbers()` reads them. */
function inOrder<T>(
  keyframes: readonly TimedKeyframe<T>[],
): TimedKeyframe<T>[] {
  return [...keyframes].sort((a, b) => a.time - b.time);
}

/**
 * The time of the next keyframe after `timeMs`, or the last one before it.
 * @param direction 1 for the next, -1 for the previous.
 * @returns Undefined if there isn't one.
 */
export function nextKeyframeTime(
  keyframes: readonly TimedKeyframe<unknown>[],
  timeMs: number,
  direction: 1 | -1,
): number | undefined {
  const times = keyframes.map((keyframe) => keyframe.time);
  const candidates =
    direction > 0
      ? times.filter((time) => time > timeMs + SAME_TIME_MS)
      : times.filter((time) => time < timeMs - SAME_TIME_MS);
  if (candidates.length === 0) return undefined;
  return direction > 0 ? Math.min(...candidates) : Math.max(...candidates);
}

/**
 * Each stretch of time when a number schedule holds a whole number:  `from` is when the value
 * arrives, and `to` is when it leaves.  The same time, when the value only passes through.
 * In order of time.
 *
 * Between two keyframes, the value is found by bisection, so any easing works, as long as it
 * doesn't go back on itself, like one that overshoots or bounces.
 */
export function wholeValueTimes(
  keyframes: readonly TimedKeyframe<number>[],
): { readonly value: number; readonly from: number; readonly to: number }[] {
  const sorted = inOrder(keyframes);
  const result: { value: number; from: number; to: number }[] = [];
  const add = (value: number, from: number, to: number) => {
    const last = result.at(-1);
    if (last && last.value === value && from - last.to <= SAME_TIME_MS) {
      last.to = Math.max(last.to, to);
    } else {
      result.push({ value, from, to });
    }
  };
  /**
   * When the value reaches `target`, between two keyframes that bracket it:  the first time
   * it's at or past it, so a jump there shows the whole number, not 0.99999.
   */
  const solve = (
    start: number,
    end: number,
    target: number,
    rising: boolean,
  ) => {
    const reached = (time: number) => {
      const value = interpolateNumbers(time, sorted);
      return rising ? value >= target : value <= target;
    };
    let low = start;
    let high = end;
    for (let i = 0; i < 60 && high - low > SAME_TIME_MS / 100; i++) {
      const middle = (low + high) / 2;
      if (reached(middle)) high = middle;
      else low = middle;
    }
    // A round number, if it's still there:  2000, not 1999.9997.
    const rounded = Math.round(high / SAME_TIME_MS) * SAME_TIME_MS;
    return rounded <= end && reached(rounded) ? rounded : high;
  };
  for (let i = 0; i + 1 < sorted.length; i++) {
    const { time: t0, value: a } = sorted[i]!;
    const { time: t1, value: b } = sorted[i + 1]!;
    if (!(Number.isFinite(a) && Number.isFinite(b))) continue;
    if (a === b) {
      if (Number.isInteger(a)) add(a, t0, t1);
      continue;
    }
    if (t1 <= t0) continue;
    const rising = b > a;
    const first = rising ? Math.ceil(a) : Math.floor(a);
    const last = rising ? Math.floor(b) : Math.ceil(b);
    const step = rising ? 1 : -1;
    for (let k = first; rising ? k <= last : k >= last; k += step) {
      const time = k === a ? t0 : k === b ? t1 : solve(t0, t1, k, rising);
      add(k, time, time);
    }
  }
  return result;
}

/**
 * When a number schedule next reaches a whole number after `timeMs`, or last left one before it.
 * For a schedule like Step, where the whole numbers are the interesting moments.
 *
 * Going forward, it stops where a value arrives:  the start of a hold.
 * Going back, it stops where a value leaves:  the end of a hold.
 * @param direction 1 for the next, -1 for the previous.
 * @param times {@link wholeValueTimes}`(keyframes)`, if you have it already.
 * @returns Undefined if there isn't one.
 */
export function nextWholeValueTime(
  keyframes: readonly TimedKeyframe<number>[],
  timeMs: number,
  direction: 1 | -1,
  times = wholeValueTimes(keyframes),
): number | undefined {
  if (direction > 0) {
    return times.find(({ from }) => from > timeMs + SAME_TIME_MS)?.from;
  }
  return times.findLast(({ to }) => to < timeMs - SAME_TIME_MS)?.to;
}
